# CFDNS Admin

**单文件 PHP Cloudflare DNS 管理后台** —— 多账号 Token 管理 · 手机优先 · 中英文双语 · 零依赖部署

> 非 Cloudflare 官方项目，只是调用 Cloudflare API v4 的自托管管理面板。

## 功能

- **单文件**：只有 `cfdns.php`，复制到 PHP 网站目录即可运行
- **多账号 Token 管理**：保存多个 Cloudflare 账号/Token，随时切换、编辑、删除；Token 脱敏显示，仅保存在服务器
- **域名与 DNS 记录**：拉取账号全部域名，记录分页/按类型筛选
- **记录管理**：新增、编辑、删除，支持 `A / AAAA / CNAME / TXT / MX / NS / PTR / SRV / CAA`
- **代理开关**：`A / AAAA / CNAME` 一键切换橙云（已代理）/ 仅 DNS
- **移动端适配**：记录卡片、底部弹窗、大按钮，手机好操作
- **中英文切换**：中文 / English，接口错误消息也会按当前语言返回
- **安全**：密码哈希、会话登录、CSRF 校验；隐藏配置文件带 PHP 退出保护

## Cloudflare Workers 版

仓库里的 [`worker/`](worker/) 目录提供了 **Cloudflare Workers 原生版本**，不需要 PHP 服务器：

- 单文件 `worker/worker.js`，页面 + API 全部在内
- 配置与多账号 Token 存储在 Cloudflare KV（绑定变量名 `CFDNS_KV`）
- 支持同样的多账号管理、DNS 记录管理、手机端界面、中英文切换
- 部署步骤见 [worker/README.md](worker/README.md)（控制台粘贴或 Wrangler 两种方式）

## fnOS 应用（Node.js 独立版）

仓库里的 [`fnos/`](fnos/) 目录提供了 **飞牛 fnOS 应用**源码：

- 使用 fnOS 的 Node.js 运行时（`nodejs_v22`），本地运行，不需要 PHP 或 Cloudflare Workers
- 支持多账号、DNS 记录管理、移动端、中英文切换
- 数据保存在 fnOS 应用数据目录，无需文件授权
- 使用官方 `fnpack` 打包为 `.fpk` 安装包
- 构建与安装步骤见 [fnos/README.md](fnos/README.md)

## 环境要求

- PHP **8.1+**（使用 `never` 返回类型等特性；已在 PHP 8.5 测试）
- PHP 扩展：`curl`、`json`、`session`、`openssl`
- 任意 Web 服务器（Nginx / Apache / Caddy），Web 根目录对 PHP 进程可写（用于生成配置）

## 部署

### 1. 上传

把 `cfdns.php` 放到网站根目录，例如：

```text
/var/www/html/cfdns.php
```

### 2. 配置权限

首次保存会在同目录生成 `.cfdns-config.php`。确认网站根目录对 PHP 进程可写；如果目录不可写，可以提前创建配置文件：

```bash
touch /var/www/html/.cfdns-config.php
printf '%s\n' '<?php http_response_code(404); exit; ?>' > /var/www/html/.cfdns-config.php
chown www-data:www-data /var/www/html/.cfdns-config.php
chmod 600 /var/www/html/.cfdns-config.php
```

（把 `www-data` 换成你的 PHP-FPM 运行用户）

### 3. 打开后台

浏览器访问 `http://你的域名/cfdns.php`，首次会要求：

1. 设置管理密码（至少 6 位）
2. 填写 Cloudflare API Token（可稍后设置）

### 4. Cloudflare API Token 权限

在 Cloudflare 控制台 **My Profile → API Tokens → Create Token** 创建自定义 Token，至少需要：

- `Zone → Zone → Read`
- `Zone → DNS → Edit`

范围选择要管理的域名（或 All zones）。

## 使用说明

- 顶部「账号」下拉框可快速切换 Cloudflare 账号
- 点击「管理」打开账号管理面板：添加、编辑、切换、删除账号
- 修改已有账号的 Token 时留空则保持原 Token
- 右上角 **EN / 中文** 切换界面语言
- 右上角「设置」可修改管理密码、进入账号管理

## 目录结构

```text
cfdns.php              单文件应用（前端 + 后端 + 样式全部内联）
.cfdns-config.php      运行时生成，保存密码哈希和账号 Token（不要提交到仓库）
worker/                Cloudflare Workers 版本
  worker.js            Worker 单文件（页面 + API）
  wrangler.toml        Wrangler 配置
  README.md            Workers 部署步骤
fnos/                  飞牛 fnOS 应用（Node.js 独立版）
  manifest             应用描述
  app/                 服务端与 UI 入口
  cmd/                 生命周期脚本
  config/              权限与资源声明
  build.sh             打包 .fpk 脚本
  README.md            fnOS 构建与安装步骤
LICENSE                MIT License
```

`.gitignore` 已忽略 `.cfdns-config.php`。

## 安全建议

- 强烈建议通过 **HTTPS** 访问（否则密码和 Token 会明文传输）
- 不要使用弱管理密码；默认入口没有验证码，公网暴露建议额外加 Basic Auth / IP 白名单 / 反向代理访问控制
- 定期在 Cloudflare 控制台轮换 API Token
- 不要将 `.cfdns-config.php`、备份文件或截图中的 Token 提交/公开

## English

**CFDNS Admin** is a single-file PHP web UI for managing Cloudflare DNS records with multiple API tokens.

- Drop `cfdns.php` into any PHP 8.1+ web root (requires `curl`, `json`, `session`, `openssl`)
- First visit: create an admin password and optionally add a Cloudflare API Token
- Manage multiple accounts (add / edit / switch / delete), zones, DNS records (`A/AAAA/CNAME/TXT/MX/NS/PTR/SRV/CAA`), proxy toggle, TTL and MX priority
- Mobile-first card layout, bottom-sheet modals and large touch targets
- English / Chinese UI switch (API error messages localized too)
- Security: hashed admin password, sessions, CSRF checks, hidden config file with PHP exit guard

Suggested Cloudflare API Token permissions: `Zone → Zone → Read` + `Zone → DNS → Edit` (All zones).

## License

[MIT](LICENSE)

*This project is not affiliated with or endorsed by Cloudflare, Inc.*
