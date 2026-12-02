import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createRenderer,nextTick} from 'vue';
import {createManagedLink,diagnoseManaged} from '../src/converter/managed.js';
const root=resolve(import.meta.dirname,'..');
async function mountForm(){
 let script=readFileSync(resolve(root,'src/views/home/SubTable.vue'),'utf8').split('<script>')[1].split('</script>')[0];
 script=script.replace(/import FieldHelp from [^;]+;/,'const FieldHelp = {};');
  script=script.replace(/import RenameEditor from [^;]+;/,'const RenameEditor = {};').replace(/import showNotification from [^;]+;/,'const showNotification = () => {};');
 script=script.replace(/from ['"]([^'"]+)['"]/g,(_,specifier)=>`from '${pathToFileURL(specifier.startsWith('@/')?resolve(root,'src',specifier.slice(2)):resolve(root,'src/views/home',specifier)).href}'`);
 const component=(await import('data:text/javascript;base64,'+Buffer.from(script).toString('base64'))).default;
 const renderer=createRenderer({createComment:()=>({}),insert(){},remove(){},parentNode(){},nextSibling(){},createElement:()=>({}),setElementText(){},patchProp(){}});
 const app=renderer.createApp({...component,created:undefined,mounted:undefined,activated:undefined,beforeUnmount:undefined,render:()=>null});
 return {vm:app.mount({}),app};
}
test('real Vue watchers preserve explicit cross-client choice, reconcile manual client changes and clear PIN',async()=>{
 const {vm,app}=await mountForm();
 vm.initBackendOptions();
 try {
 vm.hostedCapabilities={targets:['clash','stash'],templates:[],options:[]};
 vm.publicRules=[{id:'site-common',kind:'template',builtin:true,site_profile:true,title:'Common',targets:['clash','stash'],sort_order:0},
 {id:'site-stash',kind:'template',builtin:true,site_profile:true,locked:true,title:'Stash',targets:['stash'],sort_order:10}];
 vm.target='clash';await nextTick();
 assert.equal(vm.hostedTemplate,'site-common');
 vm.selectRemoteConfig({target:{value:'site-stash'}});await nextTick();
 assert.equal(vm.target,'stash');assert.equal(vm.hostedTemplate,'site-stash');
 vm.templatePin='123456';await nextTick();
 vm.target='clash';await nextTick();
 assert.equal(vm.target,'clash');assert.equal(vm.hostedTemplate,'site-common');assert.equal(vm.templatePin,'');
 vm.selectRemoteConfig({target:{value:'site-stash'}});await nextTick();
 vm.templatePin='123456';await nextTick();
 vm.selectRemoteConfig({target:{value:'site-common'}});await nextTick();assert.equal(vm.templatePin,'');
 }finally{app.unmount();}
});
test('generation and diagnosis explain denied PIN and rate limits without reflecting response secrets',async()=>{
 for(const method of [createManagedLink,diagnoseManaged]) for(const status of [403,429]) {
 const send=async()=>new Response(JSON.stringify({error:'123456'}),{status});
 await assert.rejects(method({template:'site-fixture',template_pin:'123456'},{send,origin:'https://example.test'}),error=> !error.message.includes('123456') && (status===403?error.message.includes('密码'):error.message.includes('过多')));
 }
});

