import type { IncomingMessage, ServerResponse } from 'node:http';
import { handleContentFeedHttpRequest } from '../server/contentAgentService.ts';

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  await handleContentFeedHttpRequest(req, res);
}
