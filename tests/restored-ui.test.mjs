import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { buildHostedRequest, normalizeManagedCapabilities } from '../src/converter/managed.js';
import { normalizeRuntimeConfig } from '../shared/runtime-config.js';

const root = resolve(import.meta.dirname,'..');
const caps = { backend: 'OmniSub', version: '1.12.1', targets: ['clash','stash','surge6'], options: ['sort','append_type'] };

async function form() {
  let script=readFileSync(resolve(root,'src/views/home/SubTable.vue'),'utf8').split('<script>')[1].split('</script>')[0];
  script=script.replace(/import FieldHelp from [^;]+;/,'const FieldHelp = {};');
  script=script.replace(/import RenameEditor from [^;]+;/,'const RenameEditor = {};');
  script=script.replace(/import showNotification from [^;]+;/,'const showNotification = () => {};');
  script=script.replace(/from ['"]([^'"]+)['"]/g,(_,specifier)=>`from '${pathToFileURL(specifier.startsWith('@/')?resolve(root,'src',specifier.slice(2)):resolve(root,'src/views/home',specifier)).href}'`);
  const component=(await import('data:text/javascript;base64,'+Buffer.from(script).toString('base64'))).default;
  const instance={...component.data(),$nextTick:fn=>fn()};
  for(const [key,fn] of Object.entries(component.methods)) instance[key]=fn.bind(instance);
  for(const [key,fn] of Object.entries(component.computed)) Object.defineProperty(instance,key,typeof fn==='function'?{get:fn.bind(instance)}:{get:fn.get.bind(instance),set:fn.set?.bind(instance)});
  instance.toCopy=async()=>{};
  return instance;
}

test('hosted recipe keeps explicit Surge version, strict supported booleans and top-level list',()=>{
  const capabilities=normalizeManagedCapabilities(caps);
  const recipe=buildHostedRequest('ss://fixture','surge&ver=6',{sort:'false',append_type:'true',list:'true',scv:'true'},capabilities);
  assert.deepEqual(recipe,{target:'surge',ver:6,sources:'ss://fixture',list:false,options:{sort:false,append_type:true}});
  assert.equal(buildHostedRequest('ss://fixture','stash',{list:'true'},capabilities).list,true);
  assert.throws(()=>buildHostedRequest('ss://fixture','quanx',{},capabilities),/本站/);
  assert.throws(()=>normalizeManagedCapabilities({backend:'unknown',targets:[],options:[]}),/能力/);
  assert.equal(normalizeRuntimeConfig({}).config.remoteConfigOptions.filter(x=>x.text.startsWith('Aethersailor')).length,4);
});

test('original form handles same-origin capability, generation, separate short copy and diagnosis',async()=>{
  const instance=await form();
  const saved={fetch:globalThis.fetch,window:globalThis.window};
  const calls=[];
  globalThis.window={setTimeout,clearTimeout,location:{origin:'https://local.example'}};
  globalThis.fetch=async(url,options)=>{
    calls.push({url,options});
    if(url==='/healthz?capabilities=1') return Response.json(caps);
    assert.equal(url,'/api/links');
    const body=JSON.parse(options.body);
    return Response.json(body.action==='diagnose'?{status:'ok',count:2}:{path:'/s/opaque_fixture',count:2});
  };
  try {
    instance.initBackendOptions();
    assert.equal(instance.isManagedSelected,true);
    await instance.probeHostedBackend();
    assert.equal(instance.backendProbe.state,'online');
    assert.ok(instance.targetOptions.some(x=>x.value==='surge&ver=6'&&!x.disabled));
    assert.ok(instance.targetOptions.some(x=>x.value==='quanx'&&x.disabled));
    assert.equal(instance.isParameterAvailable('scv'),false);
    instance.sourceItems=[{url:'ss://fixture',tag:'',provider:'',interval:'',proxyDirect:''}];
    instance.target='surge&ver=6';
    instance.moreConfig.sort='false';
    instance.moreConfig.append_type='true';
    instance.moreConfig.scv='true';
    await instance.getSubUrl();
    assert.equal(instance.result.subUrl,'https://local.example/s/opaque_fixture');
    const body=JSON.parse(calls.at(-1).options.body);
    assert.deepEqual(body.options,{sort:false,append_type:true});
    assert.equal(body.ver,6);
    assert.equal(body.list,false);
    const count=calls.length;
    await instance.getShortUrl();
    assert.equal(calls.length,count);
    assert.equal(instance.result.shortUrl,instance.result.subUrl);
    await instance.runDiagnostics();
    assert.equal(JSON.parse(calls.at(-1).options.body).action,'diagnose');
    assert.equal(instance.diagnostics.payload.status,'ok');
    instance.sourceItems[0].tag='imported-tag';
    assert.throws(()=>instance.hostedRecipe(),/前缀/);
    instance.clearSourceModifiers(instance.sourceItems[0]);
    assert.doesNotThrow(()=>instance.hostedRecipe());
  } finally {Object.assign(globalThis,saved);}
});

