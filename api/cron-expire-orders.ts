import { createClient } from '@supabase/supabase-js';
import { timingSafeEqual } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { resolveEnvValue, sendJson } from '../server/aiCsService.ts';

function isValidCronSecret(provided: string, expected: string): boolean {
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method Not Allowed' });
    return;
  }

  const expectedSecret = resolveEnvValue(['CRON_SECRET']);
  if (!expectedSecret) {
    sendJson(res, 503, { error: 'CRON_SECRET belum dikonfigurasi di environment server.' });
    return;
  }

  const rawAuth = req.headers.authorization;
  const authHeader = Array.isArray(rawAuth) ? rawAuth[0] : rawAuth;
  const bearer = authHeader?.match(/^Bearer\s+(.+)$/i)?.[1]?.trim() || '';
  if (!bearer || !isValidCronSecret(bearer, expectedSecret)) {
    sendJson(res, 401, { error: 'Unauthorized cron request.' });
    return;
  }

  const supabaseUrl = resolveEnvValue(['supabase_project_url', 'VITE_SUPABASE_URL']);
  const serviceKey = resolveEnvValue(['SUPABASE_SERVICE_ROLE_KEY']);
  if (!supabaseUrl || !serviceKey || serviceKey.includes('YOUR_SUPABASE_SERVICE_ROLE_KEY')) {
    sendJson(res, 503, { error: 'SUPABASE_SERVICE_ROLE_KEY belum dikonfigurasi di server.' });
    return;
  }

  const serviceClient = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data, error } = await serviceClient.rpc('expire_all_overdue_orders');
  if (error) {
    console.error('[Cron] expire_all_overdue_orders failed:', error.message);
    sendJson(res, 500, { error: 'Gagal menjalankan pembersihan pesanan kedaluwarsa.' });
    return;
  }

  sendJson(res, 200, {
    ok: true,
    expiredCount: Number(data || 0),
    ranAt: new Date().toISOString(),
  });
}
