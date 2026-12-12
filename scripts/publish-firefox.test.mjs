import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { token } from './publish-firefox.mjs';

test('the AMO JWT is signed with the API secret and names the API key as issuer', () => {
  const [head, claims, signature] = token('user:123:45', 'secret', 1000).split('.');
  assert.equal(signature, createHmac('sha256', 'secret').update(`${head}.${claims}`).digest('base64url'));
  assert.deepEqual(JSON.parse(Buffer.from(head, 'base64url')), { alg: 'HS256', typ: 'JWT' });
  assert.deepEqual(JSON.parse(Buffer.from(claims, 'base64url')), { iss: 'user:123:45', iat: 1000, exp: 1300 });
});
