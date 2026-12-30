# BucketList 技术栈与架构说明

> 本文档说明当前项目的技术选型、Azure 架构、部署方式，以及把同一套方案复用到另一个 App 时需要保留和替换的部分。

## 1. 一句话总结

**React + Vite + TypeScript 单页应用 → Azure Static Web Apps（静态托管 + 身份认证 + 路由）→ SWA 托管的 Azure Functions（Node 22 API）→ Azure Blob Storage（私有 JSON 文档 + 自动备份）→ GitHub Actions 自动部署。**

只需要两个 Azure 资源：

1. **Azure Static Web App**：静态网站托管、登录认证、路由与安全规则
2. **Azure Storage Account**：私有 Blob 容器，保存用户数据和自动备份

Azure Functions 是 Static Web Apps 的**托管 API**（managed API），不需要单独创建 Function App。不需要数据库、服务器、Docker、Redis 或独立认证服务。

## 2. 整体架构

```text
浏览器
  │
  │  React SPA（Vite 构建）
  │  localStorage 本地优先保存
  │
  ├── 静态资源请求
  ▼
Azure Static Web Apps
  ├─ 托管 dist 静态文件
  ├─ 内置 Microsoft Entra ID 登录
  ├─ owner 角色与路由规则
  ├─ 401 / 403 自定义页面
  └─ /api/* → 托管 Azure Functions（Node 22）
                    │
                    │  @azure/storage-blob
                    ▼
              Azure Blob Storage
                └─ 私有容器
                     ├─ <prefix>/users/<sha256(userId)>/state.json
                     └─ <prefix>/backups/users/<sha256(userId)>/
                        state-<UTC时间>-<随机后缀>.json
```

核心特点：

- **静态前端**：部署简单，不需要服务器渲染。
- **认证在边缘完成**：浏览器不需要保存 Microsoft access token。
- **API 与网站同源**：前后端通过同一个域名访问，不需要配置 CORS。
- **JSON 文档存储**：适合个人/单用户、体量不大的结构化数据。
- **本地优先**：每次修改先写浏览器 `localStorage`，然后异步同步到云端。
- **覆盖前自动备份**：云端旧版本会保留在同一个私有容器的 `backups` 目录下。

## 3. 技术栈总览

| 关注点       | 选型                                     | 说明                                        |
| ------------ | ---------------------------------------- | ------------------------------------------- |
| 前端框架     | **React 18.3.1**                         | 函数组件 + Hooks                            |
| 前端语言     | **TypeScript 5.6+**                      | `strict: true`                              |
| 构建工具     | **Vite 5.4**                             | 开发服务器、HMR、生产构建输出 `dist/`       |
| 样式         | **Tailwind CSS 3.4**                     | Utility-first，PostCSS + Autoprefixer       |
| 图标         | `lucide-react`                           | 图标组件                                    |
| 插画         | 本地 SVG 文件                            | 存放于 `src/assets/`，完全离线可用          |
| 状态管理     | `useReducer` + Context                   | 没有 Redux、Zustand 等额外依赖              |
| 本地持久化   | `localStorage`                           | 保存完整 JSON 文档，带 schema 版本和迁移    |
| 云端同步     | SWA Functions API + Azure Blob Storage   | 整份文档同步 + ETag 并发控制                |
| API 运行时   | **Azure Functions v4 programming model** | **Node.js 22**，JavaScript/CommonJS         |
| API 存储 SDK | `@azure/storage-blob`                    | 读写 Blob、条件写入                         |
| 认证         | SWA 内置 Microsoft Entra ID              | SWA 边缘处理登录，不保存 token              |
| 托管         | Azure Static Web Apps                    | 静态资源 + 托管 API + 路由                  |
| 部署         | GitHub Actions                           | `Azure/static-web-apps-deploy@v1`           |
| 测试         | Vitest + React Testing Library           | 前端组件、状态、存储、同步、API helper      |
| 代码规范     | ESLint 9 + Prettier 3                    | TypeScript ESLint、React Hooks/Refresh 插件 |
| 本地云端模拟 | Azurite + Functions Core Tools + Vite    | `npm run dev:full` 一键启动                 |
| 包管理       | npm                                      | 根目录和 `api/` 各有一个 `package.json`     |

## 4. 前端

