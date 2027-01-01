import http from 'node:http';

const mockApiPort = Number(process.env.MOCK_API_PORT ?? 8000);
const mockApiHost = process.env.MOCK_API_HOST ?? '127.0.0.1';

const defaultAccountFixture = {
  id: '8eec3cb7-e67d-440d-a911-000000000001',
  handle: 'umi_rider',
  display_name: 'うみ',
  email: 'umi@example.com',
};

let currentDisplayName = defaultAccountFixture.display_name;
let accountDeleted = false;

function getCurrentAccount() {
  return { ...defaultAccountFixture, display_name: currentDisplayName };
}

function createSessionResponse() {
  return {
    account: getCurrentAccount(),
    access_token: 'access-demo',
    token_type: 'Bearer',
    expires_in: 3600,
    refresh_token: 'refresh-demo',
  };
}

function resetMockAccount() {
  currentDisplayName = defaultAccountFixture.display_name;
  accountDeleted = false;
}

function sendResponse(res, status, body) {
  res.statusCode = status;
  if (body === undefined) {
    res.end();
    return;
  }
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(body));
}

function sendUnauthorizedResponse(res) {
  return sendResponse(res, 401, {
    code: 'unauthorized',
    message: '認証情報を確認してください。',
  });
}

function readRequestBody(req) {
  return new Promise((resolve) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => resolve(Buffer.concat(chunks).toString()));
  });
}

function parseJsonObject(rawBody) {
  try {
    const parsedBody = JSON.parse(rawBody);
    return parsedBody !== null &&
      typeof parsedBody === 'object' &&
      !Array.isArray(parsedBody)
      ? parsedBody
      : {};
  } catch {
    return {};
  }
}

const mockApiServer = http.createServer(async (req, res) => {
  const rawBody = await readRequestBody(req);
  const method = req.method ?? 'GET';
  const url = req.url ?? '/';
  console.log(method, url);

  if (url === '/health' && method === 'GET') {
    return sendResponse(res, 200, { ok: true });
  }
  if (url === '/v1/auth/login' && method === 'POST') {
    resetMockAccount();
    return sendResponse(res, 200, createSessionResponse());
  }
  if (url === '/v1/auth/register' && method === 'POST') {
    resetMockAccount();
    return sendResponse(res, 201, createSessionResponse());
  }
  if (url === '/v1/auth/refresh' && method === 'POST') {
    if (accountDeleted) {
      return sendUnauthorizedResponse(res);
    }
    return sendResponse(res, 200, createSessionResponse());
  }
  if (url === '/v1/auth/logout' && method === 'POST') {
    return sendResponse(res, 204);
  }
  if (url === '/v1/me' && method === 'GET') {
    if (accountDeleted) {
      return sendUnauthorizedResponse(res);
    }
    return sendResponse(res, 200, getCurrentAccount());
  }
  if (url === '/v1/me' && method === 'PATCH') {
    if (accountDeleted) {
      return sendUnauthorizedResponse(res);
    }
    const requestBody = parseJsonObject(rawBody);
    const displayNameValue =
      typeof requestBody.display_name === 'string'
        ? requestBody.display_name.trim()
        : '';
    if (!displayNameValue) {
      return sendResponse(res, 422, {
        code: 'validation_error',
        message: '入力内容を確認してください。',
        issues: [
          { field: 'display_name', message: '表示名を入力してください。' },
        ],
      });
    }
    if (displayNameValue.length > 40) {
      return sendResponse(res, 422, {
        code: 'validation_error',
        message: '入力内容を確認してください。',
        issues: [
          {
            field: 'display_name',
            message: '表示名は40文字以内で入力してください。',
          },
        ],
      });
    }
    currentDisplayName = displayNameValue;
    return sendResponse(res, 200, getCurrentAccount());
  }
  if (url === '/v1/me' && method === 'DELETE') {
    if (accountDeleted) {
      return sendUnauthorizedResponse(res);
    }
    accountDeleted = true;
    return sendResponse(res, 204);
  }
  return sendResponse(res, 404, { code: 'not_found', message: 'not found' });
});

mockApiServer.listen(mockApiPort, mockApiHost, () => {
  console.log(`mock API listening on http://${mockApiHost}:${mockApiPort}`);
});
