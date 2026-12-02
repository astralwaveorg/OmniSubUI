export const MANAGED_REQUEST_TIMEOUT = 35000;
import { normalizeRenameRule } from './rename-preview.js';
const HOSTED_BOOLEANS = ['emoji', 'add_emoji', 'remove_emoji', 'append_type', 'sort', 'tfo', 'udp', 'scv', 'tls13'];
const HOSTED_TEXT = ['include', 'exclude', 'filename', 'rename'];
const HOSTED_OPTIONS = [...HOSTED_BOOLEANS, ...HOSTED_TEXT, 'list', 'rename_rule'];

export function hostedParameterAvailable(name, target, capabilities) {
  if (name === 'list') return hostedSupportsNodeList(target);
  if (!capabilities?.options?.includes(name)) return false;
  const targets = capabilities.option_targets?.[name];
  return !targets || targets.includes(target) || targets.includes(String(target).split('&')[0]);
}

export async function createManagedLink(recipe, options = {}) {
  try { return await requestManagedLink(recipe, options); }
  catch (error) {
    if (error.code !== 'snapshot_expired' || !recipe.snapshot) throw error;
    const {snapshot, ...freshRecipe} = recipe;
    return requestManagedLink(freshRecipe, options);
  }
}
async function requestManagedLink(recipe, { signal, origin = window.location.origin, send = fetch } = {}) {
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
  if (response.status === 401) throw new Error('模板密码不正确，请重新输入六位数字密码后重试。');
  if (response.status === 403) throw new Error('模板密码错误或无权使用此模板，请重新输入六位数字密码。');
  if (response.status === 429) throw new Error('转换请求过多，请稍后重试。');
  if (response.status >= 500) throw new Error('本站 OmniSub 暂时不可用，请稍后重试。');
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    if (response.status === 422 && (data?.code === 'snapshot_expired' || data?.error === '预览已过期，请重新预览。')) {
      const error = new Error('预览已过期，请重新预览。');
      error.code = 'snapshot_expired';
      throw error;
    }
    throw new Error(typeof data?.error === 'string' && response.status === 422
      ? data.error
      : '转换失败，请检查来源和客户端格式。');
  }
  if (typeof data?.path !== 'string' || !/^\/s\/[A-Za-z0-9_-]+={0,2}$/.test(data.path)
      || !Number.isInteger(data?.count) || data.count < 1) {
    throw new Error('OmniSub 未返回有效的更新链接。');
  }
  return { link: new URL(data.path, origin).href, count: data.count,
    ...(data.output_mode ? {output_mode: data.output_mode} : {}),
    ...(typeof data.template_title === 'string' ? {template_title: data.template_title} : {}),
    ...(data.skipped_count ? { skipped_count: data.skipped_count, skip_reasons: data.skip_reasons } : {}),
  };
}

export function normalizeManagedCapabilities(payload) {
  if (payload?.backend !== 'OmniSub' || !Array.isArray(payload.targets) || !Array.isArray(payload.options)) {
    throw new TypeError('本站未返回有效的 OmniSub 能力信息');
  }
  return {
    version: String(payload.version || ''),
    targets: [...new Set(payload.targets.filter(x => typeof x === 'string').map(x =>
      /^surge[2-6]$/.test(x) ? `surge&ver=${x.slice(-1)}` : x))],
    options: payload.options.filter(x => HOSTED_OPTIONS.includes(x)),
    option_targets: Object.fromEntries(Object.entries(payload.option_targets || {}).filter(([key, value]) => HOSTED_OPTIONS.includes(key) && Array.isArray(value)).map(([key, value]) => [key, value.filter(x => typeof x === 'string')])),
    templates: Array.isArray(payload.templates) ? payload.templates.filter(x => x && /^[a-z][a-z0-9_-]*$/.test(x.id) && typeof x.label === 'string').map(({id, label, targets}) => ({id, label, ...(Array.isArray(targets) ? {targets: targets.filter(x => typeof x === 'string')} : {})})) : [],
  };
}

export function hostedSupportsNodeList(target) {
  return ['clash', 'clashr', 'stash'].includes(target);
}

export function buildHostedRequest(sources, target, moreConfig, capabilities, template = 'default', renameRule = null) {
  if (!capabilities?.targets?.includes(target)) throw new TypeError('本站尚未确认支持该目标，请选择可用客户端。');
  const match = String(target).match(/^([a-z0-9]+)(?:&ver=([2-6]))?$/);
  if (!match || (match[2] && match[1] !== 'surge')) throw new TypeError('目标客户端参数无效。');
  const input = String(sources || '').trim();
  if (!input) throw new TypeError('请输入订阅链接或节点。');
  if (new TextEncoder().encode(input).length > 4200) throw new TypeError('来源合计最多 4.2 KB。');
  const options = {};
  for (const name of HOSTED_BOOLEANS) {
    const value = moreConfig?.[name];
    if (hostedParameterAvailable(name, target, capabilities) && ['true', 'false'].includes(value)) options[name] = value === 'true';
  }
  for (const name of HOSTED_TEXT) {
    const value = String(moreConfig?.[name] || '').trim();
    if (value && hostedParameterAvailable(name, target, capabilities)) {
      if (name === 'rename' && !/^[\p{L}\p{N} _.-]{1,40}@[\p{L}\p{N} _.-]{1,40}$/u.test(value)) {
        throw new TypeError('重命名请填写一条「原文@新文」，两段各 1–40 字，仅支持文字、数字、空格、下划线、短横和点号。');
      }
      options[name] = value;
    }
  }
  if (hostedParameterAvailable('rename_rule', target, capabilities)) {
    const rule=normalizeRenameRule(renameRule);
    if (rule) options.rename_rule=rule;
    delete options.rename;
  }
  const useTemplate = !(hostedSupportsNodeList(match[1]) && moreConfig?.list === 'true') && capabilities.templates?.some(x => !x.targets || x.targets.includes(match[1]));
  if (useTemplate && template !== 'default' && !capabilities.templates?.some(x => x.id === template && (!x.targets || x.targets.includes(match[1])))) throw new TypeError('请选择本站支持的规则模板。');
  return {
    ...(useTemplate ? {template} : {}),
    target: match[1], sources: input,
    list: hostedSupportsNodeList(match[1]) && moreConfig?.list === 'true',
    ...(match[2] ? {ver: Number(match[2])} : {}),
    ...(Object.keys(options).length ? {options} : {}),
  };
}

export async function diagnoseManaged(recipe, { signal, send = fetch } = {}) {
  const response = await send('/api/links', {
    method: 'POST', headers: {'Content-Type': 'application/json', Accept: 'application/json'},
    body: JSON.stringify({...recipe, action: 'diagnose'}),
    cache: 'no-store', credentials: 'same-origin', redirect: 'error', signal,
  });
  if (response.status === 401) throw new Error('模板密码不正确，请重新输入六位数字密码后重试。');
  if (response.status === 403) throw new Error('模板密码错误或无权使用此模板，请重新输入六位数字密码。');
  if (response.status === 429) throw new Error('诊断请求过多，请稍后重试。');
  const data = await response.json().catch(() => null);
  if (!response.ok || data?.status !== 'ok') {
    throw new Error(typeof data?.error === 'string' ? data.error : `本站诊断失败（HTTP ${response.status}）`);
  }
  return data;
}
