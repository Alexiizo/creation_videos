// Errors the Atelier explains to Alexis: an HTTP status and a message in French.

const MESSAGE_MAX = 3000;

export class HttpError extends Error {
  override name = 'HttpError';
  constructor(
    readonly status: number,
    message: string,
    /** Extra data for the interface (e.g. the current version after a conflict). */
    readonly details?: unknown,
  ) {
    super(message);
  }
}

export function errorMessage(error: unknown, max = MESSAGE_MAX): string {
  const text = error instanceof Error ? error.message : String(error);
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}
