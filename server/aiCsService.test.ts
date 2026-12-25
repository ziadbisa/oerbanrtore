import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import type { IncomingMessage, ServerResponse } from 'node:http';
import test from 'node:test';
import {
  extractClientIp,
  handleAiChatPayload,
  handleAiStyleOrchestra,
  handleGenerateProductDescription,
  handleNodeAiChatRequest,
  readJsonBodyWithLimit,
  verifyAdminApiRequest,
} from './aiCsService.ts';

function createMockRequest(options: {
  method?: string;
  url?: string;
  rawBody?: string;
  parsedBody?: unknown;
  headers?: Record<string, string>;
}): IncomingMessage & { body?: unknown } {
  const stream = Readable.from(options.rawBody !== undefined ? [Buffer.from(options.rawBody, 'utf8')] : []);
  return Object.assign(stream, {
    method: options.method || 'POST',
    url: options.url || '/api/ai-chat',
    headers: options.headers || {},
    body: options.parsedBody,
    socket: { remoteAddress: '127.0.0.1' },
  }) as unknown as IncomingMessage & { body?: unknown };
}

function createMockResponse() {
  let statusCode = 200;
  const headers: Record<string, string> = {};
  let bodyText = '';
  const res = {
    get statusCode() {
      return statusCode;
    },
    set statusCode(val: number) {
      statusCode = val;
    },
    setHeader(name: string, value: string) {
      headers[name.toLowerCase()] = value;
    },
    end(chunk?: string) {
      if (chunk) bodyText += chunk;
    },
  } as unknown as ServerResponse;

  return {
    res,
    getStatus: () => statusCode,
    getJson: () => (bodyText ? JSON.parse(bodyText) : null),
  };
}

test('readJsonBodyWithLimit enforces byte size limit (413) and valid JSON object (400)', async () => {
  const validReq = createMockRequest({ rawBody: JSON.stringify({ message: 'Halo CS' }) });
  const validRes = await readJsonBodyWithLimit<{ message: string }>(validReq, 1024);
  assert.equal(validRes.ok, true);
  if (validRes.ok) {
    assert.equal(validRes.data.message, 'Halo CS');
  }

  const badJsonReq = createMockRequest({ rawBody: '{invalid-json' });
  const badJsonRes = await readJsonBodyWithLimit(badJsonReq, 1024);
  assert.equal(badJsonRes.ok, false);
  if (badJsonRes.ok === false) {
    assert.equal(badJsonRes.status, 400);
  }

  const arrayReq = createMockRequest({ rawBody: '[1,2,3]' });
  const arrayRes = await readJsonBodyWithLimit(arrayReq, 1024);
  assert.equal(arrayRes.ok, false);
  if (arrayRes.ok === false) {
    assert.equal(arrayRes.status, 400);
  }

  const oversizedReq = createMockRequest({ rawBody: JSON.stringify({ data: 'x'.repeat(2048) }) });
  const oversizedRes = await readJsonBodyWithLimit(oversizedReq, 512);
  assert.equal(oversizedRes.ok, false);
  if (oversizedRes.ok === false) {
    assert.equal(oversizedRes.status, 413);
  }
});

test('handleAiChatPayload and handleGenerateProductDescription validate input bounds', async () => {
  const emptyChat = await handleAiChatPayload({ message: '   ' }, '10.0.0.1');
  assert.equal(emptyChat.status, 400);

  const longChat = await handleAiChatPayload({ message: 'a'.repeat(601) }, '10.0.0.1');
  assert.equal(longChat.status, 400);

  const missingName = await handleGenerateProductDescription({ fabricSpec: 'Cotton 20s' });
  assert.equal(missingName.status, 400);

  const missingSpec = await handleGenerateProductDescription({ name: 'Boxy Tee' });
  assert.equal(missingSpec.status, 400);
});

test('public /api/ai-chat/reset endpoint is disabled with 405 Method Not Allowed', async () => {
  const req = createMockRequest({
    method: 'POST',
    url: '/api/ai-chat/reset',
    rawBody: JSON.stringify({ clientKey: 'guest-test' }),
  });
  const mock = createMockResponse();
  const handled = await handleNodeAiChatRequest(req, mock.res);
  assert.equal(handled, true);
  assert.equal(mock.getStatus(), 405);
});

test('extractClientIp prefers trusted edge headers over spoofable leftmost X-Forwarded-For', () => {
  const reqVercel = createMockRequest({
    headers: {
      'x-forwarded-for': '1.2.3.4, 10.0.0.1',
      'x-vercel-forwarded-for': '203.0.113.9',
    },
  });
  assert.equal(extractClientIp(reqVercel), '203.0.113.9');

  const reqRealIp = createMockRequest({
    headers: {
      'x-forwarded-for': '1.2.3.4',
      'x-real-ip': '198.51.100.7',
    },
  });
  assert.equal(extractClientIp(reqRealIp), '198.51.100.7');
});

test('verifyAdminApiRequest rejects unauthenticated requests without Authorization header', async () => {
  const req = createMockRequest({
    method: 'POST',
    url: '/api/ai-sales-insight',
    headers: {},
  });
  const res = await verifyAdminApiRequest(req);
  assert.equal(res.ok, false);
  if (res.ok === false) {
    assert.ok(res.status === 401 || res.status === 503);
  }
});

test('handleAiStyleOrchestra rejects empty input and invalid/oversized image data URLs', async () => {
  const emptyRes = await handleAiStyleOrchestra({}, '10.0.0.9');
  assert.equal(emptyRes.status, 400);

  const invalidMimeRes = await handleAiStyleOrchestra(
    {
      imageDataUrl: 'data:text/html;base64,PGh0bWw+PC9odG1sPg==',
      dailyActivity: 'Kerja hybrid',
    },
    '10.0.0.9'
  );
  assert.equal(invalidMimeRes.status, 400);

  const oversizedBase64 = 'A'.repeat(1_200_000);
  const oversizedImgRes = await handleAiStyleOrchestra(
    {
      imageDataUrl: `data:image/webp;base64,${oversizedBase64}`,
      dailyActivity: 'Kerja hybrid',
    },
    '10.0.0.9'
  );
  assert.equal(oversizedImgRes.status, 400);
});
