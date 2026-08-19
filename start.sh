#!/usr/bin/env bash
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "$0")" && pwd)"
PID_FILE="$PROJECT_DIR/.server.pid"
LOG_FILE="$PROJECT_DIR/.server.log"
HOST="${HOST:-127.0.0.1}"
PORT="${PORT:-4173}"

if [[ -f "$PID_FILE" ]]; then
  OLD_PID="$(cat "$PID_FILE")"
  if kill -0 "$OLD_PID" 2>/dev/null; then
    echo "服务已经运行：http://$HOST:$PORT/ (PID $OLD_PID)"
    exit 0
  fi
  rm -f "$PID_FILE"
fi

cd "$PROJECT_DIR"
nohup env HOST="$HOST" PORT="$PORT" node server.mjs >"$LOG_FILE" 2>&1 </dev/null &
SERVER_PID=$!
echo "$SERVER_PID" >"$PID_FILE"
sleep 1

if ! kill -0 "$SERVER_PID" 2>/dev/null; then
  rm -f "$PID_FILE"
  echo "服务启动失败，日志如下：" >&2
  cat "$LOG_FILE" >&2
  exit 1
fi

echo "服务已启动：http://$HOST:$PORT/"
echo "演示模式：http://$HOST:$PORT/?demo=1"
echo "后台日志：$LOG_FILE"
