/**
 * Security validation & sanitization utilities shared across client and server.
 */

/**
 * Checks whether a path is a safe same-origin relative route (starts with `/`
 * and cannot be interpreted as a protocol-relative `//evil.com`, backslash `/\`,
 * or scheme URI).
 */
export function isSafeInternalPath(path?: string | null): path is string {
  if (!path || typeof path !== 'string') return false;
  const trimmed = path.trim();
  if (!trimmed.startsWith('/')) return false;
  if (trimmed.startsWith('//') || trimmed.startsWith('/\\')) return false;
  if (/[\u0000-\u001F\u007F]/.test(trimmed)) return false;
  if (/^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(trimmed)) return false;
  return true;
}

/**
 * Resolves a safe post-authentication redirect path while respecting admin vs
 * customer role boundaries.
 */
export function resolveSafePostAuthRedirect(
  candidatePath: string | null | undefined,
  isAdmin: boolean
): string {
  const safePath = isSafeInternalPath(candidatePath) ? candidatePath.trim() : null;
  if (isAdmin) {
    return safePath && safePath.startsWith('/admin') ? safePath : '/admin/dashboard';
  }
  if (!safePath || safePath.startsWith('/admin') || safePath.startsWith('/login') || safePath.startsWith('/register')) {
    return '/';
  }
  return safePath;
}

/**
 * Allows only `https://` URLs (plus `http://localhost` / `http://127.0.0.1` for local dev
 * or safe same-origin `/...` asset paths), blocking `javascript:`, `data:text/html`, etc.
 */
export function sanitizeSafeAssetUrl(rawUrl?: string | null): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  if (isSafeInternalPath(trimmed)) return trimmed;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') return parsed.toString();
    if (
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
    ) {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Neutralizes spreadsheet formula injection (CSV/DDE injection) when a string cell
 * begins with `=`, `+`, `-`, `@`, tab, or CR, while preserving normal numbers.
 */
export function neutralizeCsvFormula(value: string | number): string {
  if (typeof value === 'number') return String(value);
  const str = String(value ?? '');
  if (!str) return '';
  if (/^[=+\-@\t\r]/.test(str) && !/^-\d+(\.\d+)?$/.test(str)) {
    return `'${str}`;
  }
  return str;
}
