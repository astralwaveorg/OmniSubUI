export const MANAGED_TARGETS = Object.freeze([
  { id: 'clash', target: 'clash', name: 'Mihomo / OpenClash', list: true },
  { id: 'stash', target: 'stash', name: 'Stash', list: true },
  { id: 'surge6', target: 'surge', ver: 6, name: 'Surge V6' },
  { id: 'surge5', target: 'surge', ver: 5, name: 'Surge V5' },
  { id: 'shadowrocket', target: 'shadowrocket', name: 'Shadowrocket' },
].map(Object.freeze));

export function buildManagedRequest(sources, targetId, onlyNodes) {
  const format = MANAGED_TARGETS.find(({ id }) => id === targetId);
  const input = sources.trim();
  if (!format) throw new TypeError('请选择客户端。');
  if (!input) throw new TypeError('请输入订阅或节点。');
  if (new TextEncoder().encode(input).length > 4200) throw new TypeError('来源合计最多 4.2 KB。');
  return {
    target: format.target,
    sources: input,
    list: Boolean(onlyNodes && format.list),
    ...(format.ver ? { ver: format.ver } : {}),
  };
}

export async function createManagedLink(recipe, { signal, origin = window.location.origin, send = fetch } = {}) {
  const response = await send('/api/links', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(recipe),
    cache: 'no-store',
    credentials: 'same-origin',
    redirect: 'error',
    signal,
  }).catch((error) => {
    if (signal?.aborted) throw error;
    throw new Error('无法连接本站 OmniSub，请稍后重试。');
  });
  if (response.status === 429) throw new Error('转换请求过多，请稍后重试。');
  if (response.status >= 500) throw new Error('本站 OmniSub 暂时不可用，请稍后重试。');
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(typeof data?.error === 'string' && response.status === 422
      ? data.error
      : '转换失败，请检查来源和客户端格式。');
  }
  if (typeof data?.path !== 'string' || !/^\/s\/[A-Za-z0-9_-]+={0,2}$/.test(data.path)
      || !Number.isInteger(data?.count) || data.count < 1) {
    throw new Error('OmniSub 未返回有效的更新链接。');
  }
  return { link: new URL(data.path, origin).href, count: data.count };
}