### 4.1 核心依赖

配置文件见 [`package.json`](./package.json)。

**运行时直接依赖只有 3 个：**

```json
"dependencies": {
  "lucide-react": "^0.469.0",
  "react": "^18.3.1",
  "react-dom": "^18.3.1"
}
```

其余都是开发、测试、构建和本地模拟工具：

| 类别       | 依赖                                                                                                                |
| ---------- | ------------------------------------------------------------------------------------------------------------------- |
| React/Vite | `react`、`react-dom`、`@vitejs/plugin-react`、`vite`                                                                |
| 语言/构建  | `typescript`、`postcss`、`autoprefixer`                                                                             |
| 样式       | `tailwindcss`                                                                                                       |
| 测试       | `vitest`、`jsdom`、`@testing-library/react`、`@testing-library/jest-dom`、`@testing-library/user-event`             |
| 代码规范   | `eslint`、`@eslint/js`、`typescript-eslint`、`eslint-plugin-react-hooks`、`eslint-plugin-react-refresh`、`prettier` |
| 本地模拟   | `azurite`、`@azure/static-web-apps-cli`、`concurrently`                                                             |

### 4.2 状态管理与视图切换

- 状态层使用 `useReducer` + React Context，没有引入 Redux、Zustand 或 React Query。
- 当前项目**没有前端路由库**，通过 `selectedListId` 状态在「总览」和「列表详情」两个视图之间切换。
- 业务状态集中在 reducer 中，选择器负责计算派生数据，例如每个列表的进度。
- 这个方案适合视图数量不多、URL 不复杂的应用；如果新 App 需要深链接、多个页面或浏览器前进/后退，可以再引入 React Router，其他层不需要改变。

### 4.3 样式与视觉资源

- Tailwind CSS 使用 `class` 暗色模式。
- 颜色通过 CSS 变量定义（`--paper`、`--ink`、`--accent` 等），Tailwind 主题再映射到这些变量。
- 当前项目支持四套配色：terracotta、indigo、plum、pine，各有浅色和深色变体。
- 图标使用 `lucide-react`。
- 页面和封面的插画都是本地 SVG，放在 `src/assets/`，构建时打包，不依赖外部图片服务。
- 字体使用系统字体栈：`Inter` / `Segoe UI` / `PingFang SC` / `Microsoft YaHei`，衬线字体使用 `Iowan Old Style` / `Palatino` / `Georgia` / `Noto Serif SC` 等。

### 4.4 国际化

- 没有引入 i18next 或其他 i18n 库。
- 使用一个强类型字典 `src/i18n/translations.ts` 加上 `useI18n()`。
- 首次访问时根据浏览器语言自动检测中文/英文，之后保存到用户状态中。
- 日期使用浏览器原生 `Intl.DateTimeFormat`。
- 所有界面文案、校验信息、日期格式、无障碍标签都跟随当前语言。

### 4.5 本地持久化

浏览器中主要使用两个 `localStorage` key：

```text
bucketlist:state    用户完整数据（带 version 字段）
bucketlist:sync     上次同步的 ETag 和内容 hash
```

- 每次修改立即写入 `bucketlist:state`。
- 刷新页面后从本地恢复。
- 支持旧版本数据迁移（v1/v2/v3 → v4）。
- 提供 JSON 导出/导入功能，作为手工备份和数据迁移方式。
- 会尝试调用 `navigator.storage.persist()`，请求浏览器保护存储。
- 保存失败时界面会显示警告，提醒用户导出备份。

### 4.6 PWA 和主屏幕图标

- 提供 `public/manifest.webmanifest`。
- 提供 192×192、512×512 的应用图标和 180×180 的 Apple touch icon。
- 提供 `favicon.ico`、`favicon-32x32.png` 和 SVG 图标。
- `index.html` 中包含 iOS/PWA 相关的 meta 标签。
- 当前没有使用 Workbox，也没有实现离线 Service Worker；PWA 部分主要用于「添加到主屏幕」的图标和独立窗口显示。

### 4.7 测试和代码规范

