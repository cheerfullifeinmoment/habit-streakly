# Streakly 部署指南（Azure Portal 手工版）

部署由 **GitHub Actions → Azure Static Web Apps** 自动完成；本地不需要登录 Azure，也不需要运行 Cloud Shell 脚本。

首次只在 Azure Portal 做三件事：

1. 创建 Storage Account 与私有容器
2. 创建 Static Web App 并关联 GitHub 仓库（Portal 会自动生成 GitHub Actions YAML 和部署 Secret）
3. 给 Static Web App 添加环境变量，并邀请 `owner`

## 一、创建 Storage Account

在 Azure Portal 打开资源组 `rg-habit-streakly` → **Create → Storage account**：

- **Resource group**：`rg-habit-streakly`
- **Storage account name**：全局唯一的小写字母/数字，3–24 位，例如 `streakly06a1b2c3`
- **Region**：与资源组一致即可
- **Performance**：Standard
- **Redundancy**：LRS
- **Require secure transfer for REST API operations**：Enabled
- **Minimum TLS version**：TLS 1.2
- **Allow Blob anonymous access**：Disabled

创建后进入该 Storage Account：

1. 打开 **Data storage → Containers → + Container**
   - Name：`habit-streakly`
   - Anonymous access level：**Private (no anonymous access)**
2. 打开 **Security + networking → Access keys → Show keys**，复制其中一个 **Connection string**（稍后填入 Static Web App 环境变量，不要提交到 Git）。

## 二、创建 Static Web App 并关联 GitHub

在资源组 `rg-habit-streakly` → **Create → Static Web App**：

- **Name**：例如 `habit-streakly`
- **Plan type**：Free
- **Region**：推荐 `West US 2`（或其他支持 Static Web Apps 的区域）
- **Deployment source**：**GitHub**
- 点击授权并登录 GitHub，然后选择：
  - Organization：`cheerfullifeinmoment`
  - Repository：`habit-streakly`
  - Branch：`main`
- **Build presets**：Custom
- **App location**：`/`
- **API location**：`api`
- **Output location**：`dist`

完成创建后，Azure 会向仓库提交一份自己的 workflow YAML（文件名通常是 `azure-static-web-apps-xxxx.yml`），并在 GitHub 仓库自动创建对应的 Actions Secret。仓库里已有的旧通用 workflow 已经删除，避免重复部署。

> 创建完成后告诉我，我会拉取最新代码、检查 Portal 生成的 YAML 的 app/api/output 路径是否正确，必要时修改并推送。

## 三、给 Static Web App 添加环境变量

打开刚创建的 Static Web App → **Settings → Environment variables**（不同 Portal 版本可能显示为 **Configuration → Application settings**）→ 添加：

| Name | Value |
| --- | --- |
| `HABIT_STREAKLY_STORAGE_CONNECTION` | 第一步复制的 Storage Account Connection string |
| `HABIT_STREAKLY_STORAGE_CONTAINER` | `habit-streakly` |
| `HABIT_STREAKLY_STORAGE_PREFIX` | `prod` |

不要添加 `HABIT_STREAKLY_DEV_AUTH_BYPASS`（它只用于本地开发，Azure 上也不会生效）。

保存后重新运行 GitHub Actions 工作流（或向 `main` 推送一个提交）让 API 使用新配置。

## 四、邀请 owner 账户

部署完成后打开 Static Web App → **Role management → Invite**：

- Role：`owner`
- Identity provider：Microsoft Entra ID（AAD）
- 输入要登录 Streakly 的 Microsoft 账户邮箱/用户详情

保存后打开 Static Web App 的 URL，使用该账户登录；若不是 owner，会显示无权访问页。

## 五、验证

1. 打开 Static Web App 的 **Overview → URL**，页面应显示 Streakly（中文界面字标为“打卡”）。
2. 新建习惯并打卡，顶部同步状态应变为“已同步”。
3. 在 Storage Account 的容器 `habit-streakly` 中应出现：
   - `prod/users/<sha256>/state.json`
4. 再次修改数据后会出现自动备份：
   - `prod/backups/users/<sha256>/state-<UTC时间>-<随机后缀>.json`

## 如果 Portal 没有自动生成 YAML

如果创建 Static Web App 时没有选择 GitHub，或者 Portal 没有提交 workflow，告诉我即可；我会按仓库实际情况添加部署 YAML，并指导你在 GitHub 里添加部署令牌 Secret：

- 在 Static Web App → **Overview → Manage deployment token** 复制令牌
- GitHub 仓库 → **Settings → Secrets and variables → Actions → New repository secret**
- Name 使用 YAML 中引用的 Secret 名称（默认 `AZURE_STATIC_WEB_APPS_API_TOKEN`）