test('editing cancels and rejects stale hosted conversion results',async()=>{
  const instance=await form();
  const saved={fetch:globalThis.fetch,window:globalThis.window};
  let finish;
  globalThis.window={setTimeout,clearTimeout,location:{origin:'https://local.example'}};
  globalThis.fetch=()=>new Promise(resolve=>{finish=resolve;});
  try {
    instance.initBackendOptions();
    instance.hostedCapabilities=normalizeManagedCapabilities(caps);
    instance.sourceItems=[{url:'ss://fixture'}];
    const request=instance.generateHostedLink(false);
    assert.equal(instance.hostedPending,true);
    instance.clearGeneratedResults();
    finish(Response.json({path:'/s/stale_fixture',count:2}));
    await request;
    assert.equal(instance.result.subUrl,'');
    assert.equal(instance.hostedPending,false);
  } finally {Object.assign(globalThis,saved);}
});

test('hosted capabilities expose real target options and literal filters without forwarding private parameters', async () => {
  const capabilities = normalizeManagedCapabilities({...caps,
    options: ['emoji', 'udp', 'scv', 'include', 'exclude', 'filename', 'sort_script', 'config'],
    option_targets: {udp: ['clash', 'stash'], scv: ['surge']},
    templates: [{id:'default',label:'本站默认'}, {id:'direct',label:'直连'}, {id:'https://evil.example',label:'invalid'}],
  });
  assert.equal(capabilities.options.includes('sort_script'), false);
  assert.equal(capabilities.templates.length, 2);
  const formState = await form();
  formState.initBackendOptions();
  formState.hostedCapabilities=capabilities;
  formState.target='clash';
  assert(formState.availableBooleanParameters.some(x=>x.key==='udp'));
  assert(!formState.availableBooleanParameters.some(x=>x.key==='scv'));
  assert(!formState.availableBooleanParameters.some(x=>x.key==='sort_script'));
  assert.equal(formState.isParameterAvailable('include'),true);
  const recipe=buildHostedRequest('ss://fixture','clash', {
    udp:'true', scv:'true', emoji:'false', include:'HK.*', exclude:'test', filename:'nodes.yaml',config:'https://evil.example',sort_script:'true',
  },capabilities,'direct');
  assert.deepEqual(recipe.options,{emoji:false,udp:true,include:'HK.*',exclude:'test',filename:'nodes.yaml'});
  assert.equal(recipe.template,'direct');
  assert.throws(()=>buildHostedRequest('ss://fixture','clash',{},capabilities,'https://evil.example'),/模板/);
  formState.target='surge&ver=6';
  assert(formState.availableBooleanParameters.some(x=>x.key==='scv'));
  assert(!formState.availableBooleanParameters.some(x=>x.key==='udp'));
});

test('node lists and formats without rules omit stale templates and hidden options can be cleared', async()=>{
  const capabilities=normalizeManagedCapabilities({...caps,options:['udp','scv'],option_targets:{udp:['clash'],scv:['surge']},templates:[{id:'default',label:'默认',targets:['clash']},{id:'lan',label:'局域网',targets:['clash']}]});
  assert.equal(buildHostedRequest('ss://fixture','clash',{list:'true'},capabilities,'lan').template,undefined);
  assert.equal(buildHostedRequest('ss://fixture','surge&ver=6',{},capabilities,'lan').template,undefined);
  const state=await form();state.initBackendOptions();state.hostedCapabilities=capabilities;
  state.target='clash';state.moreConfig.list='true';
  assert.equal(state.hostedTemplateOptions.length,2); // Templates remain selectable to restore full config.
  state.moreConfig.udp='true';state.moreConfig.sort_script='true';
  state.clearUnavailableOptions();assert.equal(state.moreConfig.sort_script,'');
  state.target='surge&ver=6';state.clearUnavailableOptions();
  assert.equal(state.moreConfig.udp,'');assert.equal(state.moreConfig.list,'');
});

