#!/usr/bin/env bash
# 构建 fnOS 本地测试包 CFDNSAdmin.fpk
set -e
cd "$(dirname "$0")"
# 同步 Worker 后端到 fnOS 应用目录（两者共用同一套页面与 API 逻辑）
cp ../worker/worker.js app/worker.mjs
fnpack build --nosign
