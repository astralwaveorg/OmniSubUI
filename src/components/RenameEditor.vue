<template>
  <div class="rename-editor">
    <h3>批量整理节点名称</h3>
    <label for="rename-mode">改名方式</label>
    <select id="rename-mode" :value="modelValue?.mode || 'none'" @change="changeMode($event.target.value)">
      <option value="none">不改名</option><option value="smart">智能整理（新版）</option><option value="region">按地区和编号整理</option><option value="literal">查找替换</option><option value="regex">高级正则</option>
    </select>
    <template v-if="modelValue">
    <div v-if="modelValue.mode==='smart'" class="smart-options"><p>中文地区名 + 至少两位编号。地区不明确时保留原名。</p><label><input type="checkbox" :checked="modelValue.keep_multiplier" @change="update('keep_multiplier',$event.target.checked)" />保留倍率</label><label v-for="word in ['Netflix','Disney+','解锁','AI','Claude','OpenAI']" :key="word"><input type="checkbox" :checked="modelValue.keep_words?.includes(word)" @change="toggleWord(word,$event.target.checked)" />{{ word }}</label><label>自定义保留词（逗号分隔，字面匹配）<input :value="customWords" @change="setCustom($event.target.value)" /></label></div>
    <p v-if="modelValue?.mode === 'region'">例如 [DE-01] → 🇩🇪 德国 01。保留编号前导零；不匹配的名称保持原样。</p>
    <div v-if="['literal','regex'].includes(modelValue?.mode)" class="rename-inputs">
      <div><label for="rename-find">{{ modelValue.mode === 'regex' ? '查找正则' : '查找原文' }}</label><input id="rename-find" :value="modelValue.find" @input="update('find',$event.target.value)" placeholder="例如 [DE-01]" /></div>
      <div><label for="rename-replace">替换为</label><input id="rename-replace" :value="modelValue.replace" @input="update('replace',$event.target.value)" placeholder="留空表示删除命中内容" /></div>
    </div>
    <p v-if="modelValue?.mode === 'regex'">括号捕获的第 1–9 组可用 $1–$9 引用，例如编号用 $1。RE2 不支持环视或模式内反向引用。</p>
    <div class="rename-tools">
    <button v-if="modelValue?.mode === 'regex'" type="button" class="secondary-button" @click="loadExample">载入德国正则示例</button>
    <button v-if="localNames.length" type="button" class="secondary-button" @click="namesText = localNames.join('\n')">用已输入的节点名称测试</button>
    <button type="button" class="secondary-button" @click="namesText = '🇩🇪 [DE-01]Vless|Example|x1\n🇩🇪 [DE-03]Vless|Example|x1'">恢复测试样例</button>
    </div>
    <label for="rename-test-names">测试名称（每行一个，可替换）</label>
    <textarea id="rename-test-names" v-model="namesText" rows="3" />
    <p>只发送这里的测试名称和改名规则，不发送订阅地址或节点凭据。请勿在测试名称中粘贴凭据。</p>
    <button type="button" class="secondary-button" :disabled="pending || !modelValue" @click="preview">{{ pending ? '正在预览' : '预览改名结果' }}</button>
    <p v-if="stale" role="status">规则或测试名称已变更，旧结果已过期，请重新预览。</p>
    <p v-if="error" role="alert">{{ error }}</p>
    <p v-if="rows.length" role="status">共 {{ rows.length }} 个，命中 {{ rows.filter(row => row.matched).length }} 个，改名 {{ rows.filter(row => row.before !== row.after).length }} 个。</p>
    <ul v-if="rows.length" class="rename-results"><li v-for="(row,index) in rows" :key="index"><div><small>原名称</small><span>{{ row.before }}</span></div><div><small>新名称</small><strong>{{ row.after }}</strong></div><small class="rename-match">{{ row.matched ? '已命中' : '未命中，保留原名' }}</small></li></ul>
    </template>
  </div>
