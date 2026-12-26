import type { IncomingMessage, ServerResponse } from 'node:http';
import { readJsonBodyWithLimit, sendJson } from '../server/aiCsService.ts';
import { incrementContentViewBySlug } from '../server/contentAgentService.ts';

export default async function handler(
  req: IncomingMessage & { body?: unknown },
  res: ServerResponse
) {
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method Not Allowed' });
    return;
  }

  const bodyResult = await readJsonBodyWithLimit<{ slug?: string }>(req);
  const slug = bodyResult.ok && typeof bodyResult.data.slug === 'string' ? bodyResult.data.slug : '';
  const viewCount = await incrementContentViewBySlug(slug);
  sendJson(res, 200, { ok: true, viewCount });
}
