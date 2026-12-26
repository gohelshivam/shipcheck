import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createApp } from '../src/app.js';

let server;
let url;

before(async () => {
  server = createApp({ APP_ENV: 'test', APP_REVISION: 'v1' }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  url = `http://127.0.0.1:${server.address().port}`;
});

after(() => new Promise((resolve) => server.close(resolve)));

test('GET /health returns ok status', async () => {
  const res = await fetch(`${url}/health`);
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.status, 'ok');
  assert.equal(data.revision, 'v1');
});

test('GET /api/hello returns greeting JSON', async () => {
  const res = await fetch(`${url}/api/hello`);
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.message, 'Hello from Shipcheck!');
  assert.equal(data.environment, 'test');
  assert.equal(data.revision, 'v1');
});

test('GET / serves the HTML page', async () => {
  const res = await fetch(url);
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.match(html, /Shipcheck/);
});

test('unknown route returns 404 JSON', async () => {
  const res = await fetch(`${url}/missing`);
  assert.equal(res.status, 404);
  assert.deepEqual(await res.json(), { error: 'Not found' });
});
