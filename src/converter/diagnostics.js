// Only display documented, non-sensitive result fields. Capability catalogs and
// arbitrary backend strings may contain URLs, names or credentials.
const count = value => Number.isSafeInteger(value) && value >= 0;
const targets = {clash:'Clash(Mihomo)',stash:'Stash',surge:'Surge',singbox:'Sing-box',loon:'Loon',quanx:'Quantumult X',quan:'Quantumult',clashr:'ClashR',surfboard:'Surfboard',ss:'Shadowsocks',ssr:'ShadowsocksR',v2ray:'V2Ray',mixed:'混合订阅',mellow:'Mellow',ssd:'SSD',sssub:'SS Android',v2rayn:'v2rayN',v2rayng:'v2rayNG',shadowrocket:'Shadowrocket',trojan:'Trojan',vless:'VLESS',hysteria2:'Hysteria 2'};
export function diagnosticDetails(payload, managed = true, selectedTarget = '') {
  const groups=[];
  const add=(title, entries)=>{const rows=entries.filter(row=>row[1] !== undefined);if(rows.length)groups.push({title,rows});};
  const number=(value,unit='个')=>count(value)?`${value} ${unit}`:undefined;
  const targetId=payload?.target === 'surge' && /^surge&ver=[2-6]$/.test(selectedTarget) ? selectedTarget : payload?.target || selectedTarget;
  const surge=String(targetId).match(/^surge&ver=([2-6])$/);
  const target=surge ? `Surge V${surge[1]}` : targets[targetId];
  const description=outputDescription(payload);
  if(description) add('输出内容', [['实际输出',description]]);
  add('本次检查', [['结果', payload?.status === 'ok' || payload?.ok === true ? '通过' : payload?.ok === false ? '未通过' : '已返回检查结果'],['目标客户端',target],['可用节点',managed?number(payload?.count):undefined],['已跳过节点',managed?number(payload?.skipped_count):undefined]]);
  if (managed && payload?.by_protocol && typeof payload.by_protocol === 'object') {
    const protocols = {ss:'Shadowsocks',ssr:'ShadowsocksR',vmess:'VMess',vless:'VLESS',trojan:'Trojan',hysteria:'Hysteria',hysteria2:'Hysteria 2',hy2:'Hysteria 2',socks:'SOCKS',https:'HTTPS',tuic:'TUIC',socks5:'SOCKS5',http:'HTTP',snell:'Snell',wireguard:'WireGuard',anytls:'AnyTLS'};
    const entries=Object.entries(payload.by_protocol);
    if (entries.length && entries.every(([key,value])=>protocols[key] && count(value)) && entries.reduce((sum,[,value])=>sum+value,0)===payload.count)
      add('输出协议',entries.map(([key,value])=>[protocols[key],number(value)]));
  }
  if (!managed) {
    add('来源与节点', [['订阅来源',number(payload?.inputs?.subscription_url_count,'条')],['节点链接',number(payload?.inputs?.node_link_count,'条')],['未识别节点链接',number(payload?.inputs?.unknown_node_link_count,'条')],['解析节点',number(payload?.nodes?.total)],['输出节点',number(payload?.nodes?.generated)],['目标不支持的节点',number(payload?.nodes?.unsupported)]]);
    add('本次配置', [['输出范围',typeof payload?.mode?.nodelist==='boolean'?(payload.mode.nodelist?'仅节点':'完整配置'):undefined],['规则生成',typeof payload?.mode?.rule_generator==='boolean'?(payload.mode.rule_generator?'启用':'关闭'):undefined],['规则集',number(payload?.resources?.ruleset_count,'组')],['不支持的规则集',number(payload?.resources?.unsupported_ruleset_count,'组')],['策略组',number(payload?.resources?.custom_group_count,'组')],['远程订阅资源',number(payload?.resources?.remote_subscription_count)]]);
  }
  return groups;
}
export function hostedContentUrl(value, origin) {
  try {
    const url=new URL(value,origin);
    return url.origin===origin && /^\/s\/[A-Za-z0-9_-]+={0,2}$/.test(url.pathname) && !url.search && !url.hash && !url.username && !url.password ? url.href : '';
  } catch { return ''; }
}
export function diagnosticSummary(payload, managed = true) {
  if (!payload) return '';
  if (payload.ok === false) return '检查未通过，请检查来源、目标客户端及转换选项。';
  if (managed) return count(payload.count) ? `可用 ${payload.count} 个节点${count(payload.skipped_count) && payload.skipped_count ? `，已跳过 ${payload.skipped_count} 个` : ''}。` : '检查通过；后端未提供节点数量。';
  return count(payload.nodes?.generated) ? `本次输出 ${payload.nodes.generated} 个节点${count(payload.nodes?.unsupported) && payload.nodes.unsupported ? `，目标不支持 ${payload.nodes.unsupported} 个` : ''}。` : '已返回检查结果；后端未提供输出节点数量。';
}

export function outputDescription(payload) {
  const modes={node_list:'仅节点（不含分流规则）',config:'完整配置（含分流规则）',subscription:'节点订阅'};
  const mode=modes[payload?.output_mode];
  if (!mode) return '';
  const title=payload?.template_title;
  return mode + (payload.output_mode === 'config' && typeof title === 'string' && title.trim() && title.length<=100 && !/[\r\n:/?@]/.test(title) ? ` · ${title}` : '');
}
