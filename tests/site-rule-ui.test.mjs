import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parse } from '@vue/compiler-sfc';
import { compile } from '@vue/compiler-dom';
import * as Vue from 'vue';
import { renderToString } from '@vue/server-renderer';
import { templateChoices } from '../src/converter/rules.js';
import { buildHostedRequest, normalizeManagedCapabilities } from '../src/converter/managed.js';

const id = 'site-0123456789abcdef01234567';
const site = {id,kind:'template',title:'Fixture profile',builtin:true,site_profile:true,targets:['clash'],display_rules:['DOMAIN,example.net,DIRECT','MATCH,PROXY'],revision:3};
const source = readFileSync(new URL('../src/views/rules/RulesView.vue',import.meta.url),'utf8');
const {descriptor} = parse(source);
const render = new Function('Vue', compile(descriptor.template.content,{mode:'function',prefixIdentifiers:true}).code)(Vue);
async function detail(item) {
  return renderToString(Vue.createSSRApp({render, components:{RenameEditor:{render:()=>null}}, setup:()=>({
    authenticated:true,busy:false,message:'',configured:true,conflict:false,
    kind:'template',kindLabel:'模板',filtered:[item],trash:false,item,editing:false,siteEditable:false,siteRulesHelp:'',
    templateYaml:'custom: fixture',dirty:false,body:{},testResult:'',testInput:'',
    historyTime:()=>'',historyAction:()=>'',describeName:()=>'',
    lock(){},create(){},switchKind(){},switchTrash(){},open(){},copy(){},mutate(){},test(){},
  })}));
}
test('site template details expose rules and purpose, allow default without version, hide edits and testing',async()=>{
  const html=await detail(site);
  assert.match(html,/DOMAIN,example.net,DIRECT/);
  assert.match(html,/用途：/);
  assert.match(html,/<button class="btn btn-quiet">设为默认<\/button>/);
  for (const forbidden of ['复制并编辑','>复制<','移至回收站','试匹配域名或 IP','id="template-yaml"']) assert(!html.includes(forbidden),forbidden);
  assert.match(await detail({...site,is_default:true}),/<button class="btn btn-quiet" disabled>已设为默认<\/button>/);
});
test('site template choices keep bare ID, scoped targets and default selection metadata',()=>{
  const rows=templateChoices([{id:'default',label:'Default'}],[{...site,is_default:true}],'clash');
  assert.equal(rows.find(x=>x.id===id).is_default,true);
  assert(!templateChoices([], [site], 'stash').length);
  const caps=normalizeManagedCapabilities({backend:'OmniSub',targets:['clash'],options:[],templates:rows});
  assert.equal(buildHostedRequest('ss://fixture','clash',{},caps,id).template,id);
  assert.equal(buildHostedRequest('ss://fixture','clash',{},caps,'default').template,'default');
  assert.equal(buildHostedRequest('ss://fixture','clash',{list:'true'},caps,id).template,undefined);
});

test('setting a site default sends current revision and reloads the selected item',async()=>{
  const mutation=descriptor.scriptSetup.content.split('async function mutate(action) {')[1].split('async function test()')[0];
  const item={value:{...site}};
  const calls=[];
  let reloaded=false,filled=false;
  const mutate=new Function('item','csrf','rulesRequest','leave','run','load','fill','selectFirst',
    'return async function mutate(action) {'+mutation)(
    item,{value:'fixture-csrf'},async(path,options)=>{calls.push({path,...options});return {item:{...site,is_default:true,revision:4}};},
    ()=>true,fn=>fn(),async()=>{reloaded=true;},()=>{filled=true;},()=>assert.fail('default must retain selection'),
  );
  await mutate('default');
  assert.deepEqual(calls,[{path:`/api/admin/rules/${id}`,body:{action:'default',revision:3},csrf:'fixture-csrf'}]);
  assert.equal(item.value.is_default,true);
  assert(reloaded && filled);
});

test('new editable YAML does not depend on hidden legacy templates and saves the edited source',async()=>{
 const script=descriptor.scriptSetup.content;
 const state=Object.fromEntries(['trash','item','title','body','templateYaml','editing','baseline','testResult','message','csrf'].map(key=>[key,{value:key==='csrf'?'fixture-csrf':''}]));
 const kind={value:'template'};
 const args={...state,kind,leave:()=>true,run:fn=>fn(),snapshot:()=>JSON.stringify([state.title.value,state.body.value,state.templateYaml.value])};
 const create=new Function(...Object.keys(args),'return async function create() {'+script.split('async function create() {')[1].split('function reset()')[0])(...Object.values(args));
 await create();assert.equal(state.editing.value,true);assert.match(state.templateYaml.value,/rule: FINAL/);
 state.title.value='Synthetic template';state.templateYaml.value=state.templateYaml.value.replace('group: Proxy','group: DIRECT');
 const calls=[];let filled=false,loaded=false;
 const saveArgs={...args,rulesRequest:async(path,options)=>{calls.push({path,...options});return {item:{id:'u-fixture',kind:'template',version:1}};},fill:()=>{filled=true;},load:async()=>{loaded=true;}};
 const save=new Function(...Object.keys(saveArgs),'return async function save(action) {'+script.split('async function save(action) {')[1].split('async function mutate(action)')[0])(...Object.values(saveArgs));
 await save('publish');assert.equal(calls[0].path,'/api/admin/rules');assert.match(calls[0].body.template_yaml,/group: DIRECT/);assert.equal(calls[0].csrf,'fixture-csrf');assert(filled&&loaded);
});

