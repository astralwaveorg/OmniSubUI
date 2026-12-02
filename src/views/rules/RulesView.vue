<template>
<section class="rules-page">
<header class="rules-toolbar"><h1>规则中心</h1><RouterLink to="/">返回转换</RouterLink><button v-if="authenticated" @click="lock">锁定</button></header>
<p v-if="message" role="status">{{ message }}</p>
<form v-if="!authenticated" class="rules-card unlock" @submit.prevent="unlock">
<h2>管理员解锁</h2><p>公开转换无需解锁。编辑和发布规则需要管理员 PIN。</p>
<label for="admin-pin">六位管理员 PIN</label><input id="admin-pin" v-model="pin" type="password" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="off" required />
<button class="primary-button" :disabled="busy || !configured">{{ busy?'正在解锁':'解锁' }}</button><p v-if="!configured">本站尚未配置管理 PIN。</p>
</form>
<template v-else>
<div class="rules-toolbar"><button @click="switchKind('template')" :aria-pressed="kind==='template'">分流模板</button><button @click="switchKind('rename')" :aria-pressed="kind==='rename'">重命名预设</button><label><input type="checkbox" v-model="trash" />回收站</label><button @click="create">新建{{ kind==='template'?'模板':'预设' }}</button></div>
<div class="rules-columns">
<aside class="rules-card"><p v-if="!filtered.length">暂无{{ trash?'已删除':'可用' }}规则。</p><article v-for="row in filtered" :key="row.id" class="rule-list-item"><button @click="open(row)">{{ row.title }} · v{{ row.version||0 }}</button><small>{{ row.builtin?'内置 · 编辑为副本':'' }} {{ row.is_default?'默认':'' }} {{ row.draft?'有草稿':'' }}</small><button @click="open(row,true)">{{ row.builtin?'编辑为副本':'编辑' }}</button></article></aside>
<div v-if="item" class="rules-card">
<div class="rules-toolbar"><h2>{{ editing?'编辑':'查看' }}{{ kind==='template'?'模板':'预设' }}</h2><button v-if="!editing" @click="edit">{{ item.builtin?'编辑为副本':'编辑' }}</button></div>
<template v-if="editing"><div class="rules-toolbar"><button class="primary-button" :disabled="busy" @click="save('publish')">保存修改</button><button :disabled="busy" @click="save('draft')">保存草稿</button><button @click="cancel">取消</button></div><p>保存修改将发布新版本，对新转换生效。已有订阅继续使用固定版本。</p><label for="rule-title">名称</label><input id="rule-title" v-model="title" />
<template v-if="kind==='template'"><div v-for="(rule,index) in body.rules" :key="index" class="rule-edit-row"><label>类型<select v-model="rule.type"><option v-for="type in types" :key="type">{{ type }}</option></select></label><label>值<input v-model="rule.value" placeholder="example.com 或 192.0.2.0/24" /></label><label>动作<select v-model="rule.action"><option v-for="action in actions" :key="action">{{ action }}</option></select></label><div class="rules-toolbar"><button :disabled="index===0" @click="move(index,-1)" aria-label="上移规则">↑</button><button :disabled="index===body.rules.length-1" @click="move(index,1)" aria-label="下移规则">↓</button><button @click="body.rules.splice(index,1)">删除条目</button></div></div><button @click="body.rules.push({type:'DOMAIN-SUFFIX',value:'',action:'PROXY'})">添加规则</button><label>兜底动作<select v-model="body.fallback"><option v-for="action in actions" :key="action">{{ action }}</option></select></label></template>
<RenameEditor v-else v-model="body" />
</template>
<template v-else><h3>{{ item.title }} · v{{ item.version||0 }}</h3><button @click="copy">复制为新规则</button><p>适用目标：{{ item.targets?.join('、') || '由服务端能力决定' }}</p><pre>{{ JSON.stringify(item.body,null,2) }}</pre><div class="rules-toolbar" v-if="!item.builtin"><button :disabled="busy" @click="mutate(item.deleted?'restore':'delete')">{{ item.deleted?'恢复':'删除至回收站' }}</button><button v-if="!item.deleted" :disabled="busy" @click="mutate('default')">设为默认</button></div><h3>版本历史</h3><p v-if="!item.history?.length">暂无历史记录。</p><ol v-else class="history-list"><li v-for="(entry,index) in item.history" :key="index"><strong>{{ entry.version ? `v${entry.version}` : `记录 ${index+1}` }}</strong> · {{ historyAction(entry.action) }}<time v-if="entry.created_at || entry.at || entry.timestamp"> · {{ historyTime(entry.created_at ?? entry.at ?? entry.timestamp) }}</time><details><summary>查看版本内容</summary><pre>{{ JSON.stringify(entry.body || entry,null,2) }}</pre></details></li></ol></template>
<form v-if="kind==='template'" @submit.prevent="test"><label for="rule-input">试匹配域名或 IP</label><input id="rule-input" v-model="testInput" placeholder="www.example.com" required /><button :disabled="busy">试匹配</button><p v-if="testResult" role="status">{{ testResult }}</p></form>
</div><div v-else class="rules-card">选择规则查看，或新建规则。</div>
</div></template></section>
</template>
<script setup>
import {ref,computed,onMounted,onBeforeUnmount} from 'vue';
import {onBeforeRouteLeave} from 'vue-router';
import RenameEditor from '@/components/RenameEditor.vue';
import {historyTime,rulesRequest} from '@/converter/rules.js';
const authenticated=ref(false),configured=ref(true),csrf=ref(''),pin=ref(''),busy=ref(false),message=ref(''),items=ref([]),kind=ref('template'),trash=ref(false),item=ref(null),editing=ref(false),title=ref(''),body=ref(null),baseline=ref(''),testInput=ref(''),testResult=ref('');
const types=['DOMAIN','DOMAIN-SUFFIX','IP-CIDR','IP-CIDR6'],actions=['DIRECT','PROXY','REJECT'];
const filtered=computed(()=>items.value.filter(x=>x.kind===kind.value&&!!x.deleted===trash.value));
const dirty=computed(()=>editing.value&&baseline.value!==JSON.stringify([title.value,body.value]));
function historyAction(action){return ({publish:'发布',draft:'保存草稿',delete:'删除',restore:'恢复',default:'设为默认',create:'新建'})[action]||action||'已发布版本';}
function leave(){return !dirty.value||window.confirm('有未保存的修改，确定放弃？');}
function unload(e){if(dirty.value){e.preventDefault();e.returnValue='';}}
onBeforeRouteLeave(leave);onMounted(async()=>{window.addEventListener('beforeunload',unload);await run(async()=>{const s=await rulesRequest('/api/admin/session');authenticated.value=s.authenticated;configured.value=s.configured;csrf.value=s.csrf||'';if(s.authenticated)await load();});});onBeforeUnmount(()=>window.removeEventListener('beforeunload',unload));
async function run(fn){busy.value=true;message.value='';try{await fn();}catch(e){if(e.status===401){authenticated.value=false;items.value=[];message.value='会话已过期，重新解锁后可继续保存未提交的编辑。';}else message.value=e.message;}finally{busy.value=false;}}
async function load(){items.value=(await rulesRequest('/api/admin/rules')).items;}
async function unlock(){await run(async()=>{const result=await rulesRequest('/api/admin/unlock',{body:{pin:pin.value}});pin.value='';authenticated.value=result.authenticated;csrf.value=result.csrf;await load();});pin.value='';}
async function lock(){if(!leave())return;await run(async()=>{await rulesRequest('/api/admin/lock',{body:{},csrf:csrf.value});authenticated.value=false;items.value=[];item.value=null;editing.value=false;csrf.value='';});}
function switchKind(value){if(leave()){kind.value=value;item.value=null;editing.value=false;}}
async function open(row,editingRequested=false){if(!leave())return;await run(async()=>{item.value=(await rulesRequest(`/api/admin/rules/${encodeURIComponent(row.id)}`)).item;editing.value=false;testResult.value='';if(editingRequested)edit();});}
function edit(){title.value=(item.value.draft?.title||item.value.title)+(item.value.builtin?' 副本':'');body.value=JSON.parse(JSON.stringify(item.value.draft?.body||item.value.body));editing.value=true;baseline.value=JSON.stringify([title.value,body.value]);}
function copy(){edit();item.value={kind:kind.value};title.value += ' 副本';baseline.value=JSON.stringify([title.value,body.value]);}
function create(){if(!leave())return;item.value={kind:kind.value};title.value='';body.value=kind.value==='template'?{rules:[],fallback:'PROXY'}:{mode:'smart',version:'smart-v1',keep_multiplier:false,keep_words:[]};editing.value=true;baseline.value=JSON.stringify([title.value,body.value]);}
function cancel(){if(leave()){editing.value=false;if(!item.value.id)item.value=null;}}
function move(i,d){const copy=body.value.rules.splice(i,1)[0];body.value.rules.splice(i+d,0,copy);}
async function save(action){if(!title.value.trim()){message.value='请填写名称。';return;}await run(async()=>{const existing=item.value.id&&!item.value.builtin;const result=await rulesRequest(existing?`/api/admin/rules/${encodeURIComponent(item.value.id)}`:'/api/admin/rules',{body:{kind:kind.value,title:title.value,body:body.value,action,...(existing?{revision:item.value.revision}:{})},csrf:csrf.value});item.value=result.item;editing.value=false;await load();message.value=action==='draft'?'草稿已保存，未改变公开版本。':'已发布新版本。';});}
async function mutate(action){if(action==='delete'&&!window.confirm('删除后将移至回收站，已有固定版本订阅仍可使用。'))return;await run(async()=>{item.value=(await rulesRequest(`/api/admin/rules/${encodeURIComponent(item.value.id)}`,{body:{action,revision:item.value.revision},csrf:csrf.value})).item;await load();});}
async function test(){await run(async()=>{const result=await rulesRequest('/api/admin/test',{body:{body:editing.value?body.value:item.value.body,input:testInput.value},csrf:csrf.value});testResult.value=`${result.index===null?'命中兜底':`命中第 ${result.index+1} 条`} → ${result.action}`;});}
</script>
<style scoped>
.rules-page{max-width:1120px;margin:24px auto;padding:0 16px}.rules-toolbar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:12px}.rules-toolbar h1,.rules-toolbar h2{margin:0 auto 0 0}.rules-columns{display:grid;grid-template-columns:260px minmax(0,1fr);gap:16px}.rules-card{padding:20px;border:1px solid var(--control-border);border-radius:12px;background:var(--surface);min-width:0}.unlock{max-width:440px;margin:32px auto;display:grid;gap:12px}.rule-list-item{display:grid;gap:8px;border-bottom:1px solid var(--control-border);padding:12px 0}.rule-edit-row{display:grid;grid-template-columns:1fr 2fr 1fr;gap:8px;margin:16px 0}.rule-edit-row .rules-toolbar{grid-column:1/-1}.rules-page label{display:grid;gap:6px;margin:10px 0}.rules-page pre{white-space:pre-wrap;overflow-wrap:anywhere;font-size:13px}.rules-page form{margin-top:20px}.rules-page h1{font-size:24px}@media(max-width:720px){.rules-columns,.rule-edit-row{grid-template-columns:1fr}.rules-card{padding:14px}}
</style>