- **Vitest 2**：前端单元测试和 API helper 测试。
- **React Testing Library + user-event + jest-dom**：组件交互测试。
- **jsdom**：前端测试环境。
- **Node 环境**：API helper 测试通过 `// @vitest-environment node` 指定。
- 当前项目截至本文档编写时共有 **147 个测试**，`npm test` 全部通过；数量会随代码变化。
- ESLint 使用 v9 flat config，包含 TypeScript、React Hooks 和 React Refresh 插件。
- 使用 Prettier 统一格式。

### 4.8 前端目录

```text
src/
  components/    页面组件、对话框、同步状态、图标等
  hooks/         useBucketList、useCloudSync、useStaticWebAuth 等
  store/         reducer、selectors、localStorage 持久化、同步策略
  i18n/          中英文词典和语言检测
  constants/     封面、优先级等常量
  utils/         日期、URL、进度计算
  assets/        hero.svg、封面 SVG
```

## 5. Azure Functions API

API 项目位于 [`api/`](./api)，有独立的 [`api/package.json`](./api/package.json)。

### 5.1 运行时

- **Node.js 22**
- **Azure Functions v4 programming model**
- JavaScript，CommonJS 模块
- 根目录前端项目使用 ESM/TypeScript，API 使用 CommonJS/JavaScript，这是当前仓库的双 `package.json` 结构

运行时依赖：

```json
"dependencies": {
  "@azure/functions": "^4.0.0",
  "@azure/storage-blob": "^12.0.0"
}
```

没有 Express、Fastify、ORM 或数据库驱动。

### 5.2 API 行为

当前只暴露一个逻辑资源：

```text
GET /api/state    读取当前用户文档
PUT /api/state    写入当前用户文档
```

- `GET` 返回 `{ state, etag, updatedAt }`；没有文档时 `state` 和 `etag` 为 `null`。
- `PUT` 接收 `{ state, etag }`，返回 `{ etag, updatedAt }`。
- ETag 不匹配返回 `409`，响应中包含云端最新副本。
- 无效 payload 返回 `400`。
- 非授权用户返回 `401` / `403`。
- 文档超过 1 MB 返回 `413`。
- 写响应带 `Cache-Control: no-store`。
- 写入为条件写入：
  - 更新：`If-Match`
  - 创建：`If-None-Match: *`

入口文件是 [`api/src/functions/state.js`](./api/src/functions/state.js)。

### 5.3 身份与授权

Static Web Apps 会在用户登录后向 Function 请求注入请求头：

```text
x-ms-client-principal
```

它是一个 Base64 编码的 JSON，包含 `userId`、`userDetails`、`userRoles` 等字段。每次请求 API 都会：

1. 解析这个请求头；
2. 检查用户是否有 `owner` 角色；
3. 对 `userId` 计算 SHA-256；
4. 用哈希生成 Blob 路径。

前端不发送用户 ID，也不能通过传入别的 userId 访问别人的 Blob。

> **安全边界**：`x-ms-client-principal` 不是签名的 Bearer token，它的安全性依赖「Function 只能通过 Static Web Apps 暴露」。
>
> 当前 Functions 配置使用 `authLevel: "anonymous"`，因为 SWA 已经在边缘完成认证。不要把这套 Function 单独部署成公开可访问的独立 Function App；如果未来改成独立 Functions App，需要额外启用认证、网络限制，并确保外部传入的同名请求头不会绕过 SWA。

### 5.4 服务端环境变量

| 变量                            | 用途                                | 示例                        |
| ------------------------------- | ----------------------------------- | --------------------------- |
| `BUCKETLIST_STORAGE_CONNECTION` | Blob Storage 连接字符串，服务端机密 | Azure Storage → Access keys |
| `BUCKETLIST_STORAGE_CONTAINER`  | 容器名，可选                        | `bucketlist`                |
| `BUCKETLIST_STORAGE_PREFIX`     | Blob 路径前缀，可选                 | `prod`                      |
| `BUCKETLIST_DEV_AUTH_BYPASS`    | 仅本地开发使用，Azure 环境不会生效  | `true`                      |

本地开发还需要：

```text
FUNCTIONS_WORKER_RUNTIME=node
AzureWebJobsStorage=UseDevelopmentStorage=true
```

本地配置模板见 [`api/local.settings.sample.json`](./api/local.settings.sample.json)。真正的 `api/local.settings.json` 已被 gitignore。

