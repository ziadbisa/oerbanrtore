import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  type ProductDescriptionPayload,
  handleGenerateProductDescription,
  readJsonBodyWithLimit,
  sendJson,
  verifyAdminApiRequest,
} from '../server/aiCsService.ts';

export default async function handler(
  req: IncomingMessage & { body?: unknown },
  res: ServerResponse
) {
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method Not Allowed' });
    return;
  }

  const authCheck = await verifyAdminApiRequest(req);
  if (authCheck.ok === false) {
    sendJson(res, authCheck.status, { error: authCheck.error });
    return;
  }

  const bodyResult = await readJsonBodyWithLimit<ProductDescriptionPayload>(req);
  if (bodyResult.ok === false) {
    sendJson(res, bodyResult.status, { error: bodyResult.error });
    return;
  }

  const result = await handleGenerateProductDescription(bodyResult.data);
  sendJson(res, result.status, result.body);
}
