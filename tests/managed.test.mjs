import test from 'node:test';
import assert from 'node:assert/strict';
import { buildManagedRequest, createManagedLink } from '../src/converter/managed.js';

test('managed recipes use explicit Surge versions, keep YAML source lines and suppress unsupported list mode', () => {
  const sources = 'proxies:\n  - name: synthetic';
  assert.deepEqual(buildManagedRequest(sources, 'surge5', true), { target: 'surge', ver: 5, sources, list: false });
  assert.deepEqual(buildManagedRequest(sources, 'surge6', true), { target: 'surge', ver: 6, sources, list: false });
  assert.deepEqual(buildManagedRequest(sources, 'stash', true), { target: 'stash', sources, list: true });
  assert.throws(() => buildManagedRequest('你'.repeat(1401), 'clash', false), /4.2 KB/);
});

test('sources stay in a same-origin POST body and the result is an opaque link', async () => {
  const settings = {
    origin: 'https://example.com',
    send: async (path, options) => {
      assert.equal(path, '/api/links');
      assert.equal(options.method, 'POST');
      assert.equal(options.redirect, 'error');
      assert.equal(JSON.parse(options.body).sources, 'https://example.org/?private=synthetic');
      return Response.json({ path: '/s/fixture_opaque-token=', count: 2 });
    },
  };
  const recipe = buildManagedRequest('https://example.org/?private=synthetic', 'clash', false);
  assert.deepEqual(await createManagedLink(recipe, settings), {
    link: 'https://example.com/s/fixture_opaque-token=', count: 2,
  });
  await assert.rejects(createManagedLink(recipe, {
    ...settings,
    send: async () => Response.json({ path: '//other.example/s/synthetic', count: 2 }),
  }), /有效的更新链接/);
  await assert.rejects(createManagedLink(recipe, {
    ...settings,
    send: async () => Response.json({ error: '所选格式不能完整保留节点。' }, { status: 422 }),
  }), /不能完整保留节点/);
});
