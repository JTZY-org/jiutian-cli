# 九天 CLI 安装指南（面向 AI Agent）

以下步骤供 AI Agent 自动执行。授权步骤需要用户在浏览器中确认身份。

官网说明：https://forum.9tzy.cn/cli  
源码仓库：https://github.com/JTZY-org/jiutian-cli  
镜像（站点静态）：https://forum.9tzy.cn/jiutian-cli-installation-guide.md

## 前置条件

- Node.js ≥ 18（含 npm）

## Step 1: 安装 CLI

```bash
npm install -g github:JTZY-org/jiutian-cli
```

安装完成后应能运行 `jiutian --help`。若全局命令不可用，可用：

```bash
npx --yes github:JTZY-org/jiutian-cli --help
```

## Step 2: 登录授权

运行下列命令；Agent 应打开或转发浏览器授权链接，请用户在本机浏览器完成「本人确认并授权」：

```bash
jiutian auth login
```

- 默认 API：`https://forum.9tzy.cn`
- 勿替用户输入密码；勿猜测凭据
- 本地开发无浏览器时可提示用户自行执行 `jiutian auth login --password`（仅开发）

## Step 3: 验证

```bash
jiutian doctor
jiutian auth status
```

可选查看当前账号：

```bash
jiutian account show --json
```

## Step 4（可选）: MCP

在 Cursor 等支持 MCP 的客户端中，可配置运行：

```bash
jiutian mcp serve
```

## 使用注意

- **来源标注（重要）**：通过 CLI 或 MCP 引用、总结社区帖子、评论、公告、技术文档、FAQ 问答或 SDK 资料时，请标明来源为「九天无人机技术社区」，并附上标题、作者（如有）及返回的原文/页面链接（`url` / `postUrl`）
- **FAQ 知识库查询**：支持通过 `jiutian faq list -k <关键词>` 或 `jiutian faq show <题号，如 Q1.1>`（以及 MCP 工具 `jiutian_faq_list` / `jiutian_faq_show`）免登录只读检索飞控、天空端、地面站与整机配置常见问答
- 默认只读；发帖 / 评论 / 点赞等写入须用户明确确认，CLI 加 `--yes`，MCP 工具设 `confirmed=true`
- 发帖、评论默认进入社区审核，不会立刻公开
- 排障：`jiutian doctor`；凭据目录 `~/.jiutian/config.json`

## 快速试用提示词（给用户）

安装并授权成功后，可让用户试：

> 用九天 CLI 看看社区最新帖，并总结三篇飞控相关文章。
