import type { IncomingMessage, ServerResponse } from 'node:http';
import { handleOpsRequest } from '../server/opsService.ts';

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  await handleOpsRequest(req, res);
}