test('hosted boolean matrix takes precedence over static direct-backend assumptions',async()=>{
  const state=await form();state.initBackendOptions();
  state.hostedCapabilities=normalizeManagedCapabilities({backend:'OmniSub',targets:['v2rayn','v2rayng','surfboard'],options:['scv','tls13','udp'],option_targets:{scv:['v2rayn','v2rayng'],tls13:['surfboard'],udp:['surfboard']}});
  for(const target of state.hostedCapabilities.targets){
    state.target=target;
    for(const key of state.hostedCapabilities.options){
      assert.equal(state.availableBooleanParameters.some(x=>x.key===key),state.hostedCapabilities.option_targets[key].includes(target));
    }
  }
});

test('hosted rename uses one literal substitution only when advertised',()=>{
  const capabilities=normalizeManagedCapabilities({...caps,options:['rename']});
  assert.equal(buildHostedRequest('ss://fixture','clash',{rename:'Hong Kong@香港'},capabilities).options.rename,'Hong Kong@香港');
  for(const rename of ['a@b@c','a.*@b','@b','a@','a'.repeat(41)+'@b']) {
    assert.throws(()=>buildHostedRequest('ss://fixture','clash',{rename},capabilities),/重命名/);
  }
  assert.equal(buildHostedRequest('ss://fixture','clash',{rename:'Hong Kong@香港'},normalizeManagedCapabilities(caps)).options,undefined);
});

test('compact form accepts bulk text and preserves node YAML as one managed source',async()=>{
  const instance=await form();
  instance.initBackendOptions();
  instance.hostedCapabilities=normalizeManagedCapabilities(caps);
  const text='https://subscription.example/first\nhttps://subscription.example/second\n';
  instance.sourceText=text;
  assert.equal(instance.sourceText,text);
  assert.equal(instance.sourceItems.length,2);
  assert.equal(instance.hostedRecipe().sources,'https://subscription.example/first\nhttps://subscription.example/second');
  instance.batchSnapshot='old-snapshot';
  instance.sourceText='proxies:\n  - name: sample\n    type: ss\n    server: node.example\n    port: 443\n    cipher: aes-128-gcm\n    password: fixture';
  assert.equal(instance.sourceItems.length,1);
  assert.match(instance.hostedRecipe().sources,/proxies:/);
  assert.equal(instance.batchSnapshot,null);
  instance.sourceText='';
  assert.equal(instance.sourceItems.length,0);
  assert.throws(()=>instance.hostedRecipe(),/来源|订阅|节点/);
});

test('compact plain editor keeps legacy request options and multiple sources',async()=>{
  const instance=await form();
  instance.runtimeConfig={...instance.runtimeConfig,mode:'direct'};
  instance.backendSelection='manual';instance.api='https://converter.example';
  instance.sourceText='ss://fixture-a\nss://fixture-b';
  instance.moreConfig.rename='old@new';instance.moreConfig.groups='custom_proxy_group=Fixture';
  assert.equal(instance.getConverter(),true);
  const url=new URL(instance.result.subUrl);
  assert.match(url.searchParams.get('url'),/ss:\/\/fixture-a.*ss:\/\/fixture-b/s);
  assert.ok(url.searchParams.get('rename'));
  assert.ok(url.searchParams.get('groups'));
});

test('public rule viewer presents YAML or a readable legacy rule table',async()=>{
  const instance=await form();let opened=0;
  instance.$refs={publicRuleDialog:{showModal(){opened++;}}};
  instance.publicRules=[{id:'example',title:'Sample',kind:'template',body:{rules:[{type:'DOMAIN',value:'example.net',action:'DIRECT'}],fallback:'PROXY'}}];
  instance.hostedTemplate='example@1';instance.viewPublicRule();
  assert.equal(instance.publicRuleText,'');assert.equal(instance.publicRuleBody.rules[0].value,'example.net');
  instance.publicRules[0].template_yaml='custom:\n  rulesets: []';instance.viewPublicRule();
  assert.match(instance.publicRuleText,/custom:/);assert.equal(opened,2);
});

