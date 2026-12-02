import test from 'node:test';
import assert from 'node:assert/strict';
import { skipSummary } from '../src/converter/skip-summary.js';
import { createManagedLink, diagnoseManaged } from '../src/converter/managed.js';
import { previewSources } from '../src/converter/batch-preview.js';

test('optional skip metadata preserves old UI and shows final exported count', () => {
  assert.equal(skipSummary({count: 5}), null);
  assert.equal(skipSummary({count: 5, skipped_count: 0}), null);
  assert.equal(skipSummary({count: 5, skipped_count: '2'}), null);
  const payload = {count: 3, skipped_count: 2, skip_reasons: {'无法保留 UDP 设置': 2}};
  assert.deepEqual(skipSummary(payload), {text: '可用 3 个，已跳过 2 个', reasons: [['无法保留 UDP 设置', 2]]});
  assert.equal(skipSummary(payload, true).text, '已生成 3 个，已跳过 2 个');
  assert.deepEqual(skipSummary({...payload, skip_reasons: {'': 1, '无效': -1}}).reasons, []);
});

test('all managed actions retain skip metadata for their adjacent status', async () => {
  const payload = {count: 3, skipped_count: 2, skip_reasons: {'客户端不支持': 2}};
  const send = async (_, options) => {
    const action = JSON.parse(options.body).action;
    return Response.json({...payload, ...(action === 'diagnose' ? {status: 'ok'} : action === 'preview_sources' ? {snapshot: 'sample', rows: []} : {path: '/s/sample'})});
  };
  const recipe = {sources: 'synthetic', target: 'stash'};
  const converted = await createManagedLink(recipe, {send, origin: 'https://example.com'});
  assert.equal(skipSummary(converted, true).text, '已生成 3 个，已跳过 2 个');
  assert.deepEqual(skipSummary(await diagnoseManaged(recipe, {send})).reasons, [['客户端不支持', 2]]);
  assert.equal(skipSummary(await previewSources(recipe, {send})).text, '可用 3 个，已跳过 2 个');
});
