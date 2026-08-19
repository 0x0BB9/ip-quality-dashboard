#!/usr/bin/env bash
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "$0")" && pwd)"
PID_FILE="$PROJECT_DIR/.server.pid"

if [[ ! -f "$PID_FILE" ]]; then
  echo "服务当前没有运行。"
  exit 0
fi

SERVER_PID="$(cat "$PID_FILE")"
if kill -0 "$SERVER_PID" 2>/dev/null; then
  kill "$SERVER_PID"
  echo "服务已停止（PID $SERVER_PID）。"
else
  echo "服务进程已不存在，已清理旧 PID 文件。"
fi
rm -f "$PID_FILE"
