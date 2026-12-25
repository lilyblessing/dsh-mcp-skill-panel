/** 面板写请求的公共 JSON 请求头（x-panel-token 仅在拿到令牌时附加）。 */
export declare function tokenHeaders(token: string | null): Record<string, string>;
/**
 * 拉取一次面板写令牌；HTTP 非 2xx、缺 token 或网络/解析失败一律返回 null。
 * 调用方的缓存只能在拿到非空 token 时长期保留 Promise —— null 必须清缓存，否则一次
 * 瞬时失败会变成页面生命周期内的永久负缓存（后续 POST 永远不带令牌 → 全 401）。
 */
export declare function fetchPanelToken(): Promise<string | null>;
export declare function getPanelToken(): Promise<string | null>;
