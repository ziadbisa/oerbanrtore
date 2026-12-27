import dotenv from 'dotenv';
import fs from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';

export const MAX_JSON_BODY_BYTES = 64 * 1024;

let parsedEnvFilesCache: Record<string, string> | null = null;

function loadDotEnvFilesOnce(): Record<string, string> {
  if (parsedEnvFilesCache) return parsedEnvFilesCache;
  const merged: Record<string, string> = {};
  for (const filename of ['.env', '.env.local']) {
    const filePath = path.resolve(process.cwd(), filename);
    if (!fs.existsSync(filePath)) continue;
    try {
      const parsed = dotenv.parse(fs.readFileSync(filePath, 'utf8'));
      Object.assign(merged, parsed);
    } catch {
      // Ignore unreadable env file
    }
  }
  parsedEnvFilesCache = merged;
  return merged;
}

export function resolveEnvValue(envVarNames: string[]): string | undefined {
  const isValidVal = (val?: string) =>
    Boolean(val && val.trim() && val.trim() !== 'MY_GEMINI_API_KEY');

  for (const varName of envVarNames) {
    if (isValidVal(process.env[varName])) {
      return process.env[varName]!.trim();
    }
  }

  const fileVars = loadDotEnvFilesOnce();
  for (const varName of envVarNames) {
    const candidate = fileVars[varName]?.trim();
    if (isValidVal(candidate)) {
      process.env[varName] = candidate;
      return candidate;
    }
  }

  return undefined;
}

function isLoopbackAddress(addr?: string): boolean {
  if (!addr) return true;
  const normalized = addr.trim().toLowerCase();
  return (
    normalized === '127.0.0.1' ||
    normalized === '::1' ||
    normalized === '::ffff:127.0.0.1' ||
    normalized === '0.0.0.0' ||
    normalized === '::'
  );
}

export function extractClientIp(req: IncomingMessage, fallback = 'local'): string {
  const firstHeaderIp = (val?: string | string[]) => {
    const raw = Array.isArray(val) ? val[0] : val;
    return typeof raw === 'string' && raw.trim() ? raw.split(',')[0].trim().slice(0, 64) : '';
  };

  // Prefer platform-injected non-spoofable Vercel header
  const vercelIp = firstHeaderIp(req.headers['x-vercel-forwarded-for']);
  if (vercelIp) return vercelIp;

  // On direct non-proxied Node hosts, trust socket remoteAddress over spoofable X-Real-IP / XFF
  const socketIp = req.socket?.remoteAddress?.trim();
  const isVercelRuntime = process.env.VERCEL === '1';
  if (socketIp && !isVercelRuntime && !isLoopbackAddress(socketIp)) {
    return socketIp.slice(0, 64);
  }

  const realIp = firstHeaderIp(req.headers['x-real-ip']);
  if (realIp) return realIp;

  if (socketIp) {
    return socketIp.slice(0, 64);
  }

  const xff = req.headers['x-forwarded-for'];
  const rawXff = Array.isArray(xff) ? xff[0] : xff;
  if (typeof rawXff === 'string' && rawXff.trim()) {
    const parts = rawXff
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length > 0) {
      return parts[parts.length - 1].slice(0, 64);
    }
  }
  return fallback.slice(0, 64);
}

