<template>
  <span class="field-help-control">
    <button type="button" class="help-trigger" :aria-label="`${title}：查看示例`" @click="$refs.dialog.showModal()">?</button>
    <dialog ref="dialog" class="help-dialog" :aria-label="title" @click="closeOnBackdrop">
      <h3>{{ title }}</h3>
      <p>{{ explanation }}</p>
      <label>通用示例<textarea :value="example" readonly rows="3" spellcheck="false" /></label>
      <p v-if="message" role="status">{{ message }}</p>
      <div class="help-actions"><button type="button" class="btn" @click="copy">复制示例</button>
        <button type="button" class="btn btn-quiet" @click="$refs.dialog.close()">关闭</button></div>
    </dialog>
  </span>
</template>
<script>
export default {
  props: {title: {type:String,required:true}, explanation:{type:String,required:true}, example:{type:String,required:true}},
  data:()=>({message:''}),
  methods:{
    closeOnBackdrop(event){if(event.target===this.$refs.dialog)this.$refs.dialog.close();},
    async copy(){try{await navigator.clipboard.writeText(this.example);this.message='已复制，可粘贴到输入框后修改。';}catch{this.message='请选中示例文字后复制。';}},
  },
};
</script>
<style scoped>
.field-help-control { display: inline-flex; vertical-align: middle; }
.help-trigger { width: 23px; height: 23px; border-radius: 50%; border: 1px solid var(--line); background: var(--surface); color: var(--accent); cursor: pointer; font-weight: 600; }
.help-trigger:focus-visible { outline: 2px solid var(--accent); outline-offset: 3px; }
.help-dialog { width: min(440px, calc(100vw - 48px)); padding: 22px; border: 1px solid var(--line); border-radius: var(--radius); background: var(--surface); color: var(--text); }
.help-dialog::backdrop { background: #0006; }
.help-dialog h3 { margin: 0 0 12px; }
.help-dialog p { line-height: 1.6; }
.help-dialog textarea { box-sizing: border-box; width: 100%; margin: 8px 0; padding: 10px; border: 1px solid var(--line); border-radius: var(--radius); background: var(--surface); color: inherit; }
.help-actions { display: flex; justify-content: flex-end; gap: 10px; }
</style>