`BUCKETLIST_DEV_AUTH_BYPASS` 有环境判断保护，只在本地开发环境生效，在 Azure 上即使误配置也不会绕过认证。

### 5.5 API 目录

```text
api/
  host.json
  package.json
  local.settings.sample.json
  src/
    functions/
      state.js          GET / PUT /api/state
    lib/
      auth.js           解析 SWA 身份，检查 owner
      paths.js          容器、前缀、用户哈希、Blob 路径
      store.js          Blob 读写、ETag、自动备份
      validate.js       服务端校验完整 JSON schema
  test/
    helpers.test.mjs
```

## 6. Azure 服务层

### 6.1 Azure Static Web Apps

负责：

- 托管 Vite 构建产物 `dist/`
- 内置登录提供商：Microsoft Entra ID
- 自定义角色：`owner`
- 路由访问控制
- 401 / 403 自定义响应
- 安全响应头
- 托管 Functions API
- GitHub Pull Request 预览环境

配置文件是 [`public/staticwebapp.config.json`](./public/staticwebapp.config.json)，打包时会复制到 `dist/`。

当前路由策略：

```text
/auth/*                    → anonymous
/.auth/*                   → anonymous
/manifest.webmanifest      → anonymous
/icons/*                   → anonymous
/apple-touch-icon.png      → anonymous
/favicon.ico               → anonymous
/favicon-32x32.png         → anonymous
/*                         → owner
```

401 重定向到 `/auth/login.html`，403 重写到 `/auth/unauthorized.html`。

为了只启用 Microsoft 登录，其他内置提供商被显式关闭：

```json
{ "route": "/.auth/login/github", "statusCode": 404 }
{ "route": "/.auth/login/google", "statusCode": 404 }
{ "route": "/.auth/login/facebook", "statusCode": 404 }
{ "route": "/.auth/login/twitter", "statusCode": 404 }
{ "route": "/.auth/login/x", "statusCode": 404 }
```

只保留：

```text
/.auth/login/aad
```

当前全局安全响应头：

```text
X-Content-Type-Options: nosniff
X-Frame-Options: DENY
Referrer-Policy: strict-origin-when-cross-origin
```

当前项目还没有配置 Content-Security-Policy，新项目可以按实际资源来源补充。

`/auth/login.html` 和 `/auth/unauthorized.html` 是独立静态页面，包含品牌 UI、语言判断和登录/退出链接，不依赖 React 应用。

`public/` 下的认证资源：

```text
public/auth/
  login.html
  unauthorized.html
  auth.css
  theme.js
```

### 6.2 Azure Functions

当前不是单独创建的 Function App，而是 SWA 的 managed API：

- GitHub Actions 中设置 `api_location: "api"`
- `staticwebapp.config.json` 中设置 `platform.apiRuntime: "node:22"`
- 部署后网站和 API 使用同一个域名：

```text
https://your-app.azurestaticapps.net/
https://your-app.azurestaticapps.net/api/state
```

### 6.3 Azure Blob Storage

只需要一个私有容器，默认名称是 `bucketlist`。

推荐配置：

- Standard 存储账户
- LRS 冗余
- HTTPS only
- TLS 1.2+
- 禁止公共 Blob 访问
- 容器保持 private

保存两类文件：

```text
prod/users/<sha256(userId)>/state.json
prod/backups/users/<sha256(userId)>/state-2026-12-30T22-12-10-098Z-ad90b422.json
```

主文档路径：

```text
<prefix>/users/<sha256(userId)>/state.json
```

备份路径：

```text
<prefix>/backups/users/<sha256(userId)>/state-<UTC时间>-<8位随机hex>.json
```

写入顺序：

1. 读取当前 Blob；
2. 检查客户端传入的 ETag；
3. 比较规范化 JSON 是否真的发生变化；
4. 如果旧文档存在且内容变化，先把旧文档上传到 `backups/`；
5. 再用条件写入覆盖 `state.json`。

规则：

- 第一次创建不生成备份。
- 内容完全相同的重复写入不生成备份。
- ETag 过期会在备份和写入之前返回冲突。
- 备份上传失败时不会覆盖主文档。
- 如果备份成功但主文档写入失败，可能多保留一份有效备份。
- 备份文件是完整 JSON，使用 `application/json; charset=utf-8`。
- 备份目前不会自动清理，可以通过 Blob Storage 生命周期规则或手动删除处理。
- 当前没有专门的恢复界面；可以下载备份后使用应用的 **Import backup** 导入，或替换 Blob 并清理对应浏览器的本地数据。

