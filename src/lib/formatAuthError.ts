/**
 * Human-readable auth / OAuth error string for store `error` + Login banner.
 * Prefer structured OAuth `error_description` / `error` on `Error.code`
 * (SDK sets `code` from popup payload; `message` may be `[object Object]`).
 * SC-AUTH-05 / SC-AUTH-16 / design D3.
 */
export function formatAuthError(e: unknown): string {
  if (e && typeof e === 'object') {
    const anyErr = e as {
      code?: unknown;
      message?: unknown;
      error_description?: unknown;
      error?: unknown;
    };

    const fromStructured = pickOAuthText(anyErr.code) ?? pickOAuthText(e);
    if (fromStructured) {
      return fromStructured;
    }

    if (
      typeof anyErr.message === 'string' &&
      anyErr.message &&
      anyErr.message !== '[object Object]'
    ) {
      return anyErr.message;
    }

    if (anyErr.code !== undefined) {
      const serialized = safeJson(anyErr.code);
      if (serialized && serialized !== '[object Object]') {
        return serialized;
      }
    }

    const serialized = safeJson(e);
    if (serialized && serialized !== '[object Object]') {
      return serialized;
    }
  }

  if (typeof e === 'string' && e) {
    return e;
  }

  const fallback = String(e);
  return fallback === '[object Object]' ? safeJson(e) || fallback : fallback;
}

function pickOAuthText(payload: unknown): string | null {
  if (!payload || typeof payload !== 'object') {
    return null;
  }
  const o = payload as { error_description?: unknown; error?: unknown };
  if (typeof o.error_description === 'string' && o.error_description.trim()) {
    return o.error_description;
  }
  if (typeof o.error === 'string' && o.error.trim()) {
    return o.error;
  }
  return null;
}

function safeJson(value: unknown): string | null {
  try {
    return JSON.stringify(value);
  } catch {
    return null;
  }
}
