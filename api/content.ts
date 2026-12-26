import type { IncomingMessage, ServerResponse } from 'node:http';
import { readJsonBodyWithLimit, sendJson } from '../server/aiCsService.ts';
import {
  handleContentFeedHttpRequest,
  handleCronDailyContentHttpRequest,
  handleManualAgentRunHttpRequest,
  incrementContentViewBySlug,
} from '../server/contentAgentService.ts';

export default async function handler(
  req: IncomingMessage & { body?: unknown },
  res: ServerResponse
) {
  const reqUrl = new URL(req.url || '/api/content', 'http://localhost');
  const action = (reqUrl.searchParams.get('action') || '').toLowerCase();

  if (action === 'cron' || reqUrl.pathname.endsWith('/cron-daily-content')) {
    await handleCronDailyContentHttpRequest(req, res);
    return;
  }

  if (action === 'run' || reqUrl.pathname.endsWith('/content-agent-run')) {
    await handleManualAgentRunHttpRequest(req, res);
    return;
  }

  if (action === 'view' || reqUrl.pathname.endsWith('/content-view')) {
    if (req.method !== 'POST') {
      sendJson(res, 405, { error: 'Method Not Allowed' });
      return;
    }
    const bodyResult = await readJsonBodyWithLimit<{ slug?: string }>(req);
    const slug =
      bodyResult.ok && typeof bodyResult.data.slug === 'string' ? bodyResult.data.slug : '';
    const viewCount = await incrementContentViewBySlug(slug);
    sendJson(res, 200, { ok: true, viewCount });
    return;
  }

  // Default: 'feed' or /api/content-feed
  await handleContentFeedHttpRequest(req, res);
}
