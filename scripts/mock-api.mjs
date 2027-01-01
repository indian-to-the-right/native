import http from 'node:http';

const port = Number(process.env.MOCK_API_PORT ?? 8000);
const host = process.env.MOCK_API_HOST ?? '127.0.0.1';

const baseAccount = {
  id: '8eec3cb7-e67d-440d-a911-000000000001',
  handle: 'umi_rider',
  display_name: 'うみ',
  email: 'umi@example.com',
};

let displayName = baseAccount.display_name;
let deleted = false;

function currentAccount() {
  return { ...baseAccount, display_name: displayName };
}

function session() {
  return {
    account: currentAccount(),
    access_token: 'access-demo',
    token_type: 'Bearer',
    expires_in: 3600,
    refresh_token: 'refresh-demo',
  };
}

function resetAccount() {
  displayName = baseAccount.display_name;
  deleted = false;
}

function send(res, status, body) {
  res.statusCode = status;
  if (body === undefined) {
    res.end();
    return;
  }
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(body));
}

function sendUnauthorized(res) {
  return send(res, 401, {
    code: 'unauthorized',
    message: '認証情報を確認してください。',
  });
}

function readBody(req) {
  return new Promise((resolve) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => resolve(Buffer.concat(chunks).toString()));
  });
}

const server = http.createServer(async (req, res) => {
  const raw = await readBody(req);
  const method = req.method ?? 'GET';
  const url = req.url ?? '/';
  console.log(method, url);

  if (url === '/health' && method === 'GET') {
    return send(res, 200, { ok: true });
  }
  if (url === '/v1/auth/login' && method === 'POST') {
    resetAccount();
    return send(res, 200, session());
  }
  if (url === '/v1/auth/register' && method === 'POST') {
    resetAccount();
    return send(res, 201, session());
  }
  if (url === '/v1/auth/refresh' && method === 'POST') {
    if (deleted) {
      return sendUnauthorized(res);
    }
    return send(res, 200, session());
  }
  if (url === '/v1/auth/logout' && method === 'POST') {
    return send(res, 204);
  }
  if (url === '/v1/me' && method === 'GET') {
    if (deleted) {
      return sendUnauthorized(res);
    }
    return send(res, 200, currentAccount());
  }
  if (url === '/v1/me' && method === 'PATCH') {
    if (deleted) {
      return sendUnauthorized(res);
    }
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch {
      parsed = null;
    }
    const body =
      parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)
        ? parsed
        : {};
    const value =
      typeof body.display_name === 'string' ? body.display_name.trim() : '';
    if (!value) {
      return send(res, 422, {
        code: 'validation_error',
        message: '入力内容を確認してください。',
        issues: [
          { field: 'display_name', message: '表示名を入力してください。' },
        ],
      });
    }
    if (value.length > 40) {
      return send(res, 422, {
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
    displayName = value;
    return send(res, 200, currentAccount());
  }
  if (url === '/v1/me' && method === 'DELETE') {
    if (deleted) {
      return sendUnauthorized(res);
    }
    deleted = true;
    return send(res, 204);
  }
  return send(res, 404, { code: 'not_found', message: 'not found' });
});

server.listen(port, host, () => {
  console.log(`mock API listening on http://${host}:${port}`);
});