</template>
<script>
import { createRenamePreview } from '@/converter/rename-preview.js';
export default {
  props:{modelValue:{type:Object,default:null},localNames:{type:Array,default:()=>[]}},emits:['update:modelValue'],
  data(){return {namesText:'🇩🇪 [DE-01]Vless|Example|x1\n🇩🇪 [DE-03]Vless|Example|x1',rows:[],pending:false,error:'',stale:false,previewClient:createRenamePreview(),requestId:0};},
  watch:{modelValue:{deep:true,handler(){this.invalidate();}},namesText(){this.invalidate();}},
  beforeUnmount(){this.previewClient.invalidate();},
  computed:{customWords(){return (this.modelValue?.keep_words||[]).filter(x=>!['Netflix','Disney+','解锁','AI','Claude','OpenAI'].includes(x)).join(',');}},
  methods:{
    toggleWord(word,on){this.update('keep_words',on?[...(this.modelValue.keep_words||[]),word]:(this.modelValue.keep_words||[]).filter(x=>x!==word));},
    setCustom(text){this.update('keep_words',[...(this.modelValue.keep_words||[]).filter(x=>['Netflix','Disney+','解锁','AI','Claude','OpenAI'].includes(x)),...text.split(/[,，]/).map(x=>x.trim()).filter(Boolean)]);},
    invalidate(){this.previewClient.invalidate();this.requestId++;this.stale=this.rows.length>0||this.stale;this.rows=[];this.pending=false;this.error='';},
    changeMode(mode){this.$emit('update:modelValue',mode==='none'?null:mode==='smart'?{mode,version:'smart-v1',keep_multiplier:false,keep_words:[]}:mode==='region'?{mode}:{mode,find:'',replace:''});},
    update(key,value){this.$emit('update:modelValue',{...this.modelValue,[key]:value});},
    loadExample(){this.$emit('update:modelValue',{mode:'regex',find:'^.*\\[DE-(\\d+)\\].*$',replace:'🇩🇪 德国 $1'});},
    async preview(){
      this.error='';const names=this.namesText.split(/\r?\n/).filter(x=>x.trim());
      if(names.some(x=>/[a-z][a-z0-9+.-]*:\/\//i.test(x))){this.error='测试区只接受节点名称，请使用「用已输入的节点名称测试」提取名称，不要粘贴订阅地址或带凭据的节点链接。';return;}
      if(!names.length||names.length>20||names.some(x=>x.length>200)){this.error='请输入 1–20 条测试名称，每条最多 200 字。';return;}
      const id=++this.requestId;this.pending=true;
      try{const rows=await this.previewClient.run(this.modelValue,names);if(id===this.requestId&&rows){this.rows=rows;this.stale=false;}}
      catch(error){if(id===this.requestId)this.error=error.message;}
      finally{if(id===this.requestId)this.pending=false;}
    },
  },
};
</script>
<style scoped>
.rename-editor{display:grid;gap:12px;min-width:0}.rename-editor p{margin:0;color:var(--text-secondary);font-size:.88rem;line-height:1.6}.rename-inputs{display:grid;grid-template-columns:1fr 1fr;gap:14px}.rename-inputs>div{display:grid;gap:8px;min-width:0}.rename-editor label{color:var(--text-secondary)}.rename-editor input,.rename-editor select,.rename-editor textarea{box-sizing:border-box;width:100%;min-width:0;padding:12px;border:1px solid var(--control-border);border-radius:12px;background:var(--control-bg);color:var(--text-primary);font:inherit}.rename-results{list-style:none;padding:0;margin:0;display:grid;gap:12px}.rename-results li{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:10px;overflow-wrap:anywhere;border:1px solid var(--control-border);border-radius:12px;padding:12px}.rename-match{grid-column:1/-1}.rename-tools{display:flex;flex-wrap:wrap;gap:8px}.rename-tools .secondary-button{width:auto;min-height:34px;padding:8px 12px;font-size:.85rem}.rename-results small{display:block;color:var(--text-secondary)}@media(max-width:640px){.rename-inputs,.rename-results li{grid-template-columns:1fr}}
</style>
