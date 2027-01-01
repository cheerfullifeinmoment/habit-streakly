# Streakly · 打卡

> 把坚持，盖成一串印章。  
> Small habits, visible streaks.

Streakly 是一款个人自用的习惯打卡 Web App：把想坚持的小事放进来，每天打开一眼就知道该做什么，点一下留下一个印章，连续完成的周期串成 streak。

产品与体验设计见 [design.md](./design.md)，沿用的技术方案见 [TECH_STACK.md](./TECH_STACK.md)。

## 界面预览

![今天页（中文 · 浅色）](./docs/screenshots/today-zh-light.png)

![习惯详情（中文 · 浅色）](./docs/screenshots/detail-zh-light.png)

![今天页（English · Dark）](./docs/screenshots/today-en-dark.png)

## 功能

- 新建、编辑习惯：每天、每周 N 次（1–7）、每隔 N 天（2–90）三种周期；可选备注（最多 500 字符）、37 个图标与 12 个低饱和色；新建时可选今天或未来开始日期，未开始的习惯进入“即将开始”。
- 今天页：顶部“今日进度”卡片（完成数、百分比、进度条、本地 SVG 插画）；“我的习惯”下可切换今天 / 全部习惯 / 已归档；待打卡 / 今日已打卡 / 本周期已完成三组互斥，未来习惯单独归入“即将开始”；每张卡片显示火焰连续天数、近 14 天圆点轨迹（实心 = 已打卡，空心 = 未打卡）、养成指数与历史按钮；一键打卡、190ms 盖章动效、5 秒撤销。
- 习惯详情：当前连续、最长连续、累计完成周期；习惯养成指数（最近加权稳定度）与周期达成率；当前周期卡片；备注；周期记录（最近 12 期，可加载更早）。
- 补记与更正：点击周期打开日期弹层，增删历史打卡立即生效并重算连续记录，带 5 秒撤销。
- 归档只读且不可恢复；永久删除使用大号醒目警告弹层二次确认，并连同全部打卡记录移除。
- 中 / 英文、浅色 / 深色 / 跟随系统、7 套颜色主题（朱砂、靛青、松墨、梅笺、赭石、墨蓝、胭脂，各有浅色与深色）；状态不只依赖颜色，键盘可完成全部操作。
- 中文界面品牌字标显示“打卡”，英文界面显示“Streakly”。
- 中文主界面标语：“不必声势浩大，只要每天盖下一枚印章。”；英文：Small habits, stamped one day at a time.
- 本地优先 `localStorage` + Azure Static Web Apps / Functions / Blob 整份文档同步；ETag 冲突选择不自动合并。
- JSON 导出 / 导入（`streakly-backup-YYYY-MM-DD.json`），版本不兼容或无效文件不会改动现有数据。
- SWA 单 owner 访问控制、PWA manifest 与本地主屏幕图标、最小化 CSP、自动部署工作流。

## 本地开发

环境要求：Node.js 22+、npm、Git；完整本地云端栈还需要 Azure Functions Core Tools（`func`）与 Azurite（已包含在 devDependencies 中）。

```powershell
npm install
npm install --prefix api
Copy-Item api\local.settings.sample.json api\local.settings.json
```

只跑前端（纯本地模式，不登录、不调用 API、数据只写 `localStorage`）：

```powershell
npm run dev
```

跑完整本地云端栈（Azurite `127.0.0.1:10000` + Functions API `127.0.0.1:7071` + Vite `127.0.0.1:5173`）：

```powershell
npm run dev:full
```

Vite 会把 `/api` 代理到 Functions API。本地容器为 `habit-streakly-dev`，前缀 `dev`，与生产数据完全隔离。

### 常用脚本

```powershell
npm test            # Vitest：domain / store / 组件 / 导入校验 / 同步决策 / API helper
npm run lint        # ESLint 9
npm run build       # tsc --noEmit + vite build，输出 dist/
npm run preview     # 预览生产构建
```

## 数据与规则

本地存储键：

```text
habit-streakly:state   完整数据文档（version: 1）
habit-streakly:sync    上次成功同步的 ETag 与内容 hash
```

文档结构（周期、状态、连续值、累计数全部实时推导，不写盘）：

```json
{
  "version": 1,
  "habits": [
    {
      "id": "9f1c...",
      "name": "阅读 20 分钟",
      "icon": "book-open",
      "color": "persimmon",
      "schedule": { "type": "daily" },
      "startDate": "2026-12-30",
      "status": "active",
      "createdAt": "2026-12-30T23:10:00.000Z"
    }
  ],
  "checkIns": [
    {
      "id": "c2a7...",
      "habitId": "9f1c...",
      "date": "2026-12-30",
      "createdAt": "2026-12-30T23:11:00.000Z"
    }
  ],
  "settings": { "language": "zh", "theme": "system" }
}
```

规则要点（详见 design.md §3）：

