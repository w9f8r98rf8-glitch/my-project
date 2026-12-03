import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { signToken } from '../src/auth/token.js';

describe('REST API', () => {
  const jwtSecret = 'test-secret-for-rest-api';
  let server;
  let baseUrl;
  let authToken;
  let authUser;

  function authHeaders(extra = {}) {
    return {
      Authorization: `Bearer ${authToken}`,
      ...extra,
    };
  }

  before(async () => {
    const app = createApp({ jwtSecret, tokenTtlSeconds: 3600 });
    await new Promise((resolve) => {
      server = app.listen(0, '127.0.0.1', resolve);
    });
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}`;

    const registerRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'alice', password: 'password123' }),
    });
    assert.equal(registerRes.status, 201);
    const data = await registerRes.json();
    authToken = data.token;
    authUser = data.user;
  });

  after(async () => {
    await new Promise((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  });

  it('GET / returns API metadata', async () => {
    const res = await fetch(`${baseUrl}/`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.status, 'running');
    assert.equal(body.endpoints.health, '/health');
    assert.equal(body.endpoints.auth, '/api/auth');
    assert.equal(body.endpoints.items, '/api/items');
  });

  it('GET /health returns ok status', async () => {
    const res = await fetch(`${baseUrl}/health`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.status, 'ok');
    assert.equal(typeof body.uptime, 'number');
    assert.ok(Date.parse(body.timestamp));
  });

  it('supports registration, login, and /api/auth/me', async () => {
    assert.ok(authUser.id);
    assert.equal(authUser.username, 'alice');
    assert.equal(authUser.passwordHash, undefined);
    assert.ok(authToken);

    // Duplicate registration (case-insensitive)
    const dupRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'Alice', password: 'password123' }),
    });
    assert.equal(dupRes.status, 409);

    // Invalid registration payloads
    const shortPassRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'bob', password: '123' }),
    });
    assert.equal(shortPassRes.status, 400);

    const shortUserRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'ab', password: 'password123' }),
    });
    assert.equal(shortUserRes.status, 400);

    // Login success
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'alice', password: 'password123' }),
    });
    assert.equal(loginRes.status, 200);
    const loginBody = await loginRes.json();
    assert.equal(loginBody.user.id, authUser.id);
    assert.equal(loginBody.user.passwordHash, undefined);
    assert.ok(loginBody.token);

    // Login failures
    const badPassRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'alice', password: 'wrong-password' }),
    });
    assert.equal(badPassRes.status, 401);

    const unknownUserRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'nobody', password: 'password123' }),
    });
    assert.equal(unknownUserRes.status, 401);

    // GET /api/auth/me
    const meRes = await fetch(`${baseUrl}/api/auth/me`, {
      headers: authHeaders(),
    });
    assert.equal(meRes.status, 200);
    assert.deepEqual(await meRes.json(), { user: authUser });
  });

  it('rejects unauthenticated, tampered, and expired tokens with 401', async () => {
    const unauthRoutes = [
      { method: 'GET', path: '/api/auth/me' },
      { method: 'GET', path: '/api/items' },
      { method: 'POST', path: '/api/items' },
      { method: 'PUT', path: '/api/items/123' },
      { method: 'PATCH', path: '/api/items/123' },
      { method: 'DELETE', path: '/api/items/123' },
    ];

    for (const { method, path } of unauthRoutes) {
      const res = await fetch(`${baseUrl}${path}`, { method });
      assert.equal(res.status, 401, `Expected 401 for unauthenticated ${method} ${path}`);
    }

    const tamperedRes = await fetch(`${baseUrl}/api/items`, {
      headers: { Authorization: `Bearer ${authToken}tampered` },
    });
    assert.equal(tamperedRes.status, 401);

    const expiredToken = signToken(
      { sub: authUser.id, username: authUser.username },
      jwtSecret,
      { expiresInSeconds: -1 },
    );
    const expiredRes = await fetch(`${baseUrl}/api/items`, {
      headers: { Authorization: `Bearer ${expiredToken}` },
    });
    assert.equal(expiredRes.status, 401);
  });

  it('supports full CRUD lifecycle on /api/items when authenticated', async () => {
    // Initially empty
    const listRes1 = await fetch(`${baseUrl}/api/items`, {
      headers: authHeaders(),
    });
    assert.equal(listRes1.status, 200);
    assert.deepEqual(await listRes1.json(), { items: [] });

    // Create
    const createRes = await fetch(`${baseUrl}/api/items`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ name: '  Widget  ', description: 'First item' }),
    });
    assert.equal(createRes.status, 201);
    const { item: created } = await createRes.json();
    assert.ok(created.id);
    assert.equal(created.name, 'Widget');
    assert.equal(created.description, 'First item');
    assert.equal(created.createdBy, authUser.id);

    // Get by ID
    const getRes = await fetch(`${baseUrl}/api/items/${created.id}`, {
      headers: authHeaders(),
    });
    assert.equal(getRes.status, 200);
    const { item: fetched } = await getRes.json();
    assert.deepEqual(fetched, created);

    // Partial update (PATCH)
    const patchRes = await fetch(`${baseUrl}/api/items/${created.id}`, {
      method: 'PATCH',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ description: 'Updated description' }),
    });
    assert.equal(patchRes.status, 200);
    const { item: patched } = await patchRes.json();
    assert.equal(patched.name, 'Widget');
    assert.equal(patched.description, 'Updated description');

    // Full update (PUT)
    const putRes = await fetch(`${baseUrl}/api/items/${created.id}`, {
      method: 'PUT',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ name: 'Gadget' }),
    });
    assert.equal(putRes.status, 200);
    const { item: replaced } = await putRes.json();
    assert.equal(replaced.name, 'Gadget');
    assert.equal(replaced.description, '');

    // List contains updated item
    const listRes2 = await fetch(`${baseUrl}/api/items`, {
      headers: authHeaders(),
    });
    assert.equal(listRes2.status, 200);
    const { items } = await listRes2.json();
    assert.equal(items.length, 1);
    assert.equal(items[0].id, created.id);

    // Delete
    const deleteRes = await fetch(`${baseUrl}/api/items/${created.id}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    assert.equal(deleteRes.status, 204);

    // Verify deleted
    const afterDeleteRes = await fetch(`${baseUrl}/api/items/${created.id}`, {
      headers: authHeaders(),
    });
    assert.equal(afterDeleteRes.status, 404);
  });

  it('validates payloads and returns 400 on bad input', async () => {
    const missingName = await fetch(`${baseUrl}/api/items`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ description: 'No name' }),
    });
    assert.equal(missingName.status, 400);

    const emptyPatch = await fetch(`${baseUrl}/api/items/some-id`, {
      method: 'PATCH',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({}),
    });
    assert.equal(emptyPatch.status, 400);

    const badJson = await fetch(`${baseUrl}/api/items`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: '{invalid json',
    });
    assert.equal(badJson.status, 400);
    const body = await badJson.json();
    assert.equal(body.error, 'Malformed JSON request body.');
  });

  it('returns 404 for unknown routes and missing item IDs', async () => {
    const unknownRoute = await fetch(`${baseUrl}/does-not-exist`);
    assert.equal(unknownRoute.status, 404);
    assert.deepEqual(await unknownRoute.json(), { error: 'Route not found.' });

    const missingDelete = await fetch(`${baseUrl}/api/items/nonexistent`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    assert.equal(missingDelete.status, 404);

    const missingGet = await fetch(`${baseUrl}/api/items/nonexistent`, {
      headers: authHeaders(),
    });
    assert.equal(missingGet.status, 404);

    const missingPut = await fetch(`${baseUrl}/api/items/nonexistent`, {
      method: 'PUT',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ name: 'Ghost' }),
    });
    assert.equal(missingPut.status, 404);

    const missingPatch = await fetch(`${baseUrl}/api/items/nonexistent`, {
      method: 'PATCH',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ name: 'Ghost' }),
    });
    assert.equal(missingPatch.status, 404);
  });

  it('rejects non-object bodies and invalid field types with 400', async () => {
    const invalidPayloads = [
      { method: 'POST', path: '/api/items', body: [] },
      { method: 'POST', path: '/api/items', body: null },
      { method: 'POST', path: '/api/items', body: { name: '   ' } },
      { method: 'POST', path: '/api/items', body: { name: 123 } },
      { method: 'POST', path: '/api/items', body: { name: 'Valid', description: 42 } },
      { method: 'PUT', path: '/api/items/some-id', body: { description: 'Missing name' } },
      { method: 'PATCH', path: '/api/items/some-id', body: { name: '' } },
      { method: 'PATCH', path: '/api/items/some-id', body: { description: false } },
    ];

    for (const { method, path, body } of invalidPayloads) {
      const res = await fetch(`${baseUrl}${path}`, {
        method,
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(body),
      });
      assert.equal(res.status, 400, `Expected 400 for ${method} ${path} with ${JSON.stringify(body)}`);
      const payload = await res.json();
      assert.equal(typeof payload.error, 'string');
    }
  });

  it('preserves insertion order, trims descriptions, and keeps createdAt on PATCH', async () => {
    const firstRes = await fetch(`${baseUrl}/api/items`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ name: 'Alpha', description: '  First  ' }),
    });
    assert.equal(firstRes.status, 201);
    const { item: first } = await firstRes.json();
    assert.equal(first.description, 'First');

    const secondRes = await fetch(`${baseUrl}/api/items`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ name: 'Beta' }),
    });
    assert.equal(secondRes.status, 201);
    const { item: second } = await secondRes.json();

    const patchRes = await fetch(`${baseUrl}/api/items/${first.id}`, {
      method: 'PATCH',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ name: 'Alpha Prime' }),
    });
    assert.equal(patchRes.status, 200);
    const { item: patched } = await patchRes.json();
    assert.equal(patched.name, 'Alpha Prime');
    assert.equal(patched.description, 'First');
    assert.equal(patched.createdAt, first.createdAt);

    const listRes = await fetch(`${baseUrl}/api/items`, {
      headers: authHeaders(),
    });
    assert.equal(listRes.status, 200);
    const { items } = await listRes.json();
    assert.deepEqual(
      items.map((item) => item.id),
      [first.id, second.id],
    );

    await fetch(`${baseUrl}/api/items/${first.id}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    await fetch(`${baseUrl}/api/items/${second.id}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
  });
});
