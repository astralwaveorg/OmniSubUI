export function normalizeRenameRule(value) {
  if (!value || value.mode === 'none') return null;
  if (value.mode === 'smart') return {mode:'smart',version:value.version === 'smart-v2' ? 'smart-v2' : 'smart-v1',...(value.version === 'smart-v2' && value.numbering === 'sequential' ? {numbering:'sequential'} : {}),keep_multiplier:!!value.keep_multiplier,keep_words:Array.isArray(value.keep_words)?value.keep_words:[]};
  if (value.mode === 'region') return {mode:'region'};
  if (!['literal','regex'].includes(value.mode) || typeof value.find !== 'string' || !value.find.trim() || typeof value.replace !== 'string') throw new TypeError('请填写查找内容和替换规则。');
  if (value.find.length > 200 || value.replace.length > 200) throw new TypeError('查找与替换各最多 200 字。');
  return {mode:value.mode,find:value.find,replace:value.replace};
}
export function createRenamePreview(send = fetch) {
  let generation = 0, controller;
  return {
    invalidate() { generation++; controller?.abort(); },
    async run(rule, names) {
      this.invalidate();
      const current=generation;
      controller=new AbortController();
      try {
        const response=await send('/api/links',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'preview_rename',rule:normalizeRenameRule(rule),names}),signal:controller.signal,credentials:'same-origin',redirect:'error',cache:'no-store'});
        const result=await response.json();
        if (current!==generation) return null;
        if (!response.ok) throw new Error(typeof result.error==='string'?result.error:'预览失败，请检查规则。');
        if (!Array.isArray(result.rows) || result.rows.length!==names.length || result.rows.some(x=>typeof x.before!=='string'||typeof x.after!=='string'||(typeof x.matched!=='boolean'&&typeof x.changed!=='boolean'))) throw new Error('预览返回格式无效。');
        return result.rows.map(row=>({...row,matched:typeof row.matched==='boolean'?row.matched:!!row.region||row.changed}));
      } catch(error) { if(current!==generation) return null; throw error; }
    },
  };
}

export function localNodeNames(sources) {
  return String(sources || '').split(/\r?\n|\|(?=[a-z][a-z0-9+.-]*:\/\/)/i).flatMap(value=>{
    const raw=value.trim();
    if (!/^(ss|ssr|vmess|vless|trojan|hysteria2?|hy2|tuic|socks5?):\/\//i.test(raw)) return [];
    const index=raw.indexOf('#');
    if(index<0)return [];
    try { const name=decodeURIComponent(raw.slice(index+1));return name.trim() ? [name] : []; } catch{return [];}
  }).slice(0,20);
}
