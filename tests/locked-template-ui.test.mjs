import test from 'node:test';
import assert from 'node:assert/strict';
import {templateChoices,templateDisplayChoices,sortRuleChoices,withTemplatePin} from '../src/converter/rules.js';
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

test('Clash and Stash display all nine site profiles plus mainland in order while sending only compatible templates',()=>{
 const profiles=Array.from({length:9},(_,i)=>({id:`site-${i}`,kind:'template',builtin:true,site_profile:true,locked:i>0,title:`Fixture ${i}`,sort_order:i===0?0:i<5?i+9:i+15,targets:i===0?['clash','stash']:i%2?['clash']:['stash']}));
 const rows=[...profiles,{id:'site-basic-fixture',kind:'template',builtin:true,site_profile:true,title:'Mainland',sort_order:100,targets:['clash','stash']}];
 for(const target of ['clash','stash']) {
   const display=templateDisplayChoices([],rows,target);
   assert.equal(display.length,10);
   assert.deepEqual(display.map(row=>row.id),rows.map(row=>row.id));
   assert(templateChoices([],rows,target).every(row=>row.targets.includes(target)));
 }
 assert.equal(templateDisplayChoices([],rows,'surge').length,0);
});

test('rename previews preserve smart-v2 sequential fields in the actual JSON request',async()=>{
 const {createRenamePreview}=await import('../src/converter/rename-preview.js');
 const rule={mode:'smart',version:'smart-v2',numbering:'sequential',keep_multiplier:true,keep_words:['AI']};
 let payload;
 const preview=createRenamePreview(async(url,options)=>{payload=JSON.parse(options.body);return {ok:true,json:async()=>({rows:[{before:'JP-07',after:'日本 01',matched:true}]})};});
 await preview.run(rule,['JP-07']);assert.deepEqual(payload.rule,rule);
});

test('public route unlock is opt-in, HTTPS-only and restricted to explicitly eligible site profiles',()=>{
 const row={id:'site-public',site_profile:true,locked:false,route_unlock:true};
 const recipe={template:row.id,template_pin:'stale'};
 assert.equal(withTemplatePin(recipe,[row],'123456','https:').template_pin,undefined);
 assert.throws(()=>withTemplatePin(recipe,[row],'','https:',true),/六位/);
 assert.throws(()=>withTemplatePin(recipe,[row],'123456','http:',true),/HTTPS/);
 assert.equal(withTemplatePin(recipe,[row],'123456','https:',true).template_pin,'123456');
 for(const altered of [{...row,site_profile:false},{...row,route_unlock:false}])assert.equal(withTemplatePin(recipe,[altered],'123456','https:',true).template_pin,undefined);
 const options=templateChoices([], [{...row,kind:'template',builtin:true,title:'Public',targets:['clash']}],'clash');
 assert.equal(options[0].route_unlock,true);
});
