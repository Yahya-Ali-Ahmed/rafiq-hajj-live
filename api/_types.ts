export interface ApiRequest {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  query?: Record<string, string | string[] | undefined>;
  body?: unknown;
}

export interface ApiResponse {
  setHeader(name: string, value: string): ApiResponse;
  status(code: number): ApiResponse;
  json(payload: unknown): ApiResponse;
  end(): ApiResponse;
}

export function parseJsonBody<T extends Record<string, unknown>>(body: unknown): T {
  if (!body) return {} as T;
  if (typeof body === "string") {
    try {
      return JSON.parse(body) as T;
    } catch {
      return {} as T;
    }
  }
  if (typeof body === "object") {
    return body as T;
  }
  return {} as T;
}