### 6.4 GitHub Actions

部署文件是 [`azure-static-web-apps-wonderful-hill-02aaceb10.yml`](./.github/workflows/azure-static-web-apps-wonderful-hill-02aaceb10.yml)。

核心配置：

```yaml
app_location: "/"
api_location: "api"
output_location: "dist"
```

推送 `main` 后：

1. 检出代码
2. 安装前端依赖并构建 `dist`
3. 安装 `api` 依赖
4. 上传静态资源和 Functions
5. 部署到 Static Web Apps

部署令牌保存在 GitHub Secrets 中：

```text
AZURE_STATIC_WEB_APPS_API_TOKEN_...
```

Pull Request 也会创建预览环境，关闭 PR 时清理对应环境。

## 7. 认证与权限模型

```text
用户打开网站
    │
    ▼
SWA 检测到没有 owner 权限
    │
    ▼
跳转到 /auth/login.html
    │
    ▼
用户点击「使用 Microsoft 账户登录」
    │
    ▼
/.auth/login/aad?post_login_redirect_uri=/
    │
    ▼
Microsoft Entra ID 完成登录
    │
    ▼
SWA 检查角色
    ├─ owner      → 进入应用
    └─ 非 owner   → /auth/unauthorized.html
```

关键点：

- 任何 Microsoft 账号都可以完成认证。
- 但只有通过 SWA Portal 的 **Role Management → Invite** 被授予 `owner` 的账号能进入应用。
- 前端只读取 `/.auth/me` 里的身份信息，拿不到 Microsoft access token。
- 登录会话由 SWA 的 HttpOnly Cookie 管理。
- API 内部再次校验 `owner`，形成双层保护。
- 这比「只靠前端隐藏页面」安全，但 XSS 仍然可以借用当前登录态调用 API，因此新应用建议增加 CSP，并避免不安全 HTML 注入。
- 个人项目通常 SWA Free 计划即可满足当前配置；如果需要在身份提供商层面限制单个 Entra 租户，或使用自定义 Entra ID 注册，需要评估 SWA Standard 计划。

如果新应用是多人版本，可以把路由改成：

```text
/* → authenticated
```

然后每个用户都根据 `principal.userId` 写入自己的 Blob 路径：

```text
<prefix>/users/<sha256(userId)>/state.json
```

这样仍然不需要数据库和自建登录系统。但如果需要共享数据、用户资料表、复杂权限、公开注册或大量用户管理，就需要重新设计角色和用户数据层。

## 8. 数据模型与同步

### 8.1 本地优先

每次用户修改先写入浏览器：

```text
localStorage["bucketlist:state"]
```

- 离线也能继续使用。
- 刷新页面数据还在。
- 支持 `version: 4` 和旧版本数据迁移。
- 提供 JSON 导出/导入手工备份。

云端只作为第二层：

```text
localStorage
    │
    │ 1 秒左右 debounce
    ▼
PUT /api/state
    │
    ▼
Azure Blob Storage
```

当前示例文档结构：

```json
{
  "version": 4,
  "lists": [],
  "items": [],
  "theme": "light",
  "palette": "terracotta",
  "language": "en"
}
```

新应用应保留 `version` 字段，并根据自己的领域定义文档结构。

### 8.2 同步元数据

浏览器里还保存：

```text
localStorage["bucketlist:sync"] = {
  etag: "...",
  hash: "..."
}
```

- `etag`：上次成功同步时云端 Blob 的 ETag。
- `hash`：上次成功同步时本地文档的规范化 JSON 哈希。

启动时：

1. 读取本地文档和同步元数据；
2. `GET /api/state`；
3. 比较本地/云端内容和 ETag；
4. 自动选择：已同步、上传本地、采用云端，或者打开冲突对话框。

同步状态会显示在界面上：`checking`、`saving`、`synced`、`local only`、`offline`、`conflict`、`error`。本地修改发生后会立即显示「Saving…」，只有云端写入成功后才显示「Synced」。

### 8.3 冲突处理

冲突时不会自动合并，而是让用户选择：

