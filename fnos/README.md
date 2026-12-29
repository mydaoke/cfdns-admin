# CFDNS Admin · fnOS 应用（Node.js 独立版）

这是 **CFDNS Admin** 的飞牛 fnOS 应用包源码，使用 fnOS 的 Node.js 运行时，本地运行，不依赖 PHP、Cloudflare Workers 或自己的外网服务器。

- 页面与 API 复用 `worker/worker.js`（打包时复制为 `app/worker.mjs`）
- 配置保存在 fnOS 应用运行数据目录（`TRIM_PKGVAR/config.json`，权限 600）
- 支持多账号 Cloudflare API Token、DNS 记录管理、移动端
- 纯中文界面（所有版本均已移除英文语言切换按钮）
- 跟随系统浅色 / 深色主题（内置飞牛官方 JS SDK `@trimjs/web-app`），并支持手动切换（跟随系统 → 浅色 → 深色）
- 顶栏和登录页带有「我的 GitHub 仓库」链接（带 GitHub 图标）
- 安装向导显示免责声明，必须勾选同意后才能安装
- 卸载向导提供「保留数据」或「完全卸载（删除密码与账号 Token）」选项
- `platform=all`：x86 与 ARM64 设备均可安装（纯 JS，无原生二进制）
- 只使用 Node.js 内置模块，无需 `npm install` 第三方依赖
- 不需要文件授权，manifest 中已设置 `disable_authorization_path=true`

## 应用信息

| 项目 | 值 |
|---|---|
| appname | `CFDNSAdmin` |
| 显示名 | CFDNS Admin |
| 端口 | 安装/升级向导填写，默认 `18128`（1024-65535） |
| 运行时依赖 | `nodejs_v22` |
| 平台 | `all`（x86 / ARM64） |
| `micro_app` | `true`（启用飞牛 JS SDK） |
| 运行身份 | 专用包用户（`run-as: package`） |
| 最低系统版本 | `1.2.0` |

## 目录结构

```text
fnos/
├── manifest               应用包描述
├── ICON.PNG               64x64 图标
├── ICON_256.PNG           256x256 图标
├── app/
│   ├── server.mjs         Node.js HTTP 服务（内置模块）
│   ├── worker.mjs         页面 + API（来自 worker/worker.js）
│   ├── sdk.js             飞牛 JS SDK（@trimjs/web-app 0.7.0，用于读取主题）
│   └── ui/
│       ├── config         桌面入口配置
│       └── images/        入口图标 icon_64.png / icon_256.png
├── cmd/
│   ├── main               启动/停止/状态
│   ├── install_init / install_callback
│   ├── upgrade_init / upgrade_callback
│   ├── uninstall_init / uninstall_callback
│   └── config_init / config_callback
├── config/
│   ├── privilege          运行权限
│   └── resource           资源声明（空）
├── wizard/                安装/卸载向导
│   ├── install            安装免责声明 + 同意勾选
│   └── uninstall          卸载：保留数据 / 完全卸载
├── overrides.css          飞牛版样式：浅色主题、GitHub 图标链接、隐藏语言按钮
├── overrides_head.html    主题跟随脚本 + SDK 初始化 + GitHub 链接打开逻辑
├── apply_fnos_patch.py    构建时给 worker.mjs 注入飞牛补丁（build.sh 自动调用）
└── build.sh               同步 worker 并执行 fnpack build --nosign
```

## 从 Releases 获取

GitHub Actions 会在推送 `v*` 标签时自动编译应用包，并上传到 Release 附件：

