# OmniSubUI

[OmniSub](https://github.com/astralwaveorg/OmniSub) 的 Vue 前端，用来生成客户端可定期更新的订阅链接。

默认使用部署在同一站点的 OmniSub 网关。输入只在提交时发送给本站 `POST /api/links`。网关验证转换结果并返回加密更新链接 `/s/…`；链接可复制到客户端，也可直接用来下载配置。持有该链接的人可以获取转换结果，请勿公开分享。

| 客户端 | 托管输出 |
| --- | --- |
| Mihomo / OpenClash | 完整配置或 YAML 节点列表 |
| Stash | 完整配置或 Stash YAML 节点列表 |
| Surge V5 | Surge 5 配置；不导出 VLESS |
| Surge V6 | Surge 6 配置；仅支持 OmniSub 能表示的部分 VLESS 节点 |
| Shadowrocket | 节点订阅 |

托管模式沿用站点的规则模板。网关不接受自定义模板地址或额外转换参数。如果所选格式无法完整保留导入的节点，网关会报错，不生成链接。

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

启用直连后，OmniSubUI 会按 `/version` 探测后端能力。从 OmniSub v1.12.1 起，识别到版本后提供 Surge V5、V6。浏览器访问跨域 `/version` 和诊断端点需要后端允许相应 CORS 请求。直连仍保留原有 ACL4SSR 远程配置选项和自定义模板地址；模板是否可用取决于目标客户端和后端的访问策略。提供 `API_URL` 时，独立 Docker 部署会启用直连。静态部署可参见 [Cloudflare Pages 说明](DEPLOY_CLOUDFLARE.md)。

## 致谢和许可证

OmniSubUI 源自 [Aethersailor/subweb](https://github.com/Aethersailor/subweb)，其原始项目为 [stilleshan/subweb](https://github.com/stilleshan/subweb)。沿用 [GPL-3.0](LICENSE)。
