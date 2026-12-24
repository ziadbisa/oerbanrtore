import type { IncomingMessage, ServerResponse } from 'node:http';
import { readJsonBodyWithLimit, sendJson } from '../server/aiCsService.ts';
import { handleMidtransSyncStatus } from '../server/midtransService.ts';

export default async function handler(
  req: IncomingMessage & { body?: unknown },
  res: ServerResponse
) {
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method Not Allowed' });
    return;
  }

  const bodyResult = await readJsonBodyWithLimit<{ orderNumber?: string }>(req);
  if (bodyResult.ok === false) {
    sendJson(res, bodyResult.status, { error: bodyResult.error });
    return;
  }

  const result = await handleMidtransSyncStatus(req, bodyResult.data.orderNumber || '');
  sendJson(res, result.status, result.body);
}
