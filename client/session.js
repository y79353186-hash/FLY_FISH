// 只保存服务端凭证和未确认指令，刷新后以同一随机键重试。
const key='changming-web-1'
export function session(){
  const data=JSON.parse(localStorage.getItem(key)||'{}')
  const save=()=>localStorage.setItem(key,JSON.stringify(data))
  let version
  return {
    get active(){return !!(data.token||data.pending)},
    get pending(){return !!data.pending},
    async send(command){
      if(command && !data.pending){
        const nonce=Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('')
        data.pending=data.token?{action:command,version,key:nonce}:{profile:command,key:nonce}
        save()
      }
      const path=data.pending?(data.token?'act':'join'):'state'
      const res=await fetch('/api/'+path,{
        method:data.pending?'POST':'GET',headers:{'Content-Type':'application/json',...(data.token?{Authorization:'Bearer '+data.token}:{})},
        body:data.pending?JSON.stringify(data.pending):undefined,signal:AbortSignal.timeout(12000)
      })
      const payload=await res.json()
      if(!res.ok){
        if(res.status<500 && res.status!==429 && res.status!==408){
          delete data.pending
          save()
        }
        throw Object.assign(Error(payload.error),{status:res.status})
      }
      if(payload.token)data.token=payload.token
      delete data.pending
      save()
      version=payload.version
      return payload.state
    }
  }
}
