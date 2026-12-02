import test from 'node:test';
import assert from 'node:assert/strict';
import {templateChoices,sortRuleChoices,withTemplatePin} from '../src/converter/rules.js';
import {previewSources} from '../src/converter/batch-preview.js';
import {diagnoseManaged,createManagedLink} from '../src/converter/managed.js';
const locked={id:'fixture',kind:'template',title:'Fixture',builtin:true,site_profile:true,locked:true,sort_order:10};
test('metadata and integer ordering retain site profiles before older presets',()=>{
 const rows=templateChoices([{id:'direct',label:'Direct'}],[{...locked,sort_order:23},{...locked,id:'mobile',sort_order:10},{id:'default',kind:'template',title:'Default',sort_order:0}],'clash');
 assert.deepEqual(rows.map(r=>r.id),['default','mobile','fixture','direct']);
 assert.equal(rows[1].locked,true);assert.equal(rows[1].site_profile,true);
 assert.deepEqual(sortRuleChoices([{id:'other'},{id:'default'}]).map(r=>r.id),['default','other']);
});
test('PIN is ephemeral, HTTPS-only, required only for locked selection',()=>{
 const recipe={template:'fixture',sources:'ss://fixture',target:'clash'};
 for(const pin of ['', '123', 'abcdef','１２３４５６']) assert.throws(()=>withTemplatePin(recipe,[locked],pin,'https:'),/六位/);
 assert.throws(()=>withTemplatePin(recipe,[locked],'123456','http:'),/HTTPS/);
 assert.equal(withTemplatePin(recipe,[locked],'123456','https:').template_pin,'123456');
 assert.equal(withTemplatePin({...recipe,template:'default',template_pin:'123456'},[locked],'123456','http:').template_pin,undefined);
 assert.equal(recipe.template_pin,undefined);
});
test('generate, diagnostics and real previews send PIN only in POST JSON',async()=>{
 const recipe=withTemplatePin({template:'fixture',sources:'ss://fixture',target:'clash'},[locked],'123456','https:');
 const calls=[];
 const send=async(url,options)=>{calls.push({url,options});return {ok:true,json:async()=>({status:'ok',path:'/s/fixture',count:1,rows:[]})};};
 await createManagedLink(recipe,{send,origin:'https://example.test'});
 await diagnoseManaged(recipe,{send});await previewSources(recipe,{send});
 assert.equal(calls.length,3);
 for(const {url,options} of calls){assert.equal(url,'/api/links');assert.equal(options.method,'POST');assert.equal(JSON.parse(options.body).template_pin,'123456');}
});
