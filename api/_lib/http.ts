export interface ApiRequest {
  method?: string;
  body?: unknown;
  headers?: Record<string, string | string[] | undefined>;
}

export interface ApiResponse {
  status(code: number): ApiResponse;
  json(body: unknown): void;
  setHeader(name: string, value: string | string[]): void;
}

export function requireMethod(
  req: ApiRequest,
  res: ApiResponse,
  allowedMethod: 'GET' | 'POST',
): boolean {
  if (req.method !== allowedMethod) {
    res.setHeader('Allow', allowedMethod);
    res.status(405).json({ error: `Method ${req.method ?? 'UNKNOWN'} not allowed.` });
    return false;
  }
  return true;
}

export function parseJsonBody<T extends Record<string, unknown>>(
  req: ApiRequest,
): T | null {
  const raw = req.body;
  if (raw === null || raw === undefined) {
    return null;
  }
  if (typeof raw === 'string') {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as T;
      }
      return null;
    } catch {
      return null;
    }
  }
  if (typeof raw === 'object' && !Array.isArray(raw)) {
    return raw as T;
  }
  return null;
}
