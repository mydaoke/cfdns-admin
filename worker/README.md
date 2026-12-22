# CFDNS Admin · Cloudflare Workers 版

把 `worker.js` 部署到 Cloudflare Workers，即可得到一个不需要自己服务器的 Cloudflare DNS 管理后台。

- 单文件 Worker：`worker.js`（页面 + API 全部在里面）
- 数据存 Cloudflare KV，绑定变量名必须为 `CFDNS_KV`
- 支持多账号 Token、纯中文界面、手机端、多账号切换、DNS 记录管理
- 支持跟随系统浅色/深色主题，并可通过主题按钮手动切换「跟随系统 → 浅色 → 深色」
- 首次打开设置管理密码；之后所有配置保存在你账号的 KV 里

## 方式零：通过 GitHub 仓库连接自动部署（Workers Builds，推荐）

设置好后，每次 push 到 `main`，Cloudflare 会自动重新构建并部署 Worker。

### 1. 先创建 KV 命名空间并拿到 ID

Cloudflare 控制台 → **Storage & Databases → KV → Create namespace**，例如命名 `cfdns-admin-kv`。

创建后在列表里复制该命名空间的 **ID**（32 位左右的一串字符，不是名字）。

### 2. 检查仓库里的 wrangler.toml

仓库 `worker/wrangler.toml` 已配置好 KV 命名空间 id：

```toml
[[kv_namespaces]]
binding = "CFDNS_KV"
id = "325604f8d7944aefad06e8ff117dbc51"
```

`binding = "CFDNS_KV"` 必须与代码里的 `env.CFDNS_KV` 一致；`id` 必须属于当前部署 Worker 的同一个 Cloudflare 账号。如果你 fork 到自己的账号，需要把 `id` 换成自己创建的 KV namespace id。

> KV ID 不是密钥，可以放在仓库中；真正敏感的是 Cloudflare API Token 和应用管理密码。
> 不建议再在 Cloudflare 控制台给同一个 Worker 手动添加同名 `CFDNS_KV` 绑定，避免与 Wrangler 配置冲突；以仓库 `wrangler.toml` 为准。

### 3. 在 Cloudflare 连接 GitHub 仓库

Cloudflare 控制台 → **Workers & Pages → Create → Workers → Connect to Git**（有的界面叫 **Import a repository**）：

- 授权/连接 GitHub，选择仓库：`mydaoke/cfdns-admin`
- Project name：`cfdns-admin`
- Production branch：`main`
- **Root directory**：`worker`（关键，必须填 `worker`）
- Build command：`npm ci`（没有 package-lock 时填 `npm install`）
- Deploy command：`npx wrangler deploy`

点 **Deploy** 开始首次构建。

### 4. 验证

- 构建完成后打开分配的 `https://cfdns-admin.<你的子域>.workers.dev`
- 首次访问设置管理密码，添加 Cloudflare API Token
- 部署后到 Worker → Settings → Bindings 确认已有 **KV namespace**，变量名为 `CFDNS_KV`（由 `wrangler.toml` 自动声明）

之后修改仓库代码（例如 `worker/worker.js`），push 到 `main`，Cloudflare 会自动部署新版本。

## 方式一：Cloudflare 控制台部署（不用命令行）

### 1. 创建 KV 命名空间

Cloudflare 控制台 → **Storage & Databases → KV → Create namespace**，名字随便填，例如 `cfdns-admin-kv`。

### 2. 创建 Worker

**Workers & Pages → Create → Create Worker**，名字填 `cfdns-admin`，先点 Deploy。

### 3. 粘贴代码

进入刚创建的 Worker → **Edit code**（或 Quick Edit），把 `worker.js` 的全部内容替换进去 → **Deploy**。

### 4. 确认 KV 绑定

如果使用仓库里的 `wrangler.toml` 自动部署，KV 绑定会在部署时自动创建，不需要在 Dashboard 手动添加同名绑定。部署后到 **Worker → Settings → Bindings** 确认存在：

- Variable name：`CFDNS_KV`
- KV namespace：`325604f8d7944aefad06e8ff117dbc51`

如果你没有使用仓库的 `wrangler.toml`（例如在控制台直接粘贴代码部署），再手动添加同样的 KV namespace 绑定。

### 5. 打开后台

访问你的 Worker 地址：

```
https://cfdns-admin.<你的子域>.workers.dev
```

首次打开会要求设置管理密码，并可以添加 Cloudflare API Token。

> 如果打开提示「缺少 KV 绑定」，说明第 4 步没做或变量名不是 `CFDNS_KV`。

## 方式二：Wrangler 命令行部署

```bash
cd worker
npm install
npm install -g wrangler     # 或者直接用 npx wrangler
wrangler login
wrangler kv namespace create CFDNS_KV
# 把输出里的 id 填进 wrangler.toml 的 id 字段（仓库当前已填入本项目 KV ID）
wrangler deploy
```

部署完成后终端会输出 `https://cfdns-admin.<你的子域>.workers.dev`。

## API Token 权限

Cloudflare 控制台 → My Profile → API Tokens → Create Token，至少需要：

- `Zone → Zone → Read`
- `Zone → DNS → Edit`

范围选要管理的域名（或 All zones）。

## 注意

- KV 数据有区域性最终一致（写入后其他地区最多约 60 秒同步）；个人单点使用基本无感
- Workers 默认 HTTPS，Cookie 带 `Secure`，只能通过 HTTPS 访问（workers.dev 或绑定自定义域名均可）
- 免费版 Workers / KV 额度一般够个人使用：Workers 每天 10 万请求，KV 每天 10 万读 / 1000 写
- 管理密码用 WebCrypto PBKDF2（50,000 次）哈希保存；会话是 HMAC 签名 Cookie
- 修改管理密码后旧登录会话会失效并自动更新当前 Cookie
- Token 仅保存在你的 KV 配置里，接口只返回脱敏尾号
- 不要公开分享你的 Worker 管理地址（虽然没有密码进不去，但建议加 Cloudflare Access 或自定义域名）

## 常见问题

**提示缺少 KV 绑定？**
检查 `worker/wrangler.toml` 的 `[[kv_namespaces]]` 中 `binding = "CFDNS_KV"`、`id` 是否属于当前账号；使用 Workers Builds 时不要在 Dashboard 重复添加同名绑定。

**添加 Token 时提示 Cloudflare: Invalid request headers [6003]？**
Token 无效或复制错了，重新在 Cloudflare 创建 API Token。

**KV 写不进去 / 报错 500？**
检查 Worker 是否有 KV 绑定，以及 KV namespace 是否在同一账号下。

## Cloudflare Workers Builds 常见报错

- **KV namespace ID 无效 / binding 冲突**：检查 `worker/wrangler.toml` 的 `binding` 和 `id`；`id` 必须是当前 Cloudflare 账号下、与 Worker 同账号的 KV namespace。不要在 Dashboard 再添加同名 `CFDNS_KV` 绑定。
- **找不到 package.json / wrangler.toml**：Workers Builds 的 **Root directory** 必须填 `worker`。
- **Build command**：`npm ci`；**Deploy command**：`npx wrangler deploy`。
- **Node.js 版本**：Wrangler 4 需要 Node.js >= 22.19；Cloudflare Workers Builds 当前默认 Node.js 24 可直接使用。
- 本仓库的 `package-lock.json` 已改用官方 `registry.npmjs.org` 地址，避免云端构建访问国内镜像失败。
