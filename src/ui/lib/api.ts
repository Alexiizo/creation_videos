// The interface's access to the Atelier's API. The token travels in an HttpOnly cookie (never readable here); every
// change is sent as JSON from the Atelier's own page, which is what the server requires.

import type { ApiError as ApiErrorBody } from '../../shared/api';

export class ApiError extends Error {
  override name = 'ApiError';
  constructor(
    readonly status: number,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
  }
}

function isErrorBody(value: unknown): value is ApiErrorBody {
  return typeof value === 'object' && value !== null && 'error' in value && typeof value.error === 'string';
}

async function request<T>(method: string, url: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      method,
      credentials: 'same-origin',
      headers: { Accept: 'application/json', ...(method === 'GET' ? {} : { 'Content-Type': 'application/json' }) },
      body: method === 'GET' ? undefined : JSON.stringify(body ?? {}),
    });
  } catch {
    throw new ApiError(0, 'L’Atelier ne répond pas : il redémarre peut-être, réessaie dans un instant.');
  }
  const data: unknown = response.headers.get('content-type')?.includes('application/json')
    ? await response.json()
    : undefined;
  if (!response.ok) {
    if (isErrorBody(data)) throw new ApiError(response.status, data.error, data.details);
    throw new ApiError(response.status, `Erreur ${response.status}`);
  }
  return data as T;
}

export const api = {
  get: <T>(url: string): Promise<T> => request<T>('GET', url),
  post: <T>(url: string, body?: unknown): Promise<T> => request<T>('POST', url, body),
  put: <T>(url: string, body: unknown): Promise<T> => request<T>('PUT', url, body),
};

export function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
