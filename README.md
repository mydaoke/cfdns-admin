# CFDNS Admin · 飞牛 fnOS 应用

[![Build fnOS App](https://github.com/mydaoke/cfdns-admin/actions/workflows/build-fnos.yml/badge.svg)](https://github.com/mydaoke/cfdns-admin/actions/workflows/build-fnos.yml)

**面向飞牛 fnOS 的 Cloudflare DNS 管理后台**：本地 Node.js 运行、不需要 PHP 或自己的外网服务器；支持多账号 API Token、DNS 记录管理、手机端、纯中文界面、跟随系统主题和手动主题切换。

> 非 Cloudflare 官方项目，只是调用 Cloudflare API v4 的第三方开源自托管工具。

## 功能

- **多账号 Cloudflare API Token**：添加、编辑、切换、删除多个账号；Token 脱敏显示，仅保存在本机应用数据目录
- **域名与 DNS 记录**：查看账号下域名，记录分页/按类型筛选，新增/编辑/删除
- **记录类型**：`A / AAAA / CNAME / TXT / MX / NS / PTR / SRV / CAA`
- **代理与 TTL**：代理开关、TTL、MX 优先级等
- **移动端适配**：卡片列表、底部弹窗、大按钮，飞牛 App 内嵌页面可用
- **纯中文界面**：飞牛应用版固定中文，不显示英文切换
- **主题**：默认跟随系统浅色/深色主题（飞牛官方 JS SDK），顶栏和登录/初始化页主题按钮可手动循环切换「跟随系统 → 浅色 → 深色」
- **GitHub 仓库链接**：顶栏和登录/初始化页带 GitHub 图标的仓库入口
- **安装免责声明**：安装时展示免责声明，必须勾选同意后才能安装
- **卸载选项**：卸载时可选择「保留数据」或「完全卸载（删除管理密码、账号 Token 和日志）」
- **支持平台**：x86 与 ARM64（`platform=all`，纯 JS + PNG 图标，无原生二进制）
- **安全**：管理密码 PBKDF2 哈希、HMAC 签名会话 Cookie、CSRF 校验、配置权限 600

## 下载安装

前往 [Releases](https://github.com/mydaoke/cfdns-admin/releases/latest) 下载最新版本 `CFDNSAdmin.fpk`。

1. 把 `CFDNSAdmin.fpk` 上传到飞牛 fnOS
2. 打开 fnOS **应用中心** → 安装本地应用 → 选择 `CFDNSAdmin.fpk`
3. 如果提示缺少依赖，先在应用中心安装 **Node.js v22** 运行时（`nodejs_v22`）
4. 安装时阅读免责声明并勾选同意
5. 安装完成后打开桌面 **CFDNS Admin** 图标，或访问 `http://<fnOS IP>:18128/`
6. 首次打开设置管理密码，点击「管理」添加 Cloudflare API Token（建议权限：`Zone → Zone → Read`、`Zone → DNS → Edit`）

Releases 里的安装包由 GitHub Actions 使用官方 `fnpack` 自动构建。未配置签名 Secrets 时是**未签名本地测试包**，仅适合个人本地安装测试，不能直接提交应用商店上架。

## GitHub Actions 云编译

工作流：[`.github/workflows/build-fnos.yml`](.github/workflows/build-fnos.yml)

- 推送 `v*` 标签时自动触发
- 校验 `fnos/manifest` 的 `version` 与标签一致
- 下载官方 `fnpack`，执行 `fnos/build.sh` 生成 `CFDNSAdmin.fpk`
- 上传构建产物，并创建/更新 GitHub Release 附件
- 也支持在 Actions 页面手动 `workflow_dispatch`（只生成产物，不建 Release）

发布新版本：

```bash
# 1. 修改 fnos/manifest 的 version（例如 1.0.1）和 changelog
# 2. 提交并推送 main
# 3. 打标签并推送，触发云编译和 Release
git tag v1.0.1
git push origin v1.0.1
```

可选签名：在仓库 Secrets 配置 `FNPACK_KEY` 与 `FNPACK_CERT`（分别为开发者私钥和证书的 base64 内容），工作流会自动用 `fnpack cert import` 导入并执行签名构建；未配置时使用 `--nosign`。

本地构建：

```bash
# 准备官方 fnpack（Linux x86 示例）
curl -fL -o /usr/local/bin/fnpack \
  https://static2.fnnas.com/fnpack/fnpack-1.3.4-linux-amd64
chmod +x /usr/local/bin/fnpack

cd fnos
./build.sh          # 生成 fnos/CFDNSAdmin.fpk
```

本地构建需要 `python3`；如果存在 `node` 会额外做脚本语法检查。详细说明见 [fnos/README.md](fnos/README.md)。

## 应用信息

| 项目 | 值 |
|---|---|
| appname | `CFDNSAdmin` |
| 显示名 | CFDNS Admin |
| 版本 | `1.0.2` |
| 端口 | `18128` |
| 运行时依赖 | `nodejs_v22` |
| 平台 | `all`（x86 / ARM64） |
| `micro_app` | `true`（启用飞牛 JS SDK 读取主题） |
| 运行身份 | 专用包用户（`run-as: package`） |
| 最低系统版本 | `1.2.0` |
| 文件授权 | 不需要（`disable_authorization_path=true`） |

## 数据与目录

- 应用源码：[`fnos/`](fnos/)
- 页面与 API 逻辑来自 [`worker/worker.js`](worker/worker.js)，打包时经 `fnos/apply_fnos_patch.py` 注入飞牛版补丁（纯中文、主题切换、GitHub 链接等）
- 配置与 Token：`$TRIM_PKGVAR/config.json`（权限 600）
- 运行日志：`$TRIM_PKGVAR/app.log`
- 服务端口：`18128`（冲突时需同时修改 `fnos/manifest` 的 `service_port` 与 `fnos/app/ui/config` 的 `port`）
- 生命周期：`fnos/cmd/main` 管理启停，`wizard/install` 免责声明确认，`wizard/uninstall` 保留/完全卸载

## 其他版本

同一套页面与 API 还保留两个旧形态，供已有用户或特殊环境使用（**已同步主题配置：跟随系统浅色/深色 + 手动切换「跟随系统 → 浅色 → 深色」**）：


- PHP 单文件版：[`cfdns.php`](cfdns.php)，说明见仓库历史/原 README
- Cloudflare Workers 版：[`worker/`](worker/)、[`worker/README.md`](worker/README.md)

日常飞牛 NAS 使用请优先选择 fnOS 应用版本。

## 许可证

[MIT](LICENSE) © 2026 mydaoke
