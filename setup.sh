#!/usr/bin/env bash
set -euo pipefail

APP_NAME="tubes-fe"
DOMAIN="tubes-fe.kakashispiritnews.my.id"
REPO_URL="https://github.com/alfarz28/tubes-aka-client.git"
BACKEND_URL="${BACKEND_URL:-https://tubes-aka.kakashispiritnews.my.id}"
PORT="${PORT:-3001}"
RUN_USER="${SUDO_USER:-$(whoami)}"
ENABLE_SSL="${1:-}"

if [ "$(id -u)" -ne 0 ]; then
  echo "Jalankan script ini dengan sudo: sudo bash setup.sh"
  exit 1
fi

if [ -f "$(pwd)/package.json" ] && [ -f "$(pwd)/react-router.config.ts" ]; then
  APP_DIR="$(pwd)"
else
  APP_DIR="/opt/${APP_NAME}"
  if [ ! -d "${APP_DIR}/.git" ]; then
    git clone "${REPO_URL}" "${APP_DIR}"
  else
    git -C "${APP_DIR}" pull --ff-only
  fi
fi

if command -v apt-get >/dev/null 2>&1; then
  apt-get update -y
  apt-get install -y nginx curl git ca-certificates
elif command -v dnf >/dev/null 2>&1; then
  dnf install -y nginx curl git ca-certificates
fi

NEED_NODE=0
if ! command -v node >/dev/null 2>&1; then
  NEED_NODE=1
else
  NODE_MAJOR="$(node -v | sed -E 's/^v([0-9]+).*/\1/')"
  if [ "${NODE_MAJOR}" -lt 20 ]; then
    NEED_NODE=1
  fi
fi

if [ "${NEED_NODE}" -eq 1 ]; then
  if command -v apt-get >/dev/null 2>&1; then
    curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
    apt-get install -y nodejs
  elif command -v dnf >/dev/null 2>&1; then
    curl -fsSL https://rpm.nodesource.com/setup_22.x | bash -
    dnf install -y nodejs
  fi
fi

cat > "${APP_DIR}/.env" <<EOF
BASE_URL=${BACKEND_URL}
EOF

chown -R "${RUN_USER}:${RUN_USER}" "${APP_DIR}"

sudo -u "${RUN_USER}" bash -c "cd '${APP_DIR}' && npm ci && npm run build"

NODE_BIN="$(command -v node)"
NODE_DIR="$(dirname "${NODE_BIN}")"
SERVE_BIN="${APP_DIR}/node_modules/.bin/react-router-serve"

cat > "/etc/systemd/system/${APP_NAME}.service" <<EOF
[Unit]
Description=AKA Frontend React Router SSR (${DOMAIN})
After=network.target

[Service]
Type=simple
User=${RUN_USER}
Group=${RUN_USER}
WorkingDirectory=${APP_DIR}
Environment="PATH=${NODE_DIR}:/usr/local/bin:/usr/bin:/bin"
Environment="NODE_ENV=production"
Environment="PORT=${PORT}"
Environment="HOST=127.0.0.1"
Environment="BASE_URL=${BACKEND_URL}"
ExecStart=${SERVE_BIN} ${APP_DIR}/build/server/index.js
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
EOF

systemctl stop "${APP_NAME}" 2>/dev/null || true
if ss -tln 2>/dev/null | grep -q ":${PORT}[[:space:]]"; then
  echo "Port ${PORT} sudah dipakai service lain. Jalankan ulang dengan port lain, misal: sudo PORT=3005 bash setup.sh"
  exit 1
fi

systemctl daemon-reload
systemctl enable --now "${APP_NAME}"

for _ in $(seq 1 30); do
  if curl -sf "http://127.0.0.1:${PORT}/" >/dev/null 2>&1; then
    break
  fi
  sleep 0.5
done

if ! curl -sf "http://127.0.0.1:${PORT}/" >/dev/null 2>&1; then
  echo "Service gagal merespons. Cek log: journalctl -u ${APP_NAME} -n 50 --no-pager"
  exit 1
fi

NGINX_CONF_CONTENT=$(cat <<EOF
server {
    listen 80;
    server_name ${DOMAIN};

    location / {
        proxy_pass http://127.0.0.1:${PORT};
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_connect_timeout 60s;
        proxy_send_timeout 120s;
        proxy_read_timeout 120s;
    }
}
EOF
)

if [ -d "/etc/nginx/sites-available" ] && [ -d "/etc/nginx/sites-enabled" ]; then
  printf "%s\n" "${NGINX_CONF_CONTENT}" > "/etc/nginx/sites-available/${APP_NAME}"
  ln -sf "/etc/nginx/sites-available/${APP_NAME}" "/etc/nginx/sites-enabled/${APP_NAME}"
else
  printf "%s\n" "${NGINX_CONF_CONTENT}" > "/etc/nginx/conf.d/${APP_NAME}.conf"
fi

if command -v getenforce >/dev/null 2>&1 && [ "$(getenforce)" = "Enforcing" ]; then
  setsebool -P httpd_can_network_connect 1 || true
fi

nginx -t
systemctl enable --now nginx
systemctl reload nginx

if [ "${ENABLE_SSL}" = "--ssl" ]; then
  if command -v apt-get >/dev/null 2>&1 && ! command -v certbot >/dev/null 2>&1; then
    apt-get install -y certbot python3-certbot-nginx
  elif command -v dnf >/dev/null 2>&1 && ! command -v certbot >/dev/null 2>&1; then
    dnf install -y certbot python3-certbot-nginx
  fi
  certbot --nginx -d "${DOMAIN}" --non-interactive --agree-tos --register-unsafely-without-email --redirect
fi

echo "Setup selesai!"
echo "Service : systemctl status ${APP_NAME}"
echo "Backend : ${BACKEND_URL}"
echo "Test    : curl -I http://${DOMAIN}"
