import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parse} from '@vue/compiler-sfc';
import {compile} from '@vue/compiler-dom';
import * as Vue from 'vue';
import {renderToString} from '@vue/server-renderer';
const {descriptor}=parse(readFileSync(new URL('../src/components/TemplateYamlEditor.vue',import.meta.url),'utf8'));
const options=(await import('data:text/javascript;base64,'+Buffer.from(descriptor.script.content).toString('base64'))).default;
const component={...options,render:new Function('Vue',compile(descriptor.template.content,{mode:'function',prefixIdentifiers:true}).code)(Vue)};
test('reusable YAML editor renders accessible safe text, readonly and busy states',async()=>{
 const html=await renderToString(Vue.createSSRApp(component,{modelValue:'custom:\n  rulesets: []\n',label:'业务规则 YAML',help:'可选策略：DIRECT。',note:'已有订阅保持原内容。',readonly:true,disabled:true}));
 assert.match(html,/for="template-yaml"/);assert.match(html,/aria-describedby="template-yaml-help template-yaml-note"/);assert.match(html,/readonly/);assert.match(html,/disabled/);assert.match(html,/custom:/);assert.match(html,/已有订阅保持原内容/);
});
test('real Vue editor emits only the changed YAML through v-model',()=>{
 const elements=[];const renderer=Vue.createRenderer({createElement:type=>{const node={type,props:{}};elements.push(node);return node;},createText:text=>({text}),createComment:()=>({}),insert(){},remove(){},parentNode(){},nextSibling(){},setElementText(){},setText(){},setComment(){},patchProp:(el,key,old,value)=>{el.props[key]=value;}});
 let saved;const app=renderer.createApp(component,{modelValue:'custom: {}','onUpdate:modelValue':value=>{saved=value;}});app.mount({});
 elements.find(node=>node.type==='textarea').props.onInput({target:{value:'custom:\n  rulesets: []'}});assert.equal(saved,'custom:\n  rulesets: []');app.unmount();
});