test('default rename is selected in real Vue state, retains smart-v2 fields, and explicit no-rename survives template and PIN changes',async()=>{
 const {vm,app}=await mountForm();vm.initBackendOptions();
 const rule={mode:'smart',version:'smart-v2',numbering:'sequential',keep_multiplier:true,keep_words:['Netflix','AI']};
 try{
 vm.hostedCapabilities={targets:['clash','stash'],templates:[],options:['rename_rule']};
 vm.publicRules=[{id:'site-common',kind:'template',builtin:true,site_profile:true,title:'Common',targets:['clash','stash'],sort_order:0},
 {id:'smart-general',kind:'rename',title:'General',version:1,is_default:true,body:rule},
 {id:'smart-labels',kind:'rename',title:'Labels',version:1,body:{...rule,numbering:undefined}}];
 vm.target='clash';vm.sourceItems=[{url:'ss://fixture'}];await nextTick();vm.reconcileRuleChoices();await nextTick();
 assert.equal(vm.hostedRenamePreset,'smart-general@1');
 assert.deepEqual(vm.hostedRecipe().options.rename_rule,rule);
 assert.equal(vm.hostedRecipe().rename_preset,'smart-general@1');
 vm.hostedRenamePreset='none';vm.selectRenamePreset();await nextTick();
 vm.templatePin='123456';vm.target='stash';await nextTick();vm.reconcileRuleChoices();await nextTick();
 assert.equal(vm.hostedRenamePreset,'none');assert.equal(vm.hostedRenameRule,null);
 assert.equal(vm.hostedRecipe().options?.rename_rule,undefined);assert.equal(vm.hostedRecipe().rename_preset,undefined);
 }finally{app.unmount();}
});

test('public labels omit preset version suffixes and action DOM places diagnosis before generation',()=>{
 const source=readFileSync(resolve(root,'src/views/home/SubTable.vue'),'utf8');
 const actions=source.split('<div class="submit-actions">')[1].split('</div>')[0];
 assert(actions.indexOf('检查订阅')<actions.indexOf('生成订阅'));
 assert(!source.includes('v{{ preset.version }}'));
 const rules=readFileSync(resolve(root,'src/views/rules/RulesView.vue'),'utf8');
 assert(!rules.includes('`v${'));assert(!rules.includes('已发布 v{{'));
});

test('help uses accessible native dialog and copies only its generic example',async()=>{
 const source=readFileSync(resolve(root,'src/components/FieldHelp.vue'),'utf8');
 const script=source.split('<script>')[1].split('</script>')[0];
 const component=(await import('data:text/javascript;base64,'+Buffer.from(script).toString('base64'))).default;
 const original=Object.getOwnPropertyDescriptor(globalThis,'navigator');let copied;
 Object.defineProperty(globalThis,'navigator',{configurable:true,value:{clipboard:{writeText:async text=>{copied=text;}}}});
 try{
 const state={example:'$1 $2',message:''};await component.methods.copy.call(state);assert.equal(copied,'$1 $2');assert.match(state.message,/已复制/);
 assert.match(source,/<dialog[^>]*:aria-label="title"/);assert.match(source,/<button type="button"[^>]*:aria-label=/);assert(source.includes('$refs.dialog.close()'));
 }finally{if(original)Object.defineProperty(globalThis,'navigator',original);else delete globalThis.navigator;}
});

test('401 template PIN can be corrected and retried with generation and diagnosis',async()=>{
 for(const method of [createManagedLink,diagnoseManaged]) {
 const recipe={template:'site-fixture',target:'clash',sources:'ss://fixture',template_pin:'111111'};
 const calls=[];const send=async(url,options)=>{const data=JSON.parse(options.body);calls.push(data);return data.template_pin==='123456'?Response.json(data.action==='diagnose'?{status:'ok',count:1}:{path:'/s/fixture',count:1}):new Response(JSON.stringify({error:'PIN 不正确。'}),{status:401});};
 await assert.rejects(method(recipe,{send,origin:'https://example.test'}),/模板密码不正确/);
 const result=await method({...recipe,template_pin:'123456'},{send,origin:'https://example.test'});
 assert(result);assert.deepEqual(calls.map(row=>row.template_pin),['111111','123456']);
 }
});

