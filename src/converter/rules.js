export async function rulesRequest(path, {body, csrf, send=fetch}={}) {
  const response=await send(path,{method:body===undefined?'GET':'POST',credentials:'same-origin',redirect:'error',cache:'no-store',headers:{Accept:'application/json',...(body===undefined?{}:{'Content-Type':'application/json','X-CSRF-Token':csrf||''})},...(body===undefined?{}:{body:JSON.stringify(body)})});
  const data=await response.json().catch(()=>({}));
  if(!response.ok){const error=new Error(data.error||`请求失败（HTTP ${response.status}）`);error.status=response.status;throw error;}
  return data;
}

export function templateChoices(capabilityTemplates, publicRules, target) {
  const choices=new Map();
  for(const row of capabilityTemplates||[])choices.set(row.id,{...row});
  for(const row of publicRules||[]){
    if(row.kind!=='template')continue;
    const id=row.site_profile ? (row.ref || row.id) : row.builtin||['default','direct','lan'].includes(row.id)?row.id:`${row.id}@${row.version}`;
    choices.set(id,{id,label:row.title,targets:row.targets,is_default:row.is_default,locked:row.locked===true,sort_order:row.sort_order,site_profile:row.site_profile,route_unlock:row.route_unlock===true});
  }
  return sortRuleChoices([...choices.values()].filter(row=>target === undefined || !row.targets||row.targets.includes(String(target).split('&')[0])));
}
export function historyTime(value){
  if(value===undefined||value===null)return '';
  const date=new Date(typeof value==='number'&&value<1e12?value*1000:value);
  return Number.isNaN(date.getTime())?String(value):date.toLocaleString();
}

export function sortRuleChoices(rows) {
  const order = row => Number.isInteger(row.sort_order) ? row.sort_order : row.id === 'default' ? 900 : row.site_profile ? 100 : row.builtin || ['direct', 'lan'].includes(row.id) ? 1000 : 2000;
  return [...rows].sort((a,b) => order(a)-order(b));
}

export function withTemplatePin(recipe, choices, pin, protocol, routeUnlock = false) {
  const {template_pin: ignored, ...input} = recipe;
  const selected = choices.find(row => row.id === input.template);
  const optionalRoute = selected?.site_profile === true && selected.locked !== true && selected.route_unlock === true && routeUnlock === true;
  if (!selected?.locked && !optionalRoute) return input;
  if (protocol !== 'https:') throw new TypeError('受限模板仅支持通过 HTTPS 提交，请使用本站 HTTPS 地址。');
  if (!/^[0-9]{6}$/.test(pin)) throw new TypeError('此模板需要六位数字密码，请输入后重试。');
  return {...input, template_pin: pin};
}

export function templateDisplayChoices(capabilityTemplates, publicRules, target) {
  const base = String(target).split('&')[0];
  if (!['clash', 'stash'].includes(base)) return templateChoices(capabilityTemplates, publicRules, target);
  return templateChoices(capabilityTemplates, publicRules).filter(row => !row.targets || row.targets.some(t => ['clash', 'stash'].includes(t)));
}
