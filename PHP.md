# CFDNS Admin · PHP 单文件版说明

**一个 `cfdns.php` 文件即可运行的 Cloudflare DNS 管理后台**：多账号 API Token、域名与 DNS 记录管理、手机端适配、纯中文界面、跟随系统主题并支持手动切换。

> 非 Cloudflare 官方项目，只是调用 Cloudflare API v4 的第三方开源面板。

## 功能特性

- **单文件部署**：只需要 `cfdns.php`，复制到 PHP 网站目录即可运行
- **多账号 API Token 管理**：添加、编辑、切换、删除多个 Cloudflare 账号；界面只显示 Token 脱敏信息
- **域名与 DNS 记录**：拉取账号下的域名，记录分页、按类型筛选
- **记录增删改**：支持 `A / AAAA / CNAME / TXT / MX / NS / PTR / SRV / CAA`
- **代理与 TTL**：`A / AAAA / CNAME` 可切换代理状态；支持 TTL、MX 优先级
- **纯中文界面**：只保留中文，不再显示英文语言切换按钮
- **系统主题 + 手动切换**：默认跟随系统浅色/深色，顶栏及登录/初始化页主题按钮可循环切换「跟随系统 → 浅色 → 深色」
- **GitHub 仓库入口**：顶栏和登录/初始化页底部带 GitHub 图标，链接到 `https://github.com/mydaoke/cfdns-admin`
- **手机端适配**：卡片列表、底部弹窗、大按钮；同时适配飞牛 App 等移动端 WebView
- **安全**：管理密码哈希保存、Session 登录、CSRF 校验；配置文件带 PHP 404 保护
- **零依赖**：除 PHP 自身扩展外，不需要数据库、Node.js 或 Composer

## 环境要求

- PHP **8.1+**（使用 `never` 返回类型等特性；已在 PHP 8.5 测试）
- PHP 扩展：`curl`、`json`、`session`；启用 HTTPS 时需要 `openssl`
- 任意 Web 服务器：Nginx / Apache / Caddy
- Web 目录（`cfdns.php` 所在目录）对 PHP 进程可写，用于生成配置文件
- 浏览器可访问 Cloudflare API：`https://api.cloudflare.com`

## 目录结构

```text
/var/www/html/
├── cfdns.php            主程序（单文件后台）
└── .cfdns-config.php    自动生成的配置（权限 600，含密码哈希和 API Token）
```

> `.cfdns-config.php` 是隐藏文件，内部以 `<?php http_response_code(404); exit; ?>` 开头；即使被直接请求也不会输出内容。

## 部署步骤

### 1. 上传单文件

把 `cfdns.php` 放到网站根目录，例如：

```text
/var/www/html/cfdns.php
```

### 2. 准备配置目录

首次保存时会在同目录生成 `.cfdns-config.php`，所以需要目录对 PHP 运行用户可写。

如无法自动创建，可以手动预创建并设置权限（把 `www-data` 换成你的 PHP-FPM 运行用户）：

```bash
touch /var/www/html/.cfdns-config.php
printf '%s\n' '<?php http_response_code(404); exit; ?>' > /var/www/html/.cfdns-config.php
chown www-data:www-data /var/www/html/.cfdns-config.php
chmod 600 /var/www/html/.cfdns-config.php
```

### 3. 保护隐藏配置文件（建议）

Nginx 建议禁止访问隐藏文件：

```nginx
location ~ /\.(?!well-known) {
    deny all;
}
```

Apache 可在站点配置中禁止访问：

```apache
RedirectMatch 404 /\.
```

### 4. 打开后台

浏览器访问：

```text
http://你的域名或IP/cfdns.php
```

首次打开需要：

1. 设置管理密码（至少 6 位）
2. 填写 Cloudflare API Token（可稍后设置）

设置完成后进入后台，点击顶栏「设置」或提示中的「添加账号」添加 Cloudflare API Token。

## Cloudflare API Token 权限

在 Cloudflare 控制台 **My Profile → API Tokens → Create Token** 创建自定义 Token，至少需要：

