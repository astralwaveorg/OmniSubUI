# 在 Cloudflare Pages 部署 OmniSubUI

Pages 只提供静态页面和运行时配置。托管模式需要同一站点已有 OmniSub 网关（`/api/links` 和 `/s/…`）；只部署此仓库的静态资源不会创建这些接口。独立部署可明确指定自己的 OmniSub 服务，启用直连。

1. 将 OmniSubUI 仓库连接到 Pages。
2. 使用 `.node-version` 指定的 Node.js 版本，构建命令填 `npm run build`，输出目录填 `dist`。
3. 在环境变量填写自己的 HTTPS `API_URL`。多个后端可用 `API_BACKENDS` JSON 数组配置，格式参考 [README](README.md)。
4. 发布后检查页面显示的后端和版本，再用合成节点验证转换。

其他可选变量：`SITE_NAME`、`REMOTE_CONFIG_OPTIONS`（JSON 数组）、`MENU_ITEM`（JSON 数组）。仅在信任短链服务时配置 `SHORT_URL` 和 `ENABLE_SHORT_URL=true`；启用该功能会把包含原始来源的完整转换链接交给短链服务。

Cloudflare Functions 提供 `/conf/config.js`。若另用静态托管，可自行提供该文件，或采用默认的 `conf/config_static.js`。托管模式不会替你选择公共后端。
