import type { IncomingMessage, ServerResponse } from 'node:http';
import { AiChatRequestPayload, handleAiChatPayload } from '../server/aiCsService.ts';

interface VercelLikeRequest extends IncomingMessage {
  body?: AiChatRequestPayload;
}

export default async function handler(req: VercelLikeRequest, res: ServerResponse) {
  if (req.method !== 'POST') {
    res.statusCode = 405;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: 'Method Not Allowed' }));
    return;
  }

  const remoteIp =
    (typeof req.headers['x-forwarded-for'] === 'string'
      ? req.headers['x-forwarded-for'].split(',')[0].trim()
      : req.socket?.remoteAddress) || 'vercel';

  let payload: AiChatRequestPayload = req.body || { message: '' };
  if (!req.body) {
    const chunks: Buffer[] = [];
    for await (const chunk of req) {
      chunks.push(Buffer.from(chunk));
    }
    const raw = Buffer.concat(chunks).toString('utf8');
    payload = (raw ? JSON.parse(raw) : { message: '' }) as AiChatRequestPayload;
  }

  const result = await handleAiChatPayload(payload, remoteIp);
  res.statusCode = result.status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(result.body));
}
