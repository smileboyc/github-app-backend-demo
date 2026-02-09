# GitHub App Backend Demo — 项目文档

## 一、项目概述

本项目是一个 **GitHub App** 后端演示应用，基于 Node.js + Express + TypeScript 实现。主要功能包括：

- 引导用户安装 GitHub App（2026githubApp）
- 接收并处理 GitHub 的 Webhook 事件（安装、PR 等）
- 在 Pull Request 的 `opened` / `synchronize` 时自动发表评论，并附带该分支下 `README.md` 的预览内容
- 使用本地 JSON 文件持久化安装信息与回调用的 state token

适用于需要「安装后回调 + PR 自动评论」的 GitHub App 开发与联调场景。

---

## 二、仓库结构

```
github_app_backend_demo/
├── src/                          # 后端源码
│   ├── index.ts                  # Express 入口、路由、CORS
│   ├── db/
│   │   └── installation.ts      # 安装记录读写（内存 + data/installations.json）
│   ├── github/
│   │   ├── jwt.ts                # App 级 JWT 生成（RS256）
│   │   ├── installation.ts      # 用 JWT 换 Installation Access Token
│   │   └── contents.ts           # 拉取仓库文件内容（如 README.md）
│   └── webhook/
│       └── github.ts             # Webhook 处理：installation / pull_request
├── data/
│   └── installations.json       # 持久化的安装记录（含 token）
├── frontend/                     # 前端（安装引导页 + 回调页）
│   ├── index.html                # 安装入口页
│   ├── style.css                 # 样式
│   ├── public/
│   │   └── github-callback.html  # 安装完成后的回调页（可部署到非 ngrok）
│   └── package.json              # Vite 前端工程
├── 2026githubapp.*.private-key.pem  # GitHub App 私钥（勿提交到公开仓库）
├── package.json                  # 后端依赖与脚本
├── tsconfig.json                 # TypeScript 配置
└── DOCUMENTATION.md              # 本文档
```

---

## 三、技术栈与依赖

### 后端（根目录）

| 依赖 | 用途 |
|------|------|
| `express` | HTTP 服务、路由 |
| `body-parser` | 通过 express 间接引入，解析 JSON body（Webhook） |
| `jsonwebtoken` | 生成 GitHub App JWT（RS256） |
| `node-fetch` | 调用 GitHub API（换 token、拉文件、发 PR 评论） |

开发依赖：`typescript`、`tsx`（开发时运行/监听 TS）、`@types/node`、`@types/jsonwebtoken`。

### 前端（frontend/）

- **Vite**：开发与构建。
- 纯静态：`index.html` + `style.css` + `public/github-callback.html`，通过内联脚本请求后端 API。

---

## 四、后端架构说明

### 4.1 入口与路由（`src/index.ts`）

- **常量**：`APP_SLUG = "2026githubapp"`（GitHub App 的 URL  slug），`TOKEN_BYTES = 32`（state 随机 token 长度）。
- **中间件**：
  - `bodyParser.json()`：解析 JSON 请求体。
  - `/github` 下 CORS：`Access-Control-Allow-Origin: *`，对 `OPTIONS` 返回 204，并允许 `Content-Type`、`Ngrok-Skip-Browser-Warning`。
- **路由**：
  - `GET /github/install-url`：生成随机 state token，返回 `{ url }`，`url` 为 GitHub 安装页（带 state）。
  - `GET /github/setup-callback`：安装完成后的回调；查询参数 `installation_id`、`state` 必填；将 state 作为 token 与 installation 绑定并持久化；返回简单 HTML 成功页。
  - `POST /webhook/github`：接收 GitHub Webhook，读取 `x-github-event`，交给 `handleGithubWebhook`，然后返回 `"ok"`。

服务监听 **3000** 端口。

### 4.2 安装存储（`src/db/installation.ts`）

