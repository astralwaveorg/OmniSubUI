import test from 'node:test';
import assert from 'node:assert/strict';
import { buildHostedRequest, createManagedLink } from '../src/converter/managed.js';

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
  const recipe = buildHostedRequest('https://example.org/?private=synthetic', 'clash', {}, { targets: ['clash'], options: [] });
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
