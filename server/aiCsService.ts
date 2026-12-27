import type { IncomingMessage, ServerResponse } from 'node:http';
import type { LookStylistRequestPayload, StyleOrchestraRequestPayload } from '../src/types.ts';
import {
  MAX_JSON_BODY_BYTES,
  extractClientIp,
  readJsonBodyWithLimit,
  resolveEnvValue,
  sendJson,
  validateSameOriginBrowserRequest,
} from './httpUtils.ts';
import {
  type ProductDescriptionPayload,
  type SalesInsightPayload,
  handleGenerateProductDescription,
  handleGenerateSalesInsight,
} from './ai/aiAdminGenerators.ts';
import { handleAiChatPayload } from './ai/aiCustomerChat.ts';
import {
  AI_LOOK_MAX_DAILY,
  AI_ORCHESTRA_MAX_DAILY,
  type AiChatHistoryItem,
  type AiChatRequestPayload,
  type AiChatSuccessResult,
  type CatalogPromptItem,
  MAX_ORCHESTRA_JSON_BYTES,
  getQuotaStatus,
  parseValidatedImageDataUrl,
  resolveAuthenticatedUserIdFromReq,
  verifyAdminApiRequest,
} from './ai/aiShared.ts';
import {
  buildLookImagePromptText,
  handleAiLookStylistPayload,
  handleAiStyleOrchestra,
} from './ai/aiStylistOrchestra.ts';

export {
  AI_LOOK_MAX_DAILY,
  AI_ORCHESTRA_MAX_DAILY,
  MAX_JSON_BODY_BYTES,
  MAX_ORCHESTRA_JSON_BYTES,
  buildLookImagePromptText,
  extractClientIp,
  getQuotaStatus,
  handleAiChatPayload,
  handleAiLookStylistPayload,
  handleAiStyleOrchestra,
  handleGenerateProductDescription,
  handleGenerateSalesInsight,
  parseValidatedImageDataUrl,
  readJsonBodyWithLimit,
  resolveEnvValue,
  sendJson,
  validateSameOriginBrowserRequest,
  verifyAdminApiRequest,
};

export type {
  AiChatHistoryItem,
  AiChatRequestPayload,
  AiChatSuccessResult,
  CatalogPromptItem,
  ProductDescriptionPayload,
  SalesInsightPayload,
};

export async function handleNodeAiChatRequest(
  req: IncomingMessage,
  res: ServerResponse
): Promise<boolean> {
  const url = req.url || '';
  if (url.startsWith('/api/ai-look-stylist')) {
    if (req.method !== 'POST') {
      sendJson(res, 405, { error: 'Method Not Allowed' });
      return true;
    }
    const bodyResult = await readJsonBodyWithLimit<LookStylistRequestPayload>(
      req,
      MAX_ORCHESTRA_JSON_BYTES
    );
    if (bodyResult.ok === false) {
      sendJson(res, bodyResult.status, { error: bodyResult.error });
      return true;
    }
    const remoteIp = extractClientIp(req, 'local');
    const result = await handleAiLookStylistPayload(bodyResult.data, remoteIp, req);
    sendJson(res, result.status, result.body);
    return true;
  }
  if (url.startsWith('/api/ai-style-orchestra')) {
    if (req.method !== 'POST') {
      sendJson(res, 405, { error: 'Method Not Allowed' });
      return true;
    }
    const bodyResult = await readJsonBodyWithLimit<StyleOrchestraRequestPayload>(
      req,
      MAX_ORCHESTRA_JSON_BYTES
    );
    if (bodyResult.ok === false) {
      sendJson(res, bodyResult.status, { error: bodyResult.error });
      return true;
    }
    const remoteIp = extractClientIp(req, 'local');
    const result = await handleAiStyleOrchestra(bodyResult.data, remoteIp, req);
    sendJson(res, result.status, result.body);
    return true;
  }
  if (url.startsWith('/api/ai-sales-insight')) {
    if (req.method !== 'POST') {
      sendJson(res, 405, { error: 'Method Not Allowed' });
      return true;
    }
    const authCheck = await verifyAdminApiRequest(req);
    if (authCheck.ok === false) {
      sendJson(res, authCheck.status, { error: authCheck.error });
      return true;
    }
    const bodyResult = await readJsonBodyWithLimit<SalesInsightPayload>(req);
    if (bodyResult.ok === false) {
      sendJson(res, bodyResult.status, { error: bodyResult.error });
      return true;
    }
    const result = await handleGenerateSalesInsight(bodyResult.data);
    sendJson(res, result.status, result.body);
    return true;
  }

  if (url.startsWith('/api/ai-product-description')) {
    if (req.method !== 'POST') {
      sendJson(res, 405, { error: 'Method Not Allowed' });
      return true;
    }
    const authCheck = await verifyAdminApiRequest(req);
    if (authCheck.ok === false) {
      sendJson(res, authCheck.status, { error: authCheck.error });
      return true;
    }
    const bodyResult = await readJsonBodyWithLimit<ProductDescriptionPayload>(req);
    if (bodyResult.ok === false) {
      sendJson(res, bodyResult.status, { error: bodyResult.error });
      return true;
    }
    const result = await handleGenerateProductDescription(bodyResult.data);
    sendJson(res, result.status, result.body);
    return true;
  }

  if (!url.startsWith('/api/ai-chat')) {
    return false;
  }

  const remoteIp = extractClientIp(req, 'local');

  if (req.method === 'GET' && url.startsWith('/api/ai-chat/quota')) {
    const verifiedUserId = await resolveAuthenticatedUserIdFromReq(req);
    if (!verifiedUserId) {
      sendJson(res, 401, {
        error: 'Silakan masuk terlebih dahulu untuk melihat kuota AI Customer Service.',
      });
      return true;
    }
    const safeKey = `user:${verifiedUserId}::${remoteIp}`;
    sendJson(res, 200, { quota: getQuotaStatus(safeKey) });
    return true;
  }

  if (req.method !== 'POST' || url.startsWith('/api/ai-chat/reset')) {
    sendJson(res, 405, { error: 'Method Not Allowed' });
    return true;
  }

  const bodyResult = await readJsonBodyWithLimit<AiChatRequestPayload>(req);
  if (bodyResult.ok === false) {
    sendJson(res, bodyResult.status, { error: bodyResult.error });
    return true;
  }
  const result = await handleAiChatPayload(bodyResult.data, remoteIp, req);
  sendJson(res, result.status, result.body);
  return true;
}
