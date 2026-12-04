import test from 'node:test';
import assert from 'node:assert/strict';
import { sameOrigin } from '../lib/access';

test('same-origin browser requests work when Next uses its bind address in request.url', () => {
  const request = new Request('http://0.0.0.0:3000/api/map', {
    headers: { host: 'localhost:3000', origin: 'http://localhost:3000' },
  });
  assert.equal(sameOrigin(request), true);
});

test('unrelated origins, different ports, protocols and malformed origins stay blocked', () => {
  for (const origin of ['http://evil.example', 'http://localhost:3001', 'https://localhost:3000', 'null', 'bad-url']) {
    assert.equal(sameOrigin(new Request('http://0.0.0.0:3000/api/map', {
      headers: { host: 'localhost:3000', origin },
    })), false, origin);
  }
});

test('requests without a Host header use the URL origin', () => {
  assert.equal(sameOrigin(new Request('https://example.com/api/map', {
    headers: { origin: 'https://example.com' },
  })), true);
});
