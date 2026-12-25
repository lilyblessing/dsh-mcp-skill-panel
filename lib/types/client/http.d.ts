/** 面板写请求的公共 JSON 请求头（x-panel-token 仅在拿到令牌时附加）。 */
export declare function tokenHeaders(token: string | null): Record<string, string>;