test('site profile viewer displays ordered display rules without exposing template YAML',async()=>{
  const instance=await form();
  instance.$refs={publicRuleDialog:{showModal(){}}};
  instance.hostedTemplate='site-0123456789abcdef01234567';
  instance.publicRules=[{id:instance.hostedTemplate,site_profile:true,title:'Fixture',display_rules:['DOMAIN,example.net,DIRECT','MATCH,PROXY'],template_yaml:'not public YAML'}];
  instance.viewPublicRule();
  assert.equal(instance.publicRuleText,'DOMAIN,example.net,DIRECT\nMATCH,PROXY');
  assert.equal(instance.publicRuleTitle,'Fixture');
});

test('hosted preview uses a 35 second deadline and cancels obsolete requests', async () => {
  const instance = await form();
  const savedWindow = globalThis.window;
  const savedFetch = globalThis.fetch;
  const delays = [];
  const cleared = [];
  let abortPreview;
  globalThis.window = {setTimeout: (callback, delay) => {delays.push(delay); return 73;}, clearTimeout: id => cleared.push(id)};
  globalThis.fetch = async (_, options) => new Promise((resolve, reject) => {
    abortPreview = () => reject(new DOMException('Aborted', 'AbortError'));
    options.signal.addEventListener('abort', abortPreview, {once:true});
  });
  instance.hostedRecipe = () => ({sources:'synthetic', target:'clash'});
  try {
    const pending = instance.previewBatch();
    assert.equal(instance.batchPending, true);
    await instance.previewBatch();
    assert.deepEqual(delays, [35000]);
    instance.clearGeneratedResults();
    await pending;
    assert.equal(instance.batchPending, false);
    assert.equal(instance.batchError, '');
    assert.deepEqual(cleared, [73]);
  } finally {
    globalThis.window = savedWindow;
    globalThis.fetch = savedFetch;
  }
});


test('generation preserves a fresh preview snapshot, changes invalidate it',async()=>{
 const instance=await form();
 const saved={fetch:globalThis.fetch,window:globalThis.window};
 const calls=[];
 globalThis.window={setTimeout,clearTimeout,location:{origin:'https://local.example'}};
 globalThis.fetch=async(url,options)=>{calls.push(JSON.parse(options.body));return Response.json({path:'/s/snapshot_fixture',count:2});};
 try {
  instance.initBackendOptions();instance.hostedCapabilities=normalizeManagedCapabilities(caps);
  instance.sourceItems=[{url:'ss://fixture'}];instance.target='clash';
  instance.batchSnapshot='fresh';instance.batchExpiresAt=Math.floor(Date.now()/1000)+120;
  instance.batchRows=[{index:0}];instance.batchStale=false;
  await instance.generateHostedLink(false);
  assert.equal(calls[0].snapshot,'fresh');assert.equal(instance.batchStale,false);
  instance.clearGeneratedResults();
  await instance.generateHostedLink(false);
  assert.ok(!('snapshot' in calls[1]));
 } finally {Object.assign(globalThis,saved);}
});

test('hosted YAML defaults to complete config despite legacy list, template choice restores config',async()=>{
 const instance=await form();instance.initBackendOptions();
 instance.hostedCapabilities=normalizeManagedCapabilities({...caps,templates:[{id:'default',label:'本站默认规则模板',targets:['clash','stash']}]});
 instance.sourceItems=[{url:'ss://fixture'}];instance.target='clash';instance.moreConfig.list='true';
 assert.equal(instance.hostedOutputMode,'config');assert.equal(instance.hostedRecipe().list,false);
 assert.ok(!instance.availableBooleanParameters.some(row=>row.key==='list'));
 instance.hostedOutputMode='node_list';assert.equal(instance.hostedRecipe().list,true);assert.ok(!instance.hostedRecipe().template);
 instance.selectRemoteConfig({target:{value:'default'}});
 assert.equal(instance.hostedOutputMode,'config');assert.equal(instance.hostedRecipe().list,false);assert.equal(instance.hostedRecipe().template,'default');
 instance.target='stash';assert.equal(instance.hostedRecipe().list,false);
});
