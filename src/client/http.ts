/** 面板写请求的公共 JSON 请求头（x-panel-token 仅在拿到令牌时附加）。 */
export function tokenHeaders(token: string | null): Record<string, string> {
  const headers: Record<string, string> = { 'content-type': 'application/json' }
  if (token) headers['x-panel-token'] = token
  return headers
}

/**
 * 拉取一次面板写令牌；HTTP 非 2xx、缺 token 或网络/解析失败一律返回 null。
 * 调用方的缓存只能在拿到非空 token 时长期保留 Promise —— null 必须清缓存，否则一次
 * 瞬时失败会变成页面生命周期内的永久负缓存（后续 POST 永远不带令牌 → 全 401）。
 */
export async function fetchPanelToken(): Promise<string | null> {
  try {
    const res = await fetch('/api/mcp-skill-panel/token')
    if (!res.ok) return null
    const body = (await res.json()) as { token?: unknown }
    return typeof body?.token === 'string' && body.token.length > 0 ? body.token : null
  } catch {
    return null
  }
}

/**
 * 面板写令牌的**整页共享**缓存（F5：合并原先 views 根组件、views 模块工具面、add-skill 弹窗
 * 三套各自缓存的 Promise —— 旧实现每次打开面板/弹窗首次提交各发一次 GET /token）。
 * 令牌是进程级随机值且不变；只有非空 token 长期保留，失败/缺 token 清掉缓存以便下次重试。
 */
let panelTokenCache: Promise<string | null> | null = null
export function getPanelToken(): Promise<string | null> {
  if (!panelTokenCache) {
    const pending = fetchPanelToken()
    panelTokenCache = pending
    void pending.then((token) => {
      if (token === null && panelTokenCache === pending) panelTokenCache = null
    })
  }
  return panelTokenCache
}

/**
 * 清掉整页令牌缓存（审查 WARN）：PANEL_TOKEN 是 host 侧模块级随机值，插件 HMR 后 route 模块
 * 重评会换新令牌；未刷新的 SPA 若一直复用旧的非空缓存会永久 401。各写请求收到 401 时调用，
 * 下一次请求重新 GET /token。
 */
export function invalidatePanelToken(): void {
  panelTokenCache = null
}
