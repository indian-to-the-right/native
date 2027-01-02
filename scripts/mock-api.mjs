import http from 'node:http';

const mockApiPort = Number(process.env.MOCK_API_PORT ?? 8000);
const mockApiHost = process.env.MOCK_API_HOST ?? '127.0.0.1';

const defaultAccountFixture = {
  id: '8eec3cb7-e67d-440d-a911-000000000001',
  handle: 'umi_rider',
  display_name: 'うみ',
  email: 'umi@example.com',
};
const defaultPassword = 'example-only-password'; // gitleaks:allow

let currentDisplayName = defaultAccountFixture.display_name;
let accountDeleted = false;
let tokenSequence = 0;
const sessionsByRefreshToken = new Map();
const activeAccessTokens = new Set();

function getCurrentAccount() {
  return { ...defaultAccountFixture, display_name: currentDisplayName };
}

function issueSession() {
  tokenSequence += 1;
  const accessToken = `access-demo-${tokenSequence}`;
  const refreshToken = `refresh-demo-${tokenSequence}`;
  sessionsByRefreshToken.set(refreshToken, accessToken);
  activeAccessTokens.add(accessToken);
  return {
    account: getCurrentAccount(),
    access_token: accessToken,
    token_type: 'Bearer',
    expires_in: 3600,
    refresh_token: refreshToken,
  };
}

function revokeAllSessions() {
  sessionsByRefreshToken.clear();
  activeAccessTokens.clear();
}

function resetMockAccount() {
  currentDisplayName = defaultAccountFixture.display_name;
  accountDeleted = false;
  revokeAllSessions();
}

function extractBearerToken(req) {
  const header = req.headers.authorization;
  if (typeof header !== 'string' || !header.startsWith('Bearer ')) {
    return undefined;
  }
  return header.slice('Bearer '.length).trim();
}

function isAuthorizedRequest(req) {
  if (accountDeleted) {
    return false;
  }
  const token = extractBearerToken(req);
  return token !== undefined && activeAccessTokens.has(token);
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
    const requestBody = parseJsonObject(rawBody);
    if (
      requestBody.email !== defaultAccountFixture.email ||
      requestBody.password !== defaultPassword
    ) {
      return sendUnauthorizedResponse(res);
    }
    resetMockAccount();
    return sendResponse(res, 200, issueSession());
  }
  if (url === '/v1/auth/register' && method === 'POST') {
    const requestBody = parseJsonObject(rawBody);
    if (
      typeof requestBody.email !== 'string' ||
      typeof requestBody.password !== 'string' ||
      requestBody.password.length < 12 ||
      typeof requestBody.display_name !== 'string' ||
      !requestBody.display_name.trim()
    ) {
      return sendResponse(res, 422, {
        code: 'validation_error',
        message: '入力内容を確認してください。',
      });
    }
    resetMockAccount();
    currentDisplayName = requestBody.display_name.trim();
    return sendResponse(res, 201, issueSession());
  }
  if (url === '/v1/auth/refresh' && method === 'POST') {
    const requestBody = parseJsonObject(rawBody);
    const refreshToken =
      typeof requestBody.refresh_token === 'string'
        ? requestBody.refresh_token
        : undefined;
    if (
      accountDeleted ||
      !refreshToken ||
      !sessionsByRefreshToken.has(refreshToken)
    ) {
      return sendUnauthorizedResponse(res);
    }
    const previousAccessToken = sessionsByRefreshToken.get(refreshToken);
    sessionsByRefreshToken.delete(refreshToken);
    activeAccessTokens.delete(previousAccessToken);
    return sendResponse(res, 200, issueSession());
  }
  if (url === '/v1/auth/logout' && method === 'POST') {
    const requestBody = parseJsonObject(rawBody);
    const refreshToken =
      typeof requestBody.refresh_token === 'string'
        ? requestBody.refresh_token
        : undefined;
    if (refreshToken && sessionsByRefreshToken.has(refreshToken)) {
      const accessToken = sessionsByRefreshToken.get(refreshToken);
      sessionsByRefreshToken.delete(refreshToken);
      activeAccessTokens.delete(accessToken);
    }
    return sendResponse(res, 204);
  }
  if (url === '/v1/me' && method === 'GET') {
    if (!isAuthorizedRequest(req)) {
      return sendUnauthorizedResponse(res);
    }
    return sendResponse(res, 200, getCurrentAccount());
  }
  if (url === '/v1/me' && method === 'PATCH') {
    if (!isAuthorizedRequest(req)) {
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
    if (!isAuthorizedRequest(req)) {
      return sendUnauthorizedResponse(res);
    }
    accountDeleted = true;
    revokeAllSessions();
    return sendResponse(res, 204);
  }
  return sendResponse(res, 404, { code: 'not_found', message: 'not found' });
});

mockApiServer.listen(mockApiPort, mockApiHost, () => {
  console.log(`mock API listening on http://${mockApiHost}:${mockApiPort}`);
});
