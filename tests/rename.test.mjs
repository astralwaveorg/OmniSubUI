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

import {parseSourceItems,serializePlainSourceItems} from '../src/converter/source-modifiers.js';
test('complete user names survive paste and hosted request serialization',()=>{
 const one='vless://11111111-1111-4111-8111-111111111111@node.example:443#🇩🇪 [DE-01]Vless|Example|x1';
 const two=one.replace('DE-01','DE-03');
 const items=parseSourceItems(one+'|'+two);assert.equal(items.length,2);
 const sources=serializePlainSourceItems(items);assert.equal(sources,one+'\n'+two);
 const payload=buildHostedRequest(sources,'clash',{}, {targets:['clash'],options:['rename_rule']},'default',{mode:'region'});
 assert.equal(payload.sources,sources);
 const yaml='proxies:\n  - name: 🇩🇪 [DE-01]Vless|Example|x1\n    type: vless';
 assert.equal(serializePlainSourceItems(parseSourceItems(yaml)),yaml);
});