- **Use cloud data**：使用云端；
- **Overwrite cloud with this browser**：用本机覆盖云端。

这是一个**整份文档同步**模型，不是实时协作，不是 CRDT，也不会逐条合并。适合个人多设备使用，不适合多人实时协作。

### 8.4 并发保护

Blob 写入使用 ETag：

- 更新：`If-Match: <etag>`
- 创建：`If-None-Match: *`

如果另一个设备先更新了云端，旧 ETag 的写入会失败，API 返回 `409`，前端显示冲突对话框。

### 8.5 适用边界

- 一个用户一份 JSON 文档。
- 单文档大小限制 1 MB。
- 当前是单 owner 模式，不是多用户共享空间。
- 同步是「整份文档快照」，不是实时同步。
- 新设备/新浏览器第一次打开时会读取云端副本。
- 其他设备的修改在下一次启动、重新联网、页面重新可见或重新推送时发现，没有推送通道。
- 如果需要复杂查询、共享协作或多个数据集合，建议保留前端、SWA、Functions 和认证层，把数据层换成数据库。

## 9. 本地开发

### 9.1 环境要求

- Node.js 22（与 SWA API 运行时匹配）
- npm
- Git
- Azure Functions Core Tools（提供 `func` 命令）
- Azurite：已放在前端 devDependencies 中
- SWA CLI：已放在前端 devDependencies 中，可选

### 9.2 启动

首次：

```powershell
npm install
npm install --prefix api
Copy-Item api\local.settings.sample.json api\local.settings.json
```

只跑前端：

```powershell
npm run dev
```

这是纯本地模式：

- 不登录
- 不调用 API
- 不连接 Azure
- 数据只写 `localStorage`

跑完整本地云端栈：

```powershell
npm run dev:full
```

该命令会并行启动：

```text
Azurite        127.0.0.1:10000
Functions API  127.0.0.1:7071
Vite           127.0.0.1:5173
```

Vite 通过代理把 `/api` 转发到 `127.0.0.1:7071`。

本地环境使用：

```text
容器：bucketlist-dev
前缀：dev
存储：UseDevelopmentStorage=true
认证：BUCKETLIST_DEV_AUTH_BYPASS=true
```

生产环境使用：

```text
容器：bucketlist
前缀：prod
存储：真实 Azure Storage 连接字符串
认证：真实 SWA owner 身份
```

本地和生产的数据完全隔离。

### 9.3 测试和构建

```powershell
npm test            # Vitest，前端 + API helper 测试
npm run lint        # ESLint
npm run build       # tsc --noEmit + vite build
npm run preview     # 预览生产构建
```

## 10. 部署步骤

1. 创建 GitHub 仓库。
2. 创建 **Azure Static Web App**，连接 GitHub 仓库。
3. 设置：
   - App location：`/`
   - API location：`api`
   - Output location：`dist`
4. 创建 **Storage Account** 和私有容器。
5. 在 Static Web App → Environment variables 中添加：
   - `BUCKETLIST_STORAGE_CONNECTION`
   - `BUCKETLIST_STORAGE_CONTAINER`（可选）
   - `BUCKETLIST_STORAGE_PREFIX`（可选）
6. 推送 `main`，GitHub Actions 自动构建并部署。
7. 打开网站，使用 Microsoft 账号登录；在 SWA **Role Management** 中邀请该账号，角色设为 `owner`。
8. 验证：
   - 未登录访问 `/` → 跳转登录页
   - 普通 Microsoft 账号登录 → 显示无权访问页
   - owner 登录 → 进入应用
   - 修改数据 → 页面显示同步状态
   - Azure Storage 中出现 `prod/users/.../state.json`
   - 再次修改 → 出现 `prod/backups/.../state-<时间>.json`

## 11. 复用到另一个 App

### 11.1 可以直接复用

- React + Vite + TypeScript + Tailwind 前端骨架。
- `localStorage` 本地优先持久化模式。
- 带版本号的数据迁移。
- Azure Functions v4 项目结构。
- SWA 托管 API 配置。
- `staticwebapp.config.json` 的登录页、无权页和角色规则。
- `x-ms-client-principal` 身份解析。
- SHA-256 用户路径隔离。
- ETag 并发控制。
- Blob 写入前自动备份。
- Vitest + React Testing Library 测试配置。
- GitHub Actions 自动部署流程。

