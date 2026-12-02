import test from 'node:test';
import assert from 'node:assert/strict';
import {previewSources} from '../src/converter/batch-preview.js';
const recipe={target:'clash',sources:'synthetic',snapshot:'stale-in-recipe'};
function response(ok,status,result){return {ok,status,json:async()=>result};}
test('known expiry starts fresh and never forwards recipe snapshot',async()=>{let expired=0,payload;await previewSources(recipe,{snapshot:'expired',expiresAt:10,now:11000,onSnapshotExpired:()=>expired++,send:async(_,r)=>{payload=JSON.parse(r.body);return response(true,200,{snapshot:'new'});}});assert.equal(expired,1);assert.equal(payload.snapshot,undefined);});
test('server expiry retries exactly once without snapshot and clears expired token',async()=>{const calls=[];let expired=0;const result=await previewSources(recipe,{snapshot:'old',expiresAt:100,now:1000,onSnapshotExpired:()=>expired++,send:async(_,r)=>{calls.push(JSON.parse(r.body));return calls.length===1?response(false,422,{code:'snapshot_expired',error:'expired'}):response(true,200,{snapshot:'new'});}});assert.equal(result.snapshot,'new');assert.equal(expired,1);assert.equal(calls[0].snapshot,'old');assert.equal(calls[1].snapshot,undefined);});
test('retry failure is bounded and does not mask business errors',async()=>{let calls=0;await assert.rejects(previewSources(recipe,{snapshot:'old',send:async()=>{calls++;return response(false,422,{code:'snapshot_expired',error:'预览已过期，请重新预览。'});}}));assert.equal(calls,2);calls=0;await assert.rejects(previewSources(recipe,{snapshot:'old',send:async()=>{calls++;return response(false,422,{error:'invalid node'});}}),/invalid node/);assert.equal(calls,1);});
test('obsolete response cannot fetch sources again',async()=>{let calls=0;const result=await previewSources(recipe,{snapshot:'old',isCurrent:()=>false,send:async()=>{calls++;return response(false,422,{code:'snapshot_expired'});}});assert.equal(result,null);assert.equal(calls,1);});
test('preview forwards the same cancellation signal to expiry retry', async () => {
  const controller = new AbortController();
  const signals = [];
  await previewSources(recipe, {snapshot: 'old', signal: controller.signal, send: async (_, options) => {
    signals.push(options.signal);
    return signals.length === 1 ? response(false, 422, {code: 'snapshot_expired'}) : response(true, 200, {snapshot: 'new'});
  }});
  assert.deepEqual(signals, [controller.signal, controller.signal]);
});