export function validateSameOriginBrowserRequest(
  req?: IncomingMessage
): { ok: true } | { ok: false; status: 403; error: string } {
  if (!req) return { ok: true };

  const rawFetchSite = req.headers['sec-fetch-site'];
  const fetchSite = (Array.isArray(rawFetchSite) ? rawFetchSite[0] : rawFetchSite || '')
    .trim()
    .toLowerCase();
  if (fetchSite === 'cross-site') {
    return {
      ok: false,
      status: 403,
      error: 'Permintaan lintas domain (cross-site) tidak diizinkan.',
    };
  }

  const rawOrigin = req.headers.origin;
  const originHeader = (Array.isArray(rawOrigin) ? rawOrigin[0] : rawOrigin || '').trim();
  if (!originHeader) {
    return { ok: true };
  }

  let parsedOrigin: URL;
  try {
    parsedOrigin = new URL(originHeader);
  } catch {
    return { ok: false, status: 403, error: 'Header Origin tidak valid.' };
  }

  const rawForwardedHost = req.headers['x-forwarded-host'];
  const rawHost = Array.isArray(rawForwardedHost)
    ? rawForwardedHost[0]
    : rawForwardedHost || (Array.isArray(req.headers.host) ? req.headers.host[0] : req.headers.host);
  const requestHost = (rawHost || '').split(',')[0].trim().toLowerCase();

  const originHost = parsedOrigin.host.toLowerCase();
  const originHostname = parsedOrigin.hostname.toLowerCase();
  const configuredSiteUrl = resolveEnvValue(['VITE_SITE_URL']);
  let configuredOrigin = '';
  if (configuredSiteUrl) {
    try {
      configuredOrigin = new URL(configuredSiteUrl).origin.toLowerCase();
    } catch {
      configuredOrigin = '';
    }
  }

  const isSameHost = Boolean(requestHost && originHost === requestHost);
  const isLocal = originHostname === 'localhost' || originHostname === '127.0.0.1';
  const isCustomDomain =
    parsedOrigin.protocol === 'https:' && /^(www\.)?oerbanstore\.my\.id$/.test(originHostname);
  const isConfiguredSite = Boolean(configuredOrigin && parsedOrigin.origin.toLowerCase() === configuredOrigin);
  const isCanonicalVercel =
    parsedOrigin.protocol === 'https:' && originHostname === 'oerbanrtore.vercel.app';

  if (isSameHost || isLocal || isCustomDomain || isConfiguredSite || isCanonicalVercel) {
    return { ok: true };
  }

  return {
    ok: false,
    status: 403,
    error: 'Origin permintaan tidak diizinkan untuk mengakses endpoint ini.',
  };
}

export async function readJsonBodyWithLimit<T extends object>(
  req: IncomingMessage & { body?: unknown },
  maxBytes: number = MAX_JSON_BODY_BYTES
): Promise<{ ok: true; data: T } | { ok: false; status: 400 | 413; error: string }> {
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === 'string') {
      if (Buffer.byteLength(req.body, 'utf8') > maxBytes) {
        return { ok: false, status: 413, error: 'Ukuran payload melebihi batas maksimal (64 KB).' };
      }
      try {
        const parsed = req.body ? JSON.parse(req.body) : {};
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          return { ok: false, status: 400, error: 'Payload JSON harus berupa objek.' };
        }
        return { ok: true, data: parsed as T };
      } catch {
        return { ok: false, status: 400, error: 'Payload JSON tidak valid.' };
      }
    }
    if (typeof req.body === 'object' && !Array.isArray(req.body)) {
      const serialized = JSON.stringify(req.body);
      if (Buffer.byteLength(serialized, 'utf8') > maxBytes) {
        return { ok: false, status: 413, error: 'Ukuran payload melebihi batas maksimal (64 KB).' };
      }
      return { ok: true, data: req.body as T };
    }
    return { ok: false, status: 400, error: 'Payload JSON tidak valid.' };
  }

  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    let totalBytes = 0;
    let settled = false;

    const finish = (
      result: { ok: true; data: T } | { ok: false; status: 400 | 413; error: string }
    ) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };

    req.on('data', (chunk: Buffer | string) => {
      if (settled) return;
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      totalBytes += buf.length;
      if (totalBytes > maxBytes) {
        req.pause();
        finish({
          ok: false,
          status: 413,
          error: 'Ukuran payload melebihi batas maksimal (64 KB).',
        });
        return;
      }
      chunks.push(buf);
    });

    req.on('end', () => {
      if (settled) return;
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) {
        finish({ ok: true, data: {} as T });
        return;
      }
      try {
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          finish({ ok: false, status: 400, error: 'Payload JSON harus berupa objek.' });
          return;
        }
        finish({ ok: true, data: parsed as T });
      } catch {
        finish({ ok: false, status: 400, error: 'Payload JSON tidak valid.' });
      }
    });

    req.on('error', () => {
      finish({ ok: false, status: 400, error: 'Gagal membaca request payload.' });
    });
  });
}

export function sendJson(res: ServerResponse, statusCode: number, data: unknown) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(data));
}
