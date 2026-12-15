import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  ProductDescriptionPayload,
  handleGenerateProductDescription,
} from '../server/aiCsService.ts';

interface VercelLikeRequest extends IncomingMessage {
  body?: ProductDescriptionPayload;
}

export default async function handler(req: VercelLikeRequest, res: ServerResponse) {
  if (req.method !== 'POST') {
    res.statusCode = 405;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: 'Method Not Allowed' }));
    return;
  }

  let payload: ProductDescriptionPayload = req.body || {};
  if (!req.body) {
    const chunks: Buffer[] = [];
    for await (const chunk of req) {
      chunks.push(Buffer.from(chunk));
    }
    const raw = Buffer.concat(chunks).toString('utf8');
    payload = (raw ? JSON.parse(raw) : {}) as ProductDescriptionPayload;
  }

  const result = await handleGenerateProductDescription(payload);
  res.statusCode = result.status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(result.body));
}
