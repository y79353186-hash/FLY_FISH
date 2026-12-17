// 只允许有正式授权的版本在此填入已审核静态素材。默认入口不可见。
// 不从存档或深链读取权限，不把角色、店号、令牌或追踪参数交给宿主。
const release = { wx: null, tt: null }

export function shareCard(host, platform, policy = release[platform]) {
  if (policy?.authorized !== true || typeof host.shareAppMessage !== 'function') return null
  const title = '末日不打烊'
  const validId = id => typeof id === 'string' && /^[a-zA-Z0-9_-]+$/.test(id)
  if (platform === 'wx' && validId(policy.imageUrlId) &&
      typeof policy.imageUrl === 'string' && /^https:\/\/[\w.-]+\/[\w./-]+\.(?:png|jpg)$/.test(policy.imageUrl)) {
    const {imageUrlId, imageUrl} = policy
    return () => host.shareAppMessage({ title, imageUrlId, imageUrl, toCurrentGroup:false })
  }
  if (platform === 'tt' && validId(policy.templateId)) {
    const {templateId} = policy
    return () => host.shareAppMessage({ title, templateId })
  }
  return null
}
