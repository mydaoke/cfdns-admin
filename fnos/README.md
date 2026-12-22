# CFDNS Admin · fnOS 应用（Node.js 独立版）

这是 **CFDNS Admin** 的飞牛 fnOS 应用包源码，使用 fnOS 的 Node.js 运行时，本地运行，不依赖 PHP、Cloudflare Workers 或自己的外网服务器。

- 页面与 API 复用 `worker/worker.js`（打包时复制为 `app/worker.mjs`）
- 配置保存在 fnOS 应用运行数据目录（`TRIM_PKGVAR/config.json`，权限 600）
- 支持多账号 Cloudflare API Token、DNS 记录管理、移动端、中英文切换
- 只使用 Node.js 内置模块，无需 `npm install` 第三方依赖
- 不需要文件授权，manifest 中已设置 `disable_authorization_path=true`

## 应用信息

| 项目 | 值 |
|---|---|
| appname | `CFDNSAdmin` |
| 显示名 | CFDNS Admin |
| 端口 | `18128` |
| 运行时依赖 | `nodejs_v22` |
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
├── wizard/                安装/配置向导（当前无）
└── build.sh               同步 worker 并执行 fnpack build --nosign
```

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
# fnpack build --nosign
```

生成 `CFDNSAdmin.fpk`（未签名，仅用于本地安装测试，不能上架）。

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