- 日期一律是本地日历日 `YYYY-MM-DD`；一周固定周一至周日。
- 新建习惯时可选择今天或未来的开始日期（不能早于今天）；编辑时可修改开始日期，有打卡记录时不能晚于最早打卡日期，没有打卡记录时可设为任意有效日期；开始日未到的习惯进入“即将开始”，到期后自动进入今天页；开始日前不能打卡或归档。
- 每周习惯首期从开始日到当周周日，目标为 `min(N, 可用天数)`；之后每个整周目标为 N。
- 自定义间隔以开始日为锚点每 N 天一期，与“距上次打卡 N 天”无关。
- 当前周期未达标不打断已有连续记录，也不计入；周期结束后仍未达标才中断。
- 有任意打卡记录后周期类型与参数锁定；名称、图标、颜色仍可编辑。
- 归档后只读：归档日之前已结束的周期照常判定，包含归档日的周期只有已达标才计入，否则忽略且不算失败；之后不再变化。
- 同一习惯同一日期最多一条打卡；已达标的周期不再接受新打卡。
- 页面跨过本地零点、从后台回到前台或切换时区后会自动按新的本地日期刷新“今天”和所属周期。

## 云端 API 与认证

API 只有两个逻辑端点（`/api/state` 与 Functions 同名函数）：

```text
GET /api/state  → { state, etag, updatedAt }（无文档时 state/etag 为 null）
PUT /api/state  ← { state, etag } → { etag, updatedAt }
```

- 条件写入：更新用 `If-Match`，创建用 `If-None-Match: *`；过期 ETag 返回 `409` 并附带云端最新副本。
- 覆盖前自动把旧文档备份到 `backups/users/<sha256(userId)>/state-<UTC>-<随机后缀>.json`。
- 文档超过 1 MB 返回 `413`；无效 payload 返回 `400`。
- 服务端校验结构、枚举、范围、引用关系与唯一性；前端再校验未来日期、已归档、已达标等本地业务规则。
- 身份来自 SWA 注入的 `x-ms-client-principal`，只允许 `owner` 角色；前端不保存 token。

服务端环境变量：

| 变量 | 用途 | 默认 / 示例 |
| --- | --- | --- |
| `HABIT_STREAKLY_STORAGE_CONNECTION` | Blob Storage 连接字符串（机密） | `UseDevelopmentStorage=true`（本地） |
| `HABIT_STREAKLY_STORAGE_CONTAINER` | 私有容器名 | `habit-streakly`（生产）/ `habit-streakly-dev`（本地） |
| `HABIT_STREAKLY_STORAGE_PREFIX` | Blob 路径前缀 | `prod` / `dev` |
| `HABIT_STREAKLY_DEV_AUTH_BYPASS` | 仅本地开发绕过认证；Azure 上不生效 | `true` |

Blob 路径保持：

```text
<prefix>/users/<sha256(userId)>/state.json
<prefix>/backups/users/<sha256(userId)>/state-<UTC时间>-<随机后缀>.json
```

SWA 配置在 `public/staticwebapp.config.json`：`/` 仅 `owner` 可访问；`/auth/*`、manifest、图标匿名可读；关闭非 Microsoft 登录；401 跳转登录页，403 显示无权页；附带最小化 CSP 与安全响应头。

## 部署到 Azure

> 部署由 GitHub Actions 直接发布到 Azure，本地不需要登录 Azure。首次创建资源通过 Azure Portal 手工完成，完整步骤见 [docs/DEPLOY.md](./docs/DEPLOY.md)。

1. 创建 **Azure Static Web App** 并连接 GitHub 仓库（App location `/`，API location `api`，Output location `dist`）。
2. 创建 **Storage Account**（Standard / LRS / HTTPS only / TLS 1.2+ / 禁止公共访问）与私有容器，例如 `habit-streakly`。
3. 在 SWA → Environment variables 添加 `HABIT_STREAKLY_STORAGE_CONNECTION`，可选 `HABIT_STREAKLY_STORAGE_CONTAINER`、`HABIT_STREAKLY_STORAGE_PREFIX=prod`。
4. 在 GitHub Secrets 配置 `AZURE_STATIC_WEB_APPS_API_TOKEN`（工作流 `.github/workflows/azure-static-web-apps.yml` 使用该名称）。
5. 推送 `main` 自动部署；在 SWA → Role Management 中邀请使用者的 Microsoft 账户并分配 `owner` 角色。
6. 验证：未登录跳转登录页、非 owner 看到无权限页、owner 修改数据后状态显示“已同步”，Blob 出现 `prod/users/.../state.json`，再次修改出现 `prod/backups/.../state-<时间>.json`。

生产环境设置中显示“退出登录”（跳转 `/.auth/logout` 后回到登录页）；纯本地开发模式隐藏。

## 目录

```text
src/
  domain/        日期、周期切分、状态与连续推导、打卡约束、文档校验（纯函数）
  store/         reducer、选择器、localStorage、导入导出、同步决策
  hooks/         useHabits、useCloudSync、useCheckInActions、useToday、useTheme、useStaticWebAuth
  components/    TodayView、HabitCard、HabitDialog、HabitDetail、StampWall、PeriodPopover、Settings、Sheet、ToastProvider
  i18n/          zh / en 强类型词典与语言检测
  utils/         Intl 日期格式、图标与颜色注册表、导出文件
  assets/        本地 SVG 品牌印章与空白状态插画
  auth/          SWA 配置测试
api/             Azure Functions v4（Node 22, CommonJS）
public/          认证页、manifest、PWA 图标、SWA 配置
```

## 说明

- 本期不包含提醒通知、跳过 / 冻结 streak、自动补签、统计图表、取消归档、离线 Service Worker；PWA 仅用于添加到主屏幕与独立窗口。
- 这是单 owner 的整份文档快照同步，不是实时协作；冲突需选择保留云端或本机，不会自动合并。
- 浏览器无法写入 `localStorage` 时，页面顶部会醒目提示并提供“立即导出备份”按钮。
