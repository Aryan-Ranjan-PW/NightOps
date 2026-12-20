import type { Req, Res, ResolverName } from './types';

export const USE_MOCK = import.meta.env.VITE_MOCK_BRIDGE === 'true';

export class ApiError extends Error {
  constructor(
    message: string,
    public code?: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

const GENERIC_MESSAGE = "NightOps couldn't complete that request. Please try again.";

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null;
}

/** `{ error }` with no data fields is a hard error; `{ error, ...data }` is a warning the caller reads. */
function isHardError(v: unknown): v is { error: string; code?: string } {
  if (!isObject(v) || typeof v.error !== 'string') return false;
  return Object.keys(v).every((k) => k === 'error' || k === 'code');
}

async function rawInvoke(name: ResolverName, payload: unknown): Promise<unknown> {
  if (USE_MOCK) {
    const { mockInvoke } = await import('../mocks/bridge');
    return mockInvoke(name, payload);
  }
  const { invoke } = await import('@forge/bridge');
  return invoke(name, (payload ?? {}) as Record<string, unknown>);
}

/** Typed wrapper around `invoke()`. Throws ApiError for hard errors and thrown resolver errors. */
export async function call<K extends ResolverName>(name: K, payload: Req<K>): Promise<Res<K>> {
  let result: unknown;
  try {
    result = await rawInvoke(name, payload ?? {});
  } catch (e) {
    // Forge sanitises thrown resolver errors, so their text isn't useful to users.
    if (import.meta.env.DEV) console.warn(`[nightops] ${name} threw`, e);
    throw new ApiError(GENERIC_MESSAGE, 'THROWN');
  }
  if (import.meta.env.DEV) console.debug(`[nightops] ${name}`, payload, result);
  if (isHardError(result)) throw new ApiError(result.error || GENERIC_MESSAGE, result.code);
  if (result === undefined || result === null) return {} as Res<K>;
  return result as Res<K>;
}

export function errorMessage(e: unknown): string {
  if (e instanceof ApiError) return e.message;
  return GENERIC_MESSAGE;
}
