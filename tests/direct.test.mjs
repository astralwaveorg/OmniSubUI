import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import vm from 'node:vm';
import { normalizeRuntimeConfig } from '../shared/runtime-config.js';
import { parseBackendIdentity, BACKEND_TYPES, normalizeBackendType } from '../src/converter/backend.js';
import { getTargetOptions, availableBooleanParameters } from '../src/converter/profiles.js';
import { getSubLink } from '../src/views/home/index.js';
import { parseSourceItems, serializeSourceItems } from '../src/converter/source-modifiers.js';
import { onRequest } from '../functions/conf/config.js.js';

const root = resolve(import.meta.dirname, '..');
const extended = BACKEND_TYPES.SUBCONVERTER_EXTENDED;

test('only explicit direct enables backends; managed defaults never select public services', () => {
  for (const raw of [undefined, {}, {apiBackends:[{url:'https://example.com'}]}, {mode:'typo'}]) {
    const {config} = normalizeRuntimeConfig(raw);
    assert.equal(config.mode, 'managed');
    assert.deepEqual(config.apiBackends, []);
  }
  const {config} = normalizeRuntimeConfig({mode:'direct',apiBackends:[{url:'https://own.example/proxy/',type:'omnisub'}]});
  assert.equal(config.mode, 'direct');
  assert.equal(config.apiBackends[0].url, 'https://own.example/proxy');
  assert.equal(config.apiBackends[0].type, extended);
  assert.ok(config.remoteConfigOptions.length);
  assert.deepEqual(normalizeRuntimeConfig({mode:'direct'}).config.apiBackends, []);
});

test('OmniSub and compatibility identity use version evidence for Surge 5/6', () => {
  for (const product of ['OmniSub','SubConverter-Extended']) {
    const identity = parseBackendIdentity(`${product} v1.12.1-abcdef0 backend\n`);
    assert.equal(identity.version, 'v1.12.1');
    assert.equal(identity.revision, 'abcdef0');
    assert.equal(identity.family, extended);
    const targets = getTargetOptions(extended, identity).map(x=>x.value);
    assert.ok(targets.includes('surge&ver=5'));
    assert.ok(targets.includes('surge&ver=6'));
  }
  for (const identity of [{}, parseBackendIdentity('OmniSub dev-abcdef0 backend'), parseBackendIdentity('OmniSub v1.11.0 backend')]) {
    assert.ok(!getTargetOptions(extended,identity).some(x=>x.value==='surge&ver=6'));
  }
  assert.equal(parseBackendIdentity('<html>Proxy login</html>').family, BACKEND_TYPES.UNKNOWN);
  assert.equal(parseBackendIdentity('subconverter v0.9.0 backend').family, BACKEND_TYPES.LEGACY);
  assert.equal(normalizeBackendType('sce'), extended);
  assert.equal(normalizeBackendType('omnisub'), extended);
});

test('direct links encode sources once and separate Surge version; omit unsupported fields', () => {
  const source='https://airport.example/sub?token=a%26b&x=1';
  const link=new URL(getSubLink({urls:source+'\nss://abc',api:'https://own.example/engine/',target:'surge&ver=6',backendType:extended,moreConfig:{list:'true',groups:'ignored',provider_headers:'not-surge'}}));
  assert.equal(link.pathname,'/engine/sub');
  assert.equal(link.searchParams.get('target'),'surge');
  assert.equal(link.searchParams.get('ver'),'6');
  assert.equal(link.searchParams.get('url'),source+'|ss://abc');
  assert.equal(link.searchParams.get('list'),'true');
  assert.equal(link.searchParams.has('groups'),false);
  assert.equal(link.searchParams.has('provider_headers'),false);
  assert.throws(()=>getSubLink({urls:source,api:'https://own.example',target:'surge&token=oops'}), /目标/);
  const list = availableBooleanParameters(extended,'clash').find(x=>x.key==='list');
  assert.equal(list.label,'仅输出节点列表');
});