- **数据类型**：`InstallationRecord` = `installationId`、`accountLogin`、`repos[]`、可选 `token`。
- **存储**：内存 `Map<number, InstallationRecord>` + 持久化到 `data/installations.json`。
- **导出函数**：
  - `loadFromFile()`：启动时从 JSON 加载（兼容旧字段 `userId` / `platformUserId` 作为 token）。
  - `saveToFile()`：将当前 Map 写回 JSON。
  - `saveInstallation(payload)`：根据 Webhook 的 installation 与 repositories 更新或新增记录，保留已有 `token`。
  - `setInstallationToken(installationId, token)`：设置/更新该安装的 token（安装回调时用 state 写入）。
  - `removeInstallation(installationId)`：删除记录（如 installation deleted 事件）。
  - `getInstallation(id)` / `getAllInstallations()`：查询。

### 4.3 GitHub 集成

- **JWT（`src/github/jwt.ts`）**  
  - 使用 `GITHUB_APP_ID`（默认 `2826162`）和 `GITHUB_APP_PRIVATE_KEY_PATH`（默认项目根目录下的 `2026githubapp.2026-02-08.private-key.pem`）生成 RS256 JWT，用于调用 GitHub App API。
- **Installation Token（`src/github/installation.ts`）**  
  - `getInstallationToken(installationId)`：用 App JWT 向 `POST /app/installations/:id/access_tokens` 换取 Installation Access Token。
- **Contents（`src/github/contents.ts`）**  
  - `getFileContent(installationId, owner, repo, path, ref)`：用 Installation Token 拉取 `path` 在 `ref` 下的文件内容（如 `README.md`），Base64 解码后返回 UTF-8 字符串。

### 4.4 Webhook 处理（`src/webhook/github.ts`）

- **`installation` 事件**：
  - `created`：调用 `saveInstallation(payload)` 保存/更新安装与仓库列表。
  - `deleted`：调用 `removeInstallation(installation.id)`。
- **`pull_request` 事件**：
  - 仅处理 `action === "opened"` 或 `"synchronize"`。
  - 从 `payload.pull_request.head` 取 `owner`、`repo`、`ref`，用 `getFileContent` 拉取该分支的 `README.md`（超过约 30000 字符会截断）。
  - 拼接固定文案（如 "PR created. Bot is ready." / "New commit(s) pushed to this PR."）与 README 预览块，通过 `pull_request.comments_url` 以 Installation Token 发一条 PR 评论。

---

## 五、前端说明

### 5.1 安装页（`frontend/index.html`）

- 展示 App 名称与简短说明，一个 CTA：「Open & Install on GitHub」。
- 点击后请求后端 `API_BASE + "/github/install-url"`（当前硬编码为 ngrok 地址），拿到 `url` 后 `window.open(data.url)` 打开 GitHub 安装页。
- 前端需与后端同源或后端已配置 CORS；若后端经 ngrok 暴露，请求头带 `Ngrok-Skip-Browser-Warning: 1` 避免 ngrok 告警页。

### 5.2 回调页（`frontend/public/github-callback.html`）

- 用作 GitHub App 配置中的 **Callback URL**（建议部署到非 ngrok 的域名，如 Vercel/Netlify/GitHub Pages）。
- 打开时带 GitHub 重定向的 query（含 `installation_id`、`state`），页面请求 `BACKEND_URL + "/github/setup-callback" + qs`，将参数转发给后端完成「installation_id + state → token」的绑定。
- 成功后可 `postMessage` 通知 opener，并在一段时间后 `window.close()`。
- `BACKEND_URL` 需与当前实际后端地址一致（例如 ngrok URL 变更时需修改）。

---

## 六、数据流与端到端流程

1. **安装**  
   用户在前端点击安装 → 请求 `/github/install-url` → 后端生成 state，返回 GitHub 安装页 URL → 用户在 GitHub 选择仓库并安装 → GitHub 重定向到配置的 Callback URL（即 `github-callback.html`）并带上 `installation_id` 和 `state`。

2. **回调**  
   `github-callback.html` 请求 `/github/setup-callback?installation_id=xxx&state=xxx` → 后端 `setInstallationToken(id, state)` 写入并持久化 → 返回成功页，前端可关窗。

3. **Webhook**  
   GitHub 发送 `installation`（created/deleted）和 `pull_request`（opened/synchronize）到 `POST /webhook/github`。  
   - installation created：可能先于或晚于 setup-callback；若先回调则已有 token，再保存 payload 会保留 token 并更新 account/repos。  
   - pull_request：用 installation 换 token，拉取 PR 头分支的 README.md，再发 PR 评论。

