export async function rulesRequest(path, {body, csrf, send=fetch}={}) {
  const response=await send(path,{method:body===undefined?'GET':'POST',credentials:'same-origin',redirect:'error',cache:'no-store',headers:{Accept:'application/json',...(body===undefined?{}:{'Content-Type':'application/json','X-CSRF-Token':csrf||''})},...(body===undefined?{}:{body:JSON.stringify(body)})});
  const data=await response.json().catch(()=>({}));
  if(!response.ok){const error=new Error(data.error||`请求失败（HTTP ${response.status}）`);error.status=response.status;throw error;}
  return data;
}