test('source prefixes preserve supported modifiers and reject control injection', () => {
  const items=parseSourceItems('tag:HK,provider:airport,interval:60,proxy_direct:true,https://airport.example/sub');
  assert.equal(serializeSourceItems(items,'clash'),'tag:HK,provider:airport,interval:60,proxy_direct:true,https://airport.example/sub');
  assert.equal(serializeSourceItems(items,'stash'),'tag:HK,provider:airport,interval:60,https://airport.example/sub');
  assert.throws(()=>serializeSourceItems([{url:'https://example.com',tag:'evil\tvalue'}],'clash'), /控制字符/);
});

test('Cloudflare config defaults managed and only declared backends request direct', async () => {
  const load=async env=>{
    const response=await onRequest({request:{method:'GET'},env});
    const context={window:{}};
    vm.runInNewContext(await response.text(),context);
    return context.window.config;
  };
  assert.equal((await load({})).mode,'managed');
  const config=await load({API_URL:'https://own.example'});
  assert.equal(config.mode,'direct');
  assert.equal(config.apiBackends[0].url,'https://own.example');
  const invalid=await load({API_URL:'file:///secret'});
  assert.equal(invalid.apiBackends.length,0);
});

test('container environment does not introduce a public backend',()=>{
  const temp=mkdtempSync(join(tmpdir(),'omnisub-direct-'));
  try {
    for (const env of [{SITE_NAME:'Private'},{API_URL:'https://own.example'}]) {
      const dir=join(temp,env.API_URL?'direct':'managed');
      execFileSync('/bin/sh',[join(root,'start.sh')],{env:{PATH:process.env.PATH,...env,SUBWEB_CONFIG_DIR:dir,SUBWEB_NGINX_BIN:'/usr/bin/true'}});
      const context={window:{}};
      vm.runInNewContext(readFileSync(join(dir,'config.js'),'utf8'),context);
      assert.equal(context.window.config.mode,env.API_URL?'direct':'managed');
      assert.equal(context.window.config.apiBackends.length,env.API_URL?1:0);
      assert.ok(!readFileSync(join(dir,'config.js'),'utf8').includes('sub.xeton.dev'));
    }
  } finally {rmSync(temp,{recursive:true,force:true});}
});

test('managed SubTable never probes even if a backend was passed; direct probe detects version', async () => {
  let script=readFileSync(join(root,'src/views/home/SubTable.vue'),'utf8').split('<script>')[1].split('</script>')[0];
  script=script.replace(/import FieldHelp from [^;]+;/,'const FieldHelp = {};');
  script=script.replace(/import RenameEditor from [^;]+;/,'const RenameEditor = {};');
  script=script.replace(/import showNotification from [^;]+;/,'const showNotification = () => {};');
  script=script.replace(/from ['"]([^'"]+)['"]/g,(_,specifier)=>{
    const path=specifier.startsWith('@/')?join(root,'src',specifier.slice(2)):resolve(root,'src/views/home',specifier);
    return `from '${pathToFileURL(path).href}'`;
  });
  const component=(await import('data:text/javascript;base64,'+Buffer.from(script).toString('base64'))).default;
  const instance={...component.data(),$nextTick:fn=>fn()};
  for(const [key,fn] of Object.entries(component.methods)) instance[key]=fn.bind(instance);
  for(const [key,fn] of Object.entries(component.computed)) Object.defineProperty(instance,key,typeof fn==='function'?{get:fn.bind(instance)}:{get:fn.get.bind(instance),set:fn.set?.bind(instance)});
  const originalFetch=globalThis.fetch;
  const originalWindow=globalThis.window;
  let calls=0;
  globalThis.window={setTimeout,clearTimeout};
  globalThis.fetch=async()=>{calls++;return new Response('OmniSub v1.12.1 backend');};
  try {
    instance.initBackendOptions();
    await instance.probeBackend('https://own.example');
    assert.equal(calls,0);
    assert.equal(instance.api,'');
    instance.runtimeConfig={mode:'direct',apiBackends:[{url:'https://own.example',type:'auto'}]};
    instance.initBackendOptions();
    await instance.probeBackend(instance.api);
    assert.equal(calls,1);
    assert.equal(instance.backendType,extended);
    assert.ok(instance.targetOptions.some(x=>x.value==='surge&ver=6'));
  } finally {globalThis.fetch=originalFetch;globalThis.window=originalWindow;}
});