test('site edits publish only business YAML with revision and CSRF, and restore keeps the selected template',async()=>{
 const script=descriptor.scriptSetup.content;
 const item={value:{...site,locked:true,template_yaml:'custom:\n  rulesets: []',revision:7}};
 const calls=[];let loaded=0,filled=0;
 const args={item,siteEditable:{value:true},templateYaml:{value:'custom:\n  rulesets:\n    - rule: MATCH\n      group: DIRECT'},csrf:{value:'fixture-csrf'},message:{value:''},kind:{value:'template'},body:{value:{}},title:{value:''},run:fn=>fn(),fill:()=>{filled++;},load:async()=>{loaded++;},rulesRequest:async(path,options)=>{calls.push({path,...options});return {item:{...item.value,revision:item.value.revision+1}};}};
 const save=new Function(...Object.keys(args),'return async function save(action) {'+script.split('async function save(action) {')[1].split('async function mutate(action)')[0])(...Object.values(args));
 await save('publish');assert.deepEqual(calls[0],{path:`/api/admin/rules/${id}`,body:{action:'publish',revision:7,template_yaml:args.templateYaml.value},csrf:'fixture-csrf'});
 const mutationArgs={...args,leave:()=>true,selectFirst:()=>assert.fail('restoring site rules retains current selection'),window:{confirm:()=>true}};
 const mutate=new Function(...Object.keys(mutationArgs),'return async function mutate(action) {'+script.split('async function mutate(action) {')[1].split('async function test()')[0])(...Object.values(mutationArgs));
 await mutate('restore');assert.deepEqual(calls[1].body,{action:'restore',revision:8});assert.equal(item.value.id,id);assert.equal(loaded,2);assert.equal(filled,2);assert.match(args.message.value,/已恢复默认/);
});

test('site detail uses explicit business YAML capability, never full configuration or a PIN editor',async()=>{
 const yamlSource=readFileSync(new URL('../src/components/TemplateYamlEditor.vue',import.meta.url),'utf8');const parsed=parse(yamlSource).descriptor;
 const component={...(await import('data:text/javascript;base64,'+Buffer.from(parsed.script.content).toString('base64'))).default,render:new Function('Vue',compile(parsed.template.content,{mode:'function',prefixIdentifiers:true}).code)(Vue)};
 const fixture={...site,locked:true,editable:true,template_yaml:'custom:\n  rulesets:\n    - rule: MATCH\n      group: DIRECT',editable_groups:['DIRECT'],config:{proxies:[{password:'PRIVATE-SENTINEL'}]},pin:'PIN-SENTINEL'};
 const html=await renderToString(Vue.createSSRApp({render,components:{TemplateYamlEditor:component,RenameEditor:{render:()=>null}},setup:()=>({authenticated:true,busy:false,message:'',configured:true,conflict:false,kind:'template',kindLabel:'模板',filtered:[fixture],trash:false,item:fixture,editing:true,siteEditable:true,siteRulesHelp:'可选策略：DIRECT。',templateYaml:fixture.template_yaml,dirty:true,body:{},testResult:'',testInput:'',historyTime:()=>'',historyAction:()=>'',describeName:()=>'',lock(){},create(){},switchKind(){},switchTrash(){},open(){},copy(){},mutate(){},test(){},save(){},reset(){}})}));
 assert.match(html,/id="template-yaml"/);assert.match(html,/保存规则/);assert.match(html,/恢复默认规则/);assert.match(html,/custom:/);
 for(const secret of ['PRIVATE-SENTINEL','PIN-SENTINEL','admin-pin','保存草稿','rule-title'])assert(!html.includes(secret),secret);
});

test('actual detail fill enables site editing only for explicit editable business YAML',()=>{
 const script=descriptor.scriptSetup.content;
 const item=Vue.ref({...site,locked:true,editable:true,template_yaml:'custom:\n  rulesets: []'});
 const expression=script.split('const siteEditable = computed(')[1].split(';')[0];
 const siteEditable=new Function('computed','item','return computed('+expression)(Vue.computed,item);
 const state=Object.fromEntries(['title','body','templateYaml','editing','baseline','testResult'].map(key=>[key,Vue.ref(null)]));
 const args={...state,item,siteEditable,snapshot:()=>JSON.stringify([state.title.value,state.body.value,state.templateYaml.value])};
 const fill=new Function(...Object.keys(args),'return function fill() {'+script.split('function fill() {')[1].split('async function unlock()')[0])(...Object.values(args));
 fill();assert.equal(state.editing.value,true);assert.equal(state.templateYaml.value,item.value.template_yaml);
 item.value={...site,editable:true};fill();assert.equal(state.editing.value,false);
 item.value={...site,editable:false,template_yaml:'custom: {}'};fill();assert.equal(state.editing.value,false);
});
