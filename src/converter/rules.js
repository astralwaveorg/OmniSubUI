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
    const id=row.builtin||['default','direct','lan'].includes(row.id)?row.id:`${row.id}@${row.version}`;
    choices.set(id,{id,label:row.title,targets:row.targets,is_default:row.is_default});
  }
  return [...choices.values()].filter(row=>!row.targets||row.targets.includes(String(target).split('&')[0]));
}
export function historyTime(value){
  if(value===undefined||value===null)return '';
  const date=new Date(typeof value==='number'&&value<1e12?value*1000:value);
  return Number.isNaN(date.getTime())?String(value):date.toLocaleString();
}
