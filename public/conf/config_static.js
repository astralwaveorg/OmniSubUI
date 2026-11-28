window.config = {
  siteName: 'OmniSub',
  mode: 'managed',
  apiBackends: [],
  enableShortUrl: false,
  shortUrl: '',
  menuItem: [
    { title: '首页', link: '/', target: '' },
    {
      title: 'GitHub',
      link: 'https://github.com/astralwaveorg/OmniSubUI',
      target: '_blank',
    },
  ],
  remoteConfigOptions: [
  {text: 'Aethersailor 规则 标准版', value: 'https://raw.githubusercontent.com/Aethersailor/Custom_OpenClash_Rules/refs/heads/main/cfg/Custom_Clash.ini'},
  {text: 'Aethersailor 规则 轻量版', value: 'https://raw.githubusercontent.com/Aethersailor/Custom_OpenClash_Rules/refs/heads/main/cfg/Custom_Clash_Lite.ini'},
  {text: 'Aethersailor 规则 极简版(GFW)', value: 'https://raw.githubusercontent.com/Aethersailor/Custom_OpenClash_Rules/refs/heads/main/cfg/Custom_Clash_GFW.ini'},
  {text: 'Aethersailor 规则 重度分流版', value: 'https://raw.githubusercontent.com/Aethersailor/Custom_OpenClash_Rules/refs/heads/main/cfg/Custom_Clash_Full.ini'},
    {
      value: 'https://raw.githubusercontent.com/ACL4SSR/ACL4SSR/master/Clash/config/ACL4SSR_Online.ini',
      text: 'ACL4SSR Online',
    },
    {
      value: 'https://raw.githubusercontent.com/ACL4SSR/ACL4SSR/master/Clash/config/ACL4SSR_Online_Full.ini',
      text: 'ACL4SSR Online Full',
    },
  ],
};
