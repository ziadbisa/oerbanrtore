import type { IncomingMessage, ServerResponse } from 'node:http';
import type { LookStylistRequestPayload } from '../src/types.ts';
import {
  MAX_ORCHESTRA_JSON_BYTES,
  extractClientIp,
  handleAiLookStylistPayload,
  readJsonBodyWithLimit,
  sendJson,
} from '../server/aiCsService.ts';

export default async function handler(
  req: IncomingMessage & { body?: unknown },
  res: ServerResponse
) {
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method Not Allowed' });
    return;
  }

  const bodyResult = await readJsonBodyWithLimit<LookStylistRequestPayload>(
    req,
    MAX_ORCHESTRA_JSON_BYTES
  );
  if (bodyResult.ok === false) {
    sendJson(res, bodyResult.status, { error: bodyResult.error });
    return;
  }

  const remoteIp = extractClientIp(req, 'vercel');
  const result = await handleAiLookStylistPayload(bodyResult.data, remoteIp, req);
  sendJson(res, result.status, result.body);
}
