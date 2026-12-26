import type { IncomingMessage, ServerResponse } from 'node:http';
import { handleManualAgentRunHttpRequest } from '../server/contentAgentService.ts';

export default async function handler(
  req: IncomingMessage & { body?: unknown },
  res: ServerResponse
) {
  await handleManualAgentRunHttpRequest(req, res);
}