### 11.2 需要按新应用修改

- 数据模型和 schema。
- API 路由，例如从 `/api/state` 改为 `/api/projects`。
- Blob 路径前缀。
- 环境变量名前缀，例如把 `BUCKETLIST_` 改成 `MYAPP_`。
- 页面、组件、颜色、图标和插画。
- 同步冲突文案。
- 是否需要多用户权限。
- 是否需要分享、协作、搜索、后台任务或大文件上传。
- 是否需要数据库代替单 JSON 文档。

### 11.3 什么时候需要换存储层

| 需求                       | 建议                                                      |
| -------------------------- | --------------------------------------------------------- |
| 数据量很大或增长不可控     | Azure Cosmos DB / Azure SQL / Table Storage               |
| 多用户共享同一份数据       | 数据库 + 权限模型                                         |
| 需要服务端查询、筛选、排序 | 数据库                                                    |
| 需要实时协作               | SignalR / Azure Cosmos DB 等实时方案                      |
| 需要后台任务               | Azure Queue Storage / Service Bus / Durable Functions     |
| 需要大文件或媒体上传       | Blob Storage 文件 + 数据库元数据，或 SAS 直传             |
| 需要公网 SEO 页面          | 可考虑 Next.js/其他 SSR 方案；Vite SPA 更适合登录后的应用 |
| 需要租户级登录限制         | SWA Standard + 自定义 Entra ID 配置                       |

如果新 App 仍然是**个人/单用户、数据规模不大、以 JSON 文档为中心、希望低成本且无需管理服务器**，那这套技术栈可以直接作为模板使用。

### 11.4 新项目快速清单

- [ ] 创建 Azure Static Web App，连接 GitHub 仓库。
- [ ] 创建 Storage Account，保持私有容器。
- [ ] 在 SWA 配置 `BUCKETLIST_STORAGE_CONNECTION` 等环境变量。
- [ ] 复制根目录前端骨架、`staticwebapp.config.json` 和 `public/auth/` 页面。
- [ ] 复制 `api/` 的函数、鉴权、路径、校验和存储逻辑。
- [ ] 替换数据模型、API 路由和 Blob 路径前缀。
- [ ] 在本地复制 `api/local.settings.sample.json` 为 `api/local.settings.json`。
- [ ] 用 Azurite + Functions Core Tools + Vite 验证本地同步。
- [ ] 配置 GitHub Actions，并推送 `main`。
- [ ] 在 SWA Role Management 中邀请 `owner`，验证登录、无权限页和云端同步。

## 12. 当前项目没有包含的内容

- 没有数据库（Azure SQL、Cosmos DB 等）。
- 没有 Redis、消息队列、后台 Worker。
- 没有单独部署的 Function App。
- 没有 Docker / Kubernetes。
- 没有 Express 或其他 Node Web 框架。
- 没有第三方登录服务或自建 token 服务。
- 没有 SSR 框架。
- 没有前端路由库。
- 没有 UI 组件库。
- 没有前端状态管理库。
- 没有离线 Service Worker / Workbox。

这些不是限制，而是当前架构刻意保持的最小集合：对于单人使用、数据量不大、以本地优先为主的工具类应用，已经足够。

## 13. 参考文件

- 完整设计文档：[`design.md`](./design.md)
- 项目说明：[`README.md`](./README.md)
- 前端依赖与脚本：[`package.json`](./package.json)
- API 依赖：[`api/package.json`](./api/package.json)
- SWA 路由与认证配置：[`public/staticwebapp.config.json`](./public/staticwebapp.config.json)
- GitHub Actions 部署：[`.github/workflows/azure-static-web-apps-wonderful-hill-02aaceb10.yml`](./.github/workflows/azure-static-web-apps-wonderful-hill-02aaceb10.yml)
- API 入口：[`api/src/functions/state.js`](./api/src/functions/state.js)
- Blob 读写与备份：[`api/src/lib/store.js`](./api/src/lib/store.js)
- 前端同步逻辑：[`src/hooks/useCloudSync.ts`](./src/hooks/useCloudSync.ts)
- 本地配置模板：[`api/local.settings.sample.json`](./api/local.settings.sample.json)
