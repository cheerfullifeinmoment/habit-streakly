# Streakly 部署指南

部署由 **GitHub Actions → Azure Static Web Apps** 直接完成，本地开发机不需要登录 Azure，也不保存任何 Azure 凭据。

只有首次创建 Azure 资源（Storage Account、Static Web App、部署令牌）需要做一次，推荐在浏览器里的 **Azure Cloud Shell** 完成。

## 前置条件

- GitHub 仓库：`cheerfullifeinmoment/habit-streakly`，代码已推送到 `main`。
- Azure 资源组：`rg-habit-streakly`（已创建）。
- 一个用于登录 Streakly 的 Microsoft 账户（将被授予 `owner` 角色）。

## 第 1 步：在 Azure Cloud Shell 创建资源

打开 <https://shell.azure.com>，选择 **Bash**，运行：

```bash
git clone https://github.com/cheerfullifeinmoment/habit-streakly.git
cd habit-streakly
OWNER_EMAIL="你的Microsoft账户邮箱" bash scripts/provision-azure.sh
```

如果暂时不想自动邀请 owner，可以省略 `OWNER_EMAIL=...`，脚本结束时会打印邀请命令。

脚本会：

1. 在 `rg-habit-streakly` 创建一个私有 Storage Account（HTTPS only、TLS 1.2、禁止匿名 Blob 访问）和私有容器 `habit-streakly`。
2. 创建 Free 档 Azure Static Web App。
3. 给 Static Web App 设置 Functions 环境变量：
   - `HABIT_STREAKLY_STORAGE_CONNECTION`
   - `HABIT_STREAKLY_STORAGE_CONTAINER=habit-streakly`
   - `HABIT_STREAKLY_STORAGE_PREFIX=prod`
4. 输出 Static Web App 地址与部署令牌。

默认 Static Web App 区域是 `westus2`，可用 `LOCATION=eastasia` 等方式覆盖。

> 也可以不用脚本，在 Azure Portal 手动创建同样两个资源，再把上面三个环境变量加到 Static Web App 的 Application settings / Environment variables 中。

## 第 2 步：配置 GitHub Actions

打开 GitHub 仓库：

**Settings → Secrets and variables → Actions → New repository secret**

- Name：`AZURE_STATIC_WEB_APPS_API_TOKEN`
- Value：Cloud Shell 脚本输出的部署令牌

工作流文件已经存在：`.github/workflows/azure-static-web-apps.yml`。

然后打开仓库的 **Actions** 页面，找到 `Azure Static Web Apps CI/CD` 工作流最近一次运行，点击 **Re-run all jobs**；或者再向 `main` 推送一个提交即可触发自动部署。

工作流会：

1. 安装前端依赖并构建 `dist/`
2. 安装 `api/` 依赖并上传 Azure Functions
3. 部署到 Static Web App

## 第 3 步：验证登录与权限

部署成功后，打开脚本输出的 `https://<default-hostname>`：

1. 页面会跳转到 `/auth/login.html`。
2. 使用已邀请的 Microsoft 账户登录。
3. 若是 owner，进入 Streakly；若不是，显示无权访问页。

如果第 1 步没有设置 `OWNER_EMAIL`，在 Azure Portal 中打开 Static Web App → **Role management → Invite**，角色选择 `owner`，输入 Microsoft 账户邮箱；或运行脚本结尾打印的 `az staticwebapp users invite ...` 命令。

## 第 4 步：验证部署结果

- `https://<default-hostname>` 可正常打开 Streakly（中文品牌显示“打卡”）。
- 新建习惯并打卡，页面顶部同步状态变为“已同步”。
- Azure Portal → Storage Account → Container `habit-streakly` 中出现：
  - `prod/users/<sha256>/state.json`
- 再修改一次数据，出现自动备份：
  - `prod/backups/users/<sha256>/state-<UTC时间>-<随机后缀>.json`

## 常见问题

- **工作流失败 `azure_static_web_apps_api_token` / 401**：确认 GitHub Secret 名称严格为 `AZURE_STATIC_WEB_APPS_API_TOKEN`，且值是当前 Static Web App 的部署令牌。
- **API 报 500 / 无法写 Blob**：确认 Static Web App 的 Application settings 中有三个 `HABIT_STREAKLY_*` 变量，且 Storage Account 连接字符串有效。
- **页面提示无可访问权限**：说明已登录但不是 `owner`，按第 3 步邀请该账户。
- **工作流没有触发**：确认推送到 `main`，或直接在 Actions 页面手动重新运行。
