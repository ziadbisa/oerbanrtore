import type { IncomingMessage, ServerResponse } from 'node:http';
import { handleCronDailyContentHttpRequest } from '../server/contentAgentService.ts';

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  await handleCronDailyContentHttpRequest(req, res);
}
