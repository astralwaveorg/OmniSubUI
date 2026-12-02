# OmniSubUI

[OmniSub](https://github.com/astralwaveorg/OmniSub) 的 Vue 前端，用来生成客户端可定期更新的订阅链接。

默认使用部署在同一站点的 OmniSub 网关。输入只在提交时发送给本站 `POST /api/links`。网关验证转换结果并返回加密更新链接 `/s/…`；链接可复制到客户端，也可直接用来下载配置。持有该链接的人可以获取转换结果，请勿公开分享。

首页沿用原版订阅表单，支持来源卡片、批量导入、可选参数、转换并复制、诊断和站内更新短链。目标列表以本站能力为准，包含 Clash(Mihomo)、ClashR、Stash、Surge V2–V6、Quantumult、Quantumult X、Loon、Surfboard、Mellow、Sing-box、Shadowrocket、Shadowsocks 系列、v2rayN、v2rayNG 及单协议订阅。Surge V6 支持 OmniSub 能表示的部分 VLESS 节点；V5 及更早版本不能导出 VLESS。

本站按网关返回的能力显示选项，可选站点默认、全部直连或局域网直连模板，以及 Emoji、排序、节点类型、UDP、TCP Fast Open、TLS 参数、名称关键词筛选、原文名称替换和下载文件名。选项和模板会随目标客户端调整，传输和 TLS 开关还需节点协议支持；仅节点输出不显示规则模板。关键词按原文匹配，不作为正则执行。原文名称替换使用一条「原文@新文」，例如 `Hong Kong@香港`，两段各 1–40 字。脚本、Provider 前缀和任意远程模板可在独立部署中连接支持这些能力的后端使用。如果所选格式无法完整保留来源节点，网关会报错并停止生成。诊断只返回验证状态、目标和节点数，不生成更新地址。

## 构建和验证

使用 [`.node-version`](.node-version) 指定的 Node.js 版本。

```sh
npm ci
npm test
npm run build
```

OmniSub 主仓库的 `scripts/package-web-ui.sh` 使用 `npm run build:hosted`，输出与现有网关路由兼容的静态文件。该构建固定走同源网关，不加载运行时配置脚本；页面和 API 都应通过同一 HTTPS 站点提供。普通 `npm run build` 支持运行时配置。

## 自定义后端

独立部署时，可在 `conf/config.js` 显式启用直连模式。默认不预设第三方转换服务，也不启用第三方短链。直连生成的 `/sub` 链接会包含原始来源；测试或诊断会把来源发送给选定的后端，使用前应确认该服务可信。

```js
window.config = {
  siteName: 'OmniSub',
  mode: 'direct',
  apiBackends: [
    { name: '我的 OmniSub', url: 'https://omnisub.example.com', type: 'omnisub' },
  ],
};
```

启用直连后，OmniSubUI 会按 `/version` 探测后端能力。从 OmniSub v1.12.1 起，识别到版本后提供 Surge V5、V6。浏览器访问跨域 `/version` 和诊断端点需要后端允许相应 CORS 请求。直连可选 Aethersailor、ACL4SSR 预设及自定义模板地址；模板是否可用取决于目标客户端和后端的访问策略。提供 `API_URL` 时，独立 Docker 部署会启用直连。静态部署可参见 [Cloudflare Pages 说明](DEPLOY_CLOUDFLARE.md)。

## 致谢和许可证

OmniSubUI 源自 [Aethersailor/subweb](https://github.com/Aethersailor/subweb)，其原始项目为 [stilleshan/subweb](https://github.com/stilleshan/subweb)。沿用 [GPL-3.0](LICENSE)。

## 批量改名与预览

本站声明 `rename_rule` 能力时，可选择按地区和编号整理、查找替换或高级正则；默认不改名。正则替换支持 `$1`–`$9`，德国示例会将 `🇩🇪 [DE-01]Vless|Example|x1` 整理为 `🇩🇪 德国 01`，保留编号。载入示例规则不会覆盖已编辑的测试名称；测试样例可以单独恢复。

预览只提交独立测试区中的名称和规则，不拉取订阅。也可从已粘贴的节点链接本地提取显示名；测试区发现 URL 时会要求先提取名称。规则或测试文本变化后，旧结果会标记过期。未命中的名称保持原样。旧版网关仍使用单条字面替换，独立直连保留原有规则表单。
