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
