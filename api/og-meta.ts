import type { IncomingMessage, ServerResponse } from 'node:http';
import { handleOgMetaRequest } from '../server/ogMetaService.ts';

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.statusCode = 405;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: 'Method Not Allowed' }));
    return;
  }

  await handleOgMetaRequest(req, res);
}
