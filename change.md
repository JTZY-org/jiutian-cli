# 修改记录（jt_cli）

## 2026-12-26 新增官网 FAQ 常见问题与飞控配置问答只读查询（v0.1.2）

- 新增 CLI 只读命令：`jiutian faq list`（别名 `faqs`，支持 `-k/--keyword`、`-c/--category`、`--json`）与 `jiutian faq show <idOrCode>`（支持直接按题号如 `Q1.1`、`Q5.3` 查询详情）。
- 新增 MCP 只读工具：`jiutian_faq_list`、`jiutian_faq_show`，均采用 `{ auth: false }` 免登录公开只读请求，并在 `src/format/citation.js` 中自动注入原文锚点链接（`https://forum.9tzy.cn/faq#Q1.1`）与 `_source` 引用元数据。
- 同步更新 `capabilities`、`docs/installation-guide.md` 与 `README.md`。

## 2026-12-04 新增技术文档与 SDK 下载中心查询 + AI 来源标注

- 新增 `src/format/citation.js`，为帖子、评论、公告、技术文档、SDK 资料输出统一补齐原文/页面/下载链接与 `_source` 元数据（含 `site`、`siteUrl`、`citationRule`）。
- 新增 CLI 命令：`jiutian doc list/show`（别名 `docs`）、`jiutian sdk list/show`，支持 `--keyword` 与 `--json`。
- 更新 CLI 读取命令（`post list/show/mine`、`comment list`、`announcement list/show`、`capabilities`、`--help`）输出，附带来源与原文链接。
- 更新 MCP Server（`src/mcp/server.js`）：新增 `jiutian_announcement_show`、`jiutian_doc_list`、`jiutian_sdk_list`；初始化 `instructions` 及只读工具 `description` 明确要求引用时标明来源、作者及链接，返回结果同步注入 `url` 与 `_source`。
- 同步更新 `docs/installation-guide.md`、`jt_frontend/public/jiutian-cli-installation-guide.md` 与 `README.md`。

## 2026-11-15 一句话安装（Agent）

- 新增 `docs/installation-guide.md`（面向 AI Agent 的安装/授权/验证步骤）。
- README 增加一句话提示词入口：`帮我安装九天 CLI: https://forum.9tzy.cn/jiutian-cli-installation-guide.md`。

## 2026-10-31 记录授权 scopes

- 设备流换 token 后把 `scopes` 写入 `~/.jiutian/config.json`；`auth status` / 登录成功提示展示权限。
- `logout` 时清除 `scopes`。

## 2026-10-31 GitHub 公开仓库分发

- 独立仓库：https://github.com/yangrenshi/jiutian-cli （Release `v0.1.0`）。
- 安装：`npm install -g github:yangrenshi/jiutian-cli`；或 Releases 下 zip 后 `npm link`。
- `package.json` 增加 `repository` / `bugs`；README 以 GitHub 安装为主（npm registry 待账号解封再发）。

## 2026-10-31 准备 npm 发布 jiutian-cli

- 包名 `jiutian-cli`，默认 API `https://forum.9tzy.cn`；`files` 仅含 `bin`/`src`/`README`。
- 官网 `/cli` 安装文案改为 `npm install -g jiutian-cli@latest`（去掉本地仓库路径）。
- 发布需有效 npm 登录：`npm login` 后于 `jt_cli` 执行 `npm publish --access public`。

## 2026-10-30 首版九天 CLI

- 新增包 `jiutian-cli`，可执行命令 `jiutian`。
- 设备授权登录：`auth login` → 打开官网 `/cli/authorize` → 轮询换 JWT；可选 `--password` 本地兜底。
- 命令面：`post` / `comment` / `category` / `tag` / `announcement` / `doctor` / `capabilities` / `config`。
- MCP：`jiutian mcp serve`（stdio），写入工具需 `confirmed=true`。
- 本地配置目录：`~/.jiutian/config.json`；默认 API `http://localhost:3001`。
