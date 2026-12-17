// 客户端无权上传单机世界。打包时按模式只引入一个实现。
export function storage(host, key) {
  return {
    read() {
      let text
      try { text = host.getStorageSync(key) }
      catch { throw Error('存档读取失败，请重试') }
      if (!text) return null
      try { return JSON.parse(text) }
      catch { throw Error('存档已损坏，未覆盖原件') }
    },
    write(value) {
      try { host.setStorageSync(key, JSON.stringify(value)) }
      catch { throw Error('未写入存档，请检查剩余空间') }
    }
  }
}

export function remote(host, origin) {
  const save = storage(host, 'changming/v1/' + origin)
  // 网络失败后保留上一次的完整意图及幂等键。重连时先对账，再开放新操作。
  const request = (endpoint, token, data) => new Promise((resolve, reject) => {
    const fail = () => reject(Error('连接中断，请重试同步'))
    const header = { 'content-type': 'application/json' }
    if (token) header.Authorization = 'Bearer ' + token
    host.request({
      url: origin + '/api/' + endpoint, method: data ? 'POST' : 'GET',
      header, timeout: 9000, data: data || {}, dataType: 'json',
      fail,
      success({ statusCode, data }) {
        try {
          const result = typeof data === 'string' ? JSON.parse(data) : data
          if (statusCode === 200 || statusCode === 201) return resolve(result)
          if (statusCode === 401) throw Error('会话过期，请联系测试管理员')
          if (statusCode === 429) throw Error('操作频繁，请稍后重试')
          if (statusCode >= 500) return fail()
          const e = Error(result.error || '请求被拒绝')
          e.status = statusCode
          reject(e)
        } catch (error) { reject(error) }
      }
    })
  })
  return async (command) => {
    let record = save.read() || {}
    if (command) {
      if (record.pending) throw Error('上次操作等待同步')
      const { key } = await request('nonce')
      if (!/^[a-f0-9]{32}$/.test(key)) throw Error('请求标识无效')
      const pending = record.token
        ? { version: record.version, action: command, key }
        : { profile: command, key }
      record = { ...record, pending }
      save.write(record)
    }
    const { token, pending } = record
    if (!token && !pending) return null
    const endpoint = pending ? (token ? 'act' : 'join') : 'state'
    let reply
    try { reply = await request(endpoint, token, pending) }
    catch (e) {
      if ([400, 403, 409, 422].includes(e.status)) {
        save.write({ token, version: record.version })
        e.rule = e.status !== 409
      }
      throw e
    }
    if (!reply?.state || !Number.isSafeInteger(reply.version) || !(token || reply.token))
      throw Error('响应不完整，请重试同步')
    save.write({ token: token || reply.token, version: reply.version })
    return reply.state
  }
}
