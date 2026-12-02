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
