import type { IncomingMessage, ServerResponse } from 'node:http';
import { handleSitemapRequest } from '../server/sitemapService.ts';

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  if (req.method && req.method !== 'GET' && req.method !== 'HEAD') {
    res.statusCode = 405;
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.end('Method Not Allowed');
    return;
  }

  await handleSitemapRequest(req, res);
}