- `Zone → Zone → Read`
- `Zone → DNS → Edit`

范围选择需要管理的域名，或选择 All zones。

Token 只保存在服务器本地配置文件中；界面只显示脱敏后的尾号。

## 使用说明

### 顶栏

- **主题按钮**：循环切换 `跟随系统 → 浅色 → 深色`；选择保存在浏览器 `localStorage`（`cfdns_theme`），切回「跟随系统」后继续响应系统深浅色变化
- **GitHub 图标**：打开项目仓库 `https://github.com/mydaoke/cfdns-admin`
- **设置**：管理 Cloudflare 账号、修改管理密码
- **退出**：退出当前后台会话

### 初始化 / 登录页

- 顶部有主题切换按钮
- 底部有「GitHub 仓库」小图标链接
- 全部界面仅保留中文

### DNS 记录管理

1. 在「设置 → Cloudflare 账号」中添加 Token 账号，并选择当前账号
2. 选择要管理的域名
3. 可按记录类型筛选，支持分页
4. 点击「新增记录」创建记录，或编辑/删除已有记录
5. `A / AAAA / CNAME` 可切换代理（橙云 / 仅 DNS）；支持设置 TTL、MX 优先级等
6. 修改后如未立即生效，可等待 DNS 缓存时间，或点击刷新

## 配置文件与数据

- 路径：`cfdns.php` 同目录的 `.cfdns-config.php`
- 生成方式：首次初始化或保存设置时自动写入，并尝试设置权限 `0600`
- 存储内容：
  - 管理密码的 `password_hash()` 哈希值
  - Cloudflare 账号名称与 API Token（明文，用于调用 Cloudflare API）
  - 当前激活账号
- 不存储：管理员明文密码、NAS 用户文件或飞牛系统数据

> 配置文件包含敏感 API Token。请限制服务器访问权限，不要将 `.cfdns-config.php` 提交到 Git、上传到公开网盘或发给他人。

### 备份与迁移

迁移或升级前，备份以下两个文件：

```bash
cp cfdns.php cfdns.php.bak
cp .cfdns-config.php .cfdns-config.php.bak
chmod 600 .cfdns-config.php .cfdns-config.php.bak
```

- **升级**：只替换 `cfdns.php`，保留 `.cfdns-config.php`，现有密码与账号 Token 会继续生效
- **迁移服务器**：同时复制 `cfdns.php` 和 `.cfdns-config.php`，保持权限 600，并确认新目录 PHP 可写
- **忘记管理密码**：备份并移走 `.cfdns-config.php`，重新打开页面初始化；注意移走配置会同时丢失其中的账号 Token，需要重新添加

## 常见问题

**页面提示无法写入配置文件？**
确认 `cfdns.php` 所在目录对 PHP 运行用户可写，或按「准备配置目录」预创建 `.cfdns-config.php` 并设置正确属主和权限。

**Cloudflare 相关操作失败？**
检查服务器是否能访问 `https://api.cloudflare.com`、PHP 是否启用了 `curl` 扩展，以及 Token 是否具备 `Zone:Read` 和 `DNS:Edit` 权限。

**修改了 DNS 记录但查询没变化？**
可能是 DNS 缓存或记录本身的 TTL 导致，稍等后再查询；也可以点击刷新重新拉取列表。

**为什么没有英文切换？**
本项目已统一为纯中文界面，不再提供英文语言选项；主题按钮仍然保留。

**GitHub 图标点击没反应？**
请确认浏览器未被弹窗拦截；顶栏和登录页底部的图标都是指向项目仓库的普通链接（新窗口打开）。

**页面样式或主题没有更新？**
浏览器可能缓存了旧页面，请强制刷新（Ctrl+F5 或清除站点缓存）；PHP 页面响应本身设置了 `Cache-Control: no-store`。

## 其他版本

- 飞牛 fnOS 应用（主推）：[fnos/README.md](fnos/README.md)
- Cloudflare Workers 版：[worker/README.md](worker/README.md)
- 仓库主页：[README.md](README.md)

## 许可证

[MIT](LICENSE) © 2026 mydaoke