test('real Vue optional dedicated routes stay anonymous by default and clear PIN on cancel, template and client changes',async()=>{
 const {vm,app}=await mountForm();vm.initBackendOptions();
 const original=Object.getOwnPropertyDescriptor(globalThis,'location');
 Object.defineProperty(globalThis,'location',{configurable:true,value:{protocol:'https:'}});
 try{
 vm.hostedCapabilities={targets:['clash','stash'],templates:[],options:[]};
 vm.publicRules=[
  {id:'site-public',kind:'template',builtin:true,site_profile:true,locked:false,route_unlock:true,title:'Public',targets:['clash','stash'],sort_order:0},
  {id:'site-base',kind:'template',builtin:true,site_profile:true,locked:false,route_unlock:true,title:'Base',targets:['clash','stash'],sort_order:100},
  {id:'site-locked',kind:'template',builtin:true,site_profile:true,locked:true,title:'Locked',targets:['clash','stash'],sort_order:10}];
 vm.target='clash';vm.sourceItems=[{url:'ss://fixture'}];await nextTick();
 assert.equal(vm.hostedTemplate,'site-public');assert.equal(vm.routeUnlockSelected,false);assert.equal(vm.selectedTemplateRouteUnlock,true);assert.equal(vm.selectedTemplateNeedsPin,false);
 assert.equal(vm.hostedRecipe().template_pin,undefined);
 vm.routeUnlockSelected=true;await nextTick();assert.equal(vm.selectedTemplateNeedsPin,true);assert.throws(()=>vm.hostedRecipe(),/六位/);
 vm.templatePin='123456';await nextTick();assert.equal(vm.hostedRecipe().template_pin,'123456');
 vm.routeUnlockSelected=false;await nextTick();assert.equal(vm.templatePin,'');assert.equal(vm.hostedRecipe().template_pin,undefined);
 vm.routeUnlockSelected=true;await nextTick();vm.templatePin='123456';await nextTick();
 vm.selectRemoteConfig({target:{value:'site-base'}});await nextTick();assert.equal(vm.routeUnlockSelected,false);assert.equal(vm.templatePin,'');assert.equal(vm.hostedRecipe().template_pin,undefined);
 vm.routeUnlockSelected=true;await nextTick();vm.templatePin='123456';await nextTick();vm.target='stash';await nextTick();assert.equal(vm.routeUnlockSelected,false);assert.equal(vm.templatePin,'');
 vm.selectRemoteConfig({target:{value:'site-locked'}});await nextTick();assert.equal(vm.selectedTemplateRouteUnlock,false);assert.equal(vm.selectedTemplateNeedsPin,true);assert.throws(()=>vm.hostedRecipe(),/六位/);
 vm.templatePin='123456';await nextTick();assert.equal(vm.hostedRecipe().template_pin,'123456');
 }finally{app.unmount();if(original)Object.defineProperty(globalThis,'location',original);else delete globalThis.location;}
});

test('current site ref is sent for both public route unlock and locked PIN templates',async()=>{
 const {vm,app}=await mountForm();vm.initBackendOptions();const original=Object.getOwnPropertyDescriptor(globalThis,'location');Object.defineProperty(globalThis,'location',{configurable:true,value:{protocol:'https:'}});
 try{
 vm.hostedCapabilities={targets:['clash'],templates:[],options:[]};vm.publicRules=[{id:'site-common',ref:'site-common@3',kind:'template',builtin:true,site_profile:true,route_unlock:true,title:'Common',targets:['clash'],sort_order:0},{id:'site-private',ref:'site-private@2',kind:'template',builtin:true,site_profile:true,locked:true,title:'Private',targets:['clash'],sort_order:10}];
 vm.target='clash';vm.sourceItems=[{url:'ss://fixture'}];await nextTick();assert.equal(vm.hostedTemplate,'site-common@3');assert.equal(vm.hostedRecipe().template,'site-common@3');assert.equal(vm.hostedRecipe().template_pin,undefined);
 vm.routeUnlockSelected=true;await nextTick();vm.templatePin='123456';await nextTick();assert.equal(vm.hostedRecipe().template_pin,'123456');
 vm.selectRemoteConfig({target:{value:'site-private@2'}});await nextTick();assert.equal(vm.templatePin,'');assert.equal(vm.selectedTemplateLocked,true);vm.templatePin='654321';await nextTick();assert.equal(vm.hostedRecipe().template,'site-private@2');assert.equal(vm.hostedRecipe().template_pin,'654321');
 }finally{app.unmount();if(original)Object.defineProperty(globalThis,'location',original);else delete globalThis.location;}
});