1. 打开 [Releases](https://github.com/mydaoke/cfdns-admin/releases/latest)
2. 下载 `CFDNSAdmin.fpk`
3. 按下方「安装到 fnOS」步骤安装

版本号从 `1.0.0` 开始，规则：`fnos/manifest` 的 `version` 必须与标签名（去掉 `v`）一致。

工作流位于 `.github/workflows/build-fnos.yml`：

- 安装官方 `fnpack`
- 执行 `fnos/build.sh`（自动从 `worker/worker.js` 生成补丁版 `app/worker.mjs`）
- 上传构建产物并发布 GitHub Release
- 可选签名：在仓库 Secrets 配置 `FNPACK_KEY`、`FNPACK_CERT`（base64）；未配置时生成未签名本地测试包

## 构建 `.fpk`（本地测试）

在电脑或手机 Linux 环境安装官方 [fnpack](https://developer.fnnas.com/docs/cli/fnpack/)：

```bash
# 以 Linux x86 为例，ARM 机器下载 linux-arm 版本
curl -L -o fnpack https://static2.fnnas.com/fnpack/fnpack-1.3.4-linux-amd64
chmod +x fnpack
sudo mv fnpack /usr/local/bin/fnpack
```

进入本目录打包：

```bash
cd fnos
./build.sh
# 等价于：
# cp ../worker/worker.js app/worker.mjs
# python3 apply_fnos_patch.py
# fnpack build --nosign
```

生成 `CFDNSAdmin.fpk`（默认未签名，仅用于本地安装测试，不能上架）。设置 `FNPACK_SIGN=1` 且已导入 fnpack 开发者证书时执行签名打包。

## 安装到 fnOS

1. 确认 fnOS 设备已完成初始化并有存储空间
2. 把 `CFDNSAdmin.fpk` 上传到 fnOS（文件管理器或 `scp`）
3. 打开 fnOS **应用中心** → 安装本地应用（或使用 `appcenter-cli`）选择 `CFDNSAdmin.fpk`
4. 如果提示缺少依赖，先在应用中心安装 **Node.js v22**（`nodejs_v22`）运行时应用
5. 安装完成后在桌面打开 **CFDNS Admin** 图标，或浏览器访问：

```text
http://<fnOS IP>:18128/
```

6. 首次打开设置管理密码，点击「管理」添加 Cloudflare API Token

> 如果 18128 端口被占用：修改 `manifest` 的 `service_port` 和 `app/ui/config` 的 `port` 为其他端口后重新打包。

## 数据与日志

- 配置/账号 Token：`$TRIM_PKGVAR/config.json`（应用运行数据目录，权限 600）
- 运行日志：`$TRIM_PKGVAR/app.log`
- 启停由 fnOS 生命周期脚本 `cmd/main` 管理；应用中心可以启动、停止、查看状态
- 修改管理密码或登录后 Cookie 自动适配 HTTP（fnOS 局域网访问不需要 HTTPS）；若通过反向代理 HTTPS，会按 `X-Forwarded-Proto` 自动加 Secure
- 系统主题：在飞牛 Web 宿主中通过 SDK `getPlatformConfig()` 读取并监听 `$on('os/theme')`；在移动端 App / 独立浏览器中按 `prefers-color-scheme` 跟随，并切回前台时重新读取
- 手动主题：顶栏和登录/初始化页的主题按钮循环切换「跟随系统 → 浅色 → 深色」，选择保存在浏览器本地 `localStorage`（`cfdns_theme`）；选回「跟随系统」后继续响应系统主题变化
- 外部链接：点击 GitHub 图标通过宿主 `openURL` 打开系统浏览器，失败时回退新窗口
- 安装校验：`cmd/install_init` 会检查 `wizard_agree_disclaimer`，未同意则阻止安装
- 卸载处理：`wizard/uninstall` 的 `wizard_uninstall_mode=keep` 保留 `config.json`；`purge` 删除配置、Token、日志和 PID 文件

## 上架 fnOS 应用中心

1. 在飞牛开发者中心注册成为开发者
2. 准备应用证书并完成应用签名（见官方「应用签名」文档）
3. 使用带签名能力的 `fnpack build` 打包
4. 提交应用图标、截图、隐私说明等材料并等待审核

本地 `.fpk` 仅供测试；上架前请用真实 fnOS 设备安装测试。

## 常见问题

**打开提示缺少 Node.js？**
在应用中心安装 Node.js v22 运行时（`nodejs_v22`），或检查 `cmd/main` 中 PATH `/var/apps/nodejs_v22/target/bin` 是否存在。

**页面打不开？**
查看 `$TRIM_PKGVAR/app.log`；确认端口 18128 没被占用、fnOS 防火墙允许该端口。

**忘记管理密码？**
停止应用后删除 `$TRIM_PKGVAR/config.json`，重启应用会回到首次初始化（会清掉已保存的账号 Token）。
