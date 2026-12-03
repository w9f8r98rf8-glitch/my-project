import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';

describe('REST API', () => {
  let server;
  let baseUrl;

  before(async () => {
    const app = createApp();
    await new Promise((resolve) => {
      server = app.listen(0, '127.0.0.1', resolve);
    });
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}`;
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

  it('supports full CRUD lifecycle on /api/items', async () => {
    // Initially empty
    const listRes1 = await fetch(`${baseUrl}/api/items`);
    assert.equal(listRes1.status, 200);
    assert.deepEqual(await listRes1.json(), { items: [] });

    // Create
    const createRes = await fetch(`${baseUrl}/api/items`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: '  Widget  ', description: 'First item' }),
    });
    assert.equal(createRes.status, 201);
    const { item: created } = await createRes.json();
    assert.ok(created.id);
    assert.equal(created.name, 'Widget');
    assert.equal(created.description, 'First item');

    // Get by ID
    const getRes = await fetch(`${baseUrl}/api/items/${created.id}`);
    assert.equal(getRes.status, 200);
    const { item: fetched } = await getRes.json();
    assert.deepEqual(fetched, created);

    // Partial update (PATCH)
    const patchRes = await fetch(`${baseUrl}/api/items/${created.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ description: 'Updated description' }),
    });
    assert.equal(patchRes.status, 200);
    const { item: patched } = await patchRes.json();
    assert.equal(patched.name, 'Widget');
    assert.equal(patched.description, 'Updated description');

    // Full update (PUT)
    const putRes = await fetch(`${baseUrl}/api/items/${created.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Gadget' }),
    });
    assert.equal(putRes.status, 200);
    const { item: replaced } = await putRes.json();
    assert.equal(replaced.name, 'Gadget');
    assert.equal(replaced.description, '');

    // List contains updated item
    const listRes2 = await fetch(`${baseUrl}/api/items`);
    assert.equal(listRes2.status, 200);
    const { items } = await listRes2.json();
    assert.equal(items.length, 1);
    assert.equal(items[0].id, created.id);

    // Delete
    const deleteRes = await fetch(`${baseUrl}/api/items/${created.id}`, {
      method: 'DELETE',
    });
    assert.equal(deleteRes.status, 204);

    // Verify deleted
    const afterDeleteRes = await fetch(`${baseUrl}/api/items/${created.id}`);
    assert.equal(afterDeleteRes.status, 404);
  });

  it('validates payloads and returns 400 on bad input', async () => {
    const missingName = await fetch(`${baseUrl}/api/items`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ description: 'No name' }),
    });
    assert.equal(missingName.status, 400);

    const emptyPatch = await fetch(`${baseUrl}/api/items/some-id`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    assert.equal(emptyPatch.status, 400);

    const badJson = await fetch(`${baseUrl}/api/items`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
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
    });
    assert.equal(missingDelete.status, 404);

    const missingGet = await fetch(`${baseUrl}/api/items/nonexistent`);
    assert.equal(missingGet.status, 404);

    const missingPut = await fetch(`${baseUrl}/api/items/nonexistent`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Ghost' }),
    });
    assert.equal(missingPut.status, 404);

    const missingPatch = await fetch(`${baseUrl}/api/items/nonexistent`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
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
        headers: { 'Content-Type': 'application/json' },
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
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Alpha', description: '  First  ' }),
    });
    assert.equal(firstRes.status, 201);
    const { item: first } = await firstRes.json();
    assert.equal(first.description, 'First');

    const secondRes = await fetch(`${baseUrl}/api/items`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Beta' }),
    });
    assert.equal(secondRes.status, 201);
    const { item: second } = await secondRes.json();

    const patchRes = await fetch(`${baseUrl}/api/items/${first.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Alpha Prime' }),
    });
    assert.equal(patchRes.status, 200);
    const { item: patched } = await patchRes.json();
    assert.equal(patched.name, 'Alpha Prime');
    assert.equal(patched.description, 'First');
    assert.equal(patched.createdAt, first.createdAt);

    const listRes = await fetch(`${baseUrl}/api/items`);
    assert.equal(listRes.status, 200);
    const { items } = await listRes.json();
    assert.deepEqual(
      items.map((item) => item.id),
      [first.id, second.id],
    );

    await fetch(`${baseUrl}/api/items/${first.id}`, { method: 'DELETE' });
    await fetch(`${baseUrl}/api/items/${second.id}`, { method: 'DELETE' });
  });
});
