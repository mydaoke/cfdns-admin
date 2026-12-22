#!/usr/bin/env bash
# 构建飞牛 fnOS 应用包 CFDNSAdmin.fpk
set -euo pipefail
cd "$(dirname "$0")"

# 同步 Worker 后端到 fnOS 应用目录（两者共用同一套页面与 API 逻辑）
cp ../worker/worker.js app/worker.mjs
python3 apply_fnos_patch.py

# 基础校验
python3 -m json.tool wizard/install >/dev/null
python3 -m json.tool wizard/uninstall >/dev/null
if command -v node >/dev/null 2>&1; then
  node --check app/worker.mjs
  node --check app/server.mjs
fi

# 默认本地测试包（未签名）；在 GitHub Actions 配置签名 Secrets 时使用 FNPACK_SIGN=1
if [ "${FNPACK_SIGN:-0}" = "1" ]; then
  fnpack build
else
  fnpack build --nosign
fi
