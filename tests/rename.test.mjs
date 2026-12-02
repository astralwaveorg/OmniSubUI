import test from 'node:test';import assert from 'node:assert/strict';
import {normalizeRenameRule,createRenamePreview,localNodeNames} from '../src/converter/rename-preview.js';
import {buildHostedRequest} from '../src/converter/managed.js';
test('rules opt in, reset removes rule, mode normalization strips stale fields',()=>{
 assert.equal(normalizeRenameRule(null),null);assert.deepEqual(normalizeRenameRule({mode:'region',find:'stale'}),{mode:'region'});
 const caps={targets:['clash'],options:['rename_rule','rename'],templates:[]};
 assert.equal(buildHostedRequest('ss://fixture','clash',{rename:'a@b'},caps).options,undefined);
 assert.deepEqual(buildHostedRequest('ss://fixture','clash',{},caps,'default',{mode:'region'}).options.rename_rule,{mode:'region'});
 assert.throws(()=>normalizeRenameRule({mode:'regex',find:'',replace:''}));
});
test('preview sends only names/rule and ignores stale response',async()=>{
 const pending=[];const client=createRenamePreview((url,req)=>new Promise(resolve=>pending.push({url,req,resolve})));
 const first=client.run({mode:'region'},['[DE-01]']);
 client.invalidate();pending[0].resolve(Response.json({rows:[{before:'[DE-01]',after:'🇩🇪 德国 01',matched:true}]}));
 assert.equal(await first,null);
 const current=client.run({mode:'literal',find:'DE',replace:'德国'},['DE']);
 assert.deepEqual(Object.keys(JSON.parse(pending[1].req.body)).sort(),['action','names','rule']);
 pending[1].resolve(Response.json({rows:[{before:'DE',after:'德国',matched:true}]}));assert.equal((await current)[0].matched,true);
});
test('local names preserve pipes and never fetch remote subscriptions',()=>{
 assert.deepEqual(localNodeNames('https://example.com/feed\nss://abc@host#DE%7C01|trojan://x@host#DE02'),['DE|01','DE02']);
});
