import test from 'node:test';
import assert from 'node:assert/strict';
import {rulesRequest} from '../src/converter/rules.js';
import {normalizeRenameRule} from '../src/converter/rename-preview.js';
test('admin writes include CSRF and same-origin credentials without storing PIN',async()=>{let request;await rulesRequest('/api/admin/rules',{csrf:'temporary-csrf',body:{action:'draft'},send:async(path,options)=>{request=options;return {ok:true,json:async()=>({item:{}})};}});assert.equal(request.headers['X-CSRF-Token'],'temporary-csrf');assert.equal(request.credentials,'same-origin');assert.equal(request.redirect,'error');assert.deepEqual(JSON.parse(request.body),{action:'draft'});});
test('expired session errors preserve HTTP status for unlock recovery',async()=>{await assert.rejects(rulesRequest('/api/admin/rules',{send:async()=>({ok:false,status:401,json:async()=>({error:'expired'})})}),e=>e.status===401&&e.message==='expired');});
test('smart mode preserves ordered literal words and algorithm version',()=>{assert.deepEqual(normalizeRenameRule({mode:'smart',keep_multiplier:true,keep_words:['OpenAI','AI']}),{mode:'smart',version:'smart-v1',keep_multiplier:true,keep_words:['OpenAI','AI']});});