4. **数据持久化**  
   所有安装与 token 的变更都会写回 `data/installations.json`，进程重启后通过 `loadFromFile()` 恢复。

---

## 七、环境与配置

### 7.1 环境变量（后端）

| 变量名 | 说明 | 默认值 |
|--------|------|--------|
| `GITHUB_APP_ID` | GitHub App 的 App ID | `2826162` |
| `GITHUB_APP_PRIVATE_KEY_PATH` | 私钥 PEM 文件路径 | 项目根目录 `2026githubapp.2026-02-08.private-key.pem` |

### 7.2 GitHub App 配置要点

- **Callback URL**：指向可公网访问的 `github-callback.html`（建议不用 ngrok 域名，避免每次换 URL 都要改 GitHub 配置）。
- **Webhook URL**：指向后端的 `https://your-host/webhook/github`（本地开发可用 ngrok 暴露 3000）。
- **Webhook 事件**：至少勾选 `Installation`、`Pull requests`。
- **权限**：需具备 Repository 的 Contents（Read）、Pull requests（Read & Write）等，以便读 README 和发评论。

### 7.3 前端需修改的地址

- `frontend/index.html` 内 `API_BASE`：当前为 ngrok 地址，部署时改为实际后端地址。
- `frontend/public/github-callback.html` 内 `BACKEND_URL`：同上，与后端一致。

---

## 八、运行与构建

### 后端

```bash
# 安装依赖
npm install

# 开发（监听并运行 TypeScript）
npm run dev

# 构建
npm run build

# 生产运行（需先 build）
npm start
```

默认监听 **3000** 端口。Webhook 若在本地调试，需用 ngrok 等将 3000 暴露为 HTTPS，并在 GitHub App 中填写该 Webhook URL。

### 前端

```bash
cd frontend
npm install
npm run dev    # 开发，如 http://localhost:5173
npm run build  # 输出到 dist/
npm run preview  # 预览构建结果
```

将 `dist/`（或包含 `github-callback.html` 的目录）部署到静态托管，并确保 Callback URL 与 `BACKEND_URL` 配置正确。

---

## 九、安全与注意事项

- **私钥**：`*.private-key.pem` 切勿提交到公开仓库，应加入 `.gitignore`，生产环境用环境变量或密钥管理服务。
- **State**：当前用随机 token 做 state，仅用于「安装回调时把 installation 与一次安装流程绑定」，未做 cryptographic signing；若需防篡改可改为签名 state。
- **Webhook 签名**：当前未校验 `X-Hub-Signature-256`，生产环境建议验证 GitHub Webhook 签名。
- **CORS**：`/github` 当前为 `*`，生产环境建议收紧为具体前端域名。
- **Token 存储**：token 存于本地 JSON 文件，仅适合演示/单机；多实例或生产建议使用数据库与加密存储。

---

## 十、扩展与二次开发建议

- 在 `handleGithubWebhook` 中增加更多事件类型（如 `issues`、`push`）。
- 对 PR 评论做去重或限频（例如同一 PR 同一 ref 只评论一次）。
- 将安装与 token 存到数据库（如 PostgreSQL），并加密 token。
- 增加健康检查接口（如 `GET /health`）和结构化日志，便于部署与排错。
- 前端将 `API_BASE` / `BACKEND_URL` 改为构建时环境变量，避免硬编码。

---

## 十一、文件索引速查

| 路径 | 职责 |
|------|------|
| `src/index.ts` | 服务入口、CORS、安装 URL、setup-callback、Webhook 路由 |
| `src/db/installation.ts` | 安装记录的 CRUD 与 JSON 持久化 |
| `src/github/jwt.ts` | GitHub App JWT 生成 |
| `src/github/installation.ts` | Installation Access Token 获取 |
| `src/github/contents.ts` | 仓库文件内容读取 |
| `src/webhook/github.ts` | installation / pull_request Webhook 逻辑与 PR 评论 |
| `data/installations.json` | 持久化存储（可编辑，注意备份） |
| `frontend/index.html` | 安装引导页与 install-url 请求 |
| `frontend/public/github-callback.html` | 安装完成回调页，请求 setup-callback |

以上即本仓库的完整说明，便于阅读、维护和在此基础上扩展功能。
