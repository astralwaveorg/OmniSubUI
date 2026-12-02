import test from 'node:test';
import assert from 'node:assert/strict';
import {diagnosticDetails,diagnosticSummary,hostedContentUrl} from '../src/converter/diagnostics.js';
test('diagnostics distinguish zero, absent counts and safe protocol breakdown',()=>{
 assert.match(diagnosticSummary({status:'ok',count:0}),/可用 0/);
 assert.match(diagnosticSummary({status:'ok'}),/未提供/);
 assert.equal(diagnosticDetails({count:3,by_protocol:{vless:2,trojan:1}}).at(-1).title,'输出协议');
 for(const by_protocol of [{vless:2},{vless:-1},{'https://secret':3}]) assert.equal(diagnosticDetails({count:3,by_protocol}).length,1);
 const result=JSON.stringify(diagnosticDetails({status:'ok',count:1,target:'clash',capabilities:{secret:'sensitive'},sources:'sensitive',nodes:{names:['sensitive']}}));
 assert.ok(!result.includes('sensitive'));
 assert.match(diagnosticSummary({ok:false,nodes:{generated:0}},false),/未通过/);
 assert.match(diagnosticSummary({ok:true,nodes:{}},false),/未提供/);
 assert.ok(JSON.stringify(diagnosticDetails({nodes:{generated:0},resources:{remote_subscription_count:2}},false)).includes('2 个'));
});
test('content entry accepts only opaque same-origin update links',()=>{
 const origin='https://example.test';
 assert.equal(hostedContentUrl(origin+'/s/opaque_123',origin),origin+'/s/opaque_123');
 for(const value of ['https://else.test/s/abc','javascript:alert(1)','/s/abc?token=x','/s/abc#x','/sub','https://user:pass@example.test/s/abc']) assert.equal(hostedContentUrl(value,origin),'');
});
import {createManagedLink} from '../src/converter/managed.js';
test('generation retries an expired snapshot once, without carrying its token',async()=>{
 const calls=[];
 const send=async(url,options)=>{calls.push(JSON.parse(options.body));return calls.length===1?Response.json({code:'snapshot_expired'},{status:422}):Response.json({path:'/s/abc',count:1});};
 await createManagedLink({target:'clash',snapshot:'old'},{send,origin:'https://example.test'});
 assert.equal(calls.length,2);assert.equal(calls[0].snapshot,'old');assert.ok(!('snapshot' in calls[1]));
 let count=0;
 await assert.rejects(createManagedLink({snapshot:'old'},{origin:'https://example.test',send:async()=>{count++;return Response.json({code:'snapshot_expired'},{status:422});}}),/过期/);
 assert.equal(count,2);
});
import {outputDescription} from '../src/converter/diagnostics.js';
test('actual server output description separates config, node list and subscription',()=>{
 assert.equal(outputDescription({output_mode:'node_list',template_title:'ignored'}),'仅节点（不含分流规则）');
 assert.equal(outputDescription({output_mode:'config',template_title:'移动完整模板'}),'完整配置（含分流规则） · 移动完整模板');
 assert.equal(outputDescription({output_mode:'subscription'}),'节点订阅');
 assert.equal(outputDescription({}), '');
 assert.ok(!outputDescription({output_mode:'config',template_title:'https://secret'}).includes('secret'));
});
