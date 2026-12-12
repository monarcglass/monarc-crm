#!/usr/bin/env bash
# One-time setup of a fresh Ubuntu 24.04 server (DigitalOcean droplet, Sydney).
# Run as root:  curl -fsSL https://raw.githubusercontent.com/monarcglass/monarc-crm/main/deploy/setup.sh | bash
# To use your own web address instead of the automatic one:  ... | bash -s crm.monarc.au
# Safe to run again: it only adds what is missing.
set -euo pipefail

REPO_URL="https://github.com/monarcglass/monarc-crm.git"
APP_DIR=/srv/monarc
[ "$(id -u)" -eq 0 ] || { echo "Run this as root."; exit 1; }

IP=$(curl -fsS --max-time 5 http://169.254.169.254/metadata/v1/interfaces/public/0/ipv4/address || curl -fsS https://api.ipify.org)
DOMAIN="${1:-${IP//./-}.sslip.io}"
echo "==> Setting up MONARC CRM at https://$DOMAIN"

export DEBIAN_FRONTEND=noninteractive

# Swap, so building the app never runs out of memory on a small server.
if ! swapon --show | grep -q .; then
  fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile >/dev/null && swapon /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

echo "==> Installing system packages"
apt-get update -q
apt-get install -yq git curl ca-certificates gnupg ufw postgresql debian-keyring debian-archive-keyring apt-transport-https unattended-upgrades
if ! command -v node >/dev/null || [ "$(node -v | cut -d. -f1 | tr -d v)" -lt 22 ]; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -yq nodejs
fi
if ! command -v caddy >/dev/null; then
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' > /etc/apt/sources.list.d/caddy-stable.list
  apt-get update -q && apt-get install -yq caddy
fi

echo "==> Firewall: only SSH and web traffic"
ufw allow OpenSSH >/dev/null && ufw allow 80/tcp >/dev/null && ufw allow 443/tcp >/dev/null && ufw --force enable >/dev/null

echo "==> App user and folders"
id monarc >/dev/null 2>&1 || useradd --system --home "$APP_DIR" --shell /usr/sbin/nologin monarc
mkdir -p "$APP_DIR"/{shared/storage,releases,backups}
chown -R monarc:monarc "$APP_DIR"

echo "==> Database"
if [ ! -f "$APP_DIR/shared/.env" ]; then
  DB_PASSWORD=$(openssl rand -hex 24)
  sudo -u postgres psql -q -c "CREATE ROLE monarc LOGIN PASSWORD '$DB_PASSWORD';" 2>/dev/null \
    || sudo -u postgres psql -q -c "ALTER ROLE monarc PASSWORD '$DB_PASSWORD';"
  sudo -u postgres psql -tAc "SELECT 1 FROM pg_database WHERE datname='monarc_crm'" | grep -q 1 \
    || sudo -u postgres createdb -O monarc monarc_crm
  cat > "$APP_DIR/shared/.env" <<ENV
DATABASE_URL="postgresql://monarc:$DB_PASSWORD@localhost:5432/monarc_crm"
SESSION_SECRET="$(openssl rand -base64 36)"
APP_URL="https://$DOMAIN"
WEBSITE_ORIGINS="https://monarc.au https://www.monarc.au"
FILE_STORAGE_DIR="$APP_DIR/shared/storage"
MYOB_CLIENT_ID=""
MYOB_CLIENT_SECRET=""
ENV
fi
# Keep the web address in step if it was given again.
sed -i "s|^APP_URL=.*|APP_URL=\"https://$DOMAIN\"|" "$APP_DIR/shared/.env"
chown monarc:monarc "$APP_DIR/shared/.env" && chmod 600 "$APP_DIR/shared/.env"

echo "==> Getting the app"
[ -d "$APP_DIR/repo/.git" ] || sudo -u monarc git clone -q "$REPO_URL" "$APP_DIR/repo"
sudo -u monarc git -C "$APP_DIR/repo" pull -q --ff-only
install -m 755 "$APP_DIR/repo/deploy/update.sh" /usr/local/bin/monarc-update
install -m 755 "$APP_DIR/repo/deploy/create-director.sh" /usr/local/bin/monarc-create-director
install -m 755 "$APP_DIR/repo/deploy/backup.sh" /usr/local/bin/monarc-backup
install -m 644 "$APP_DIR"/repo/deploy/systemd/* /etc/systemd/system/
systemctl daemon-reload

cat > /etc/caddy/Caddyfile <<CADDY
$DOMAIN {
  encode gzip
  reverse_proxy 127.0.0.1:3000
}
CADDY

echo "==> Building and starting (takes a few minutes the first time)"
/usr/local/bin/monarc-update --force
systemctl enable --now monarc.service monarc-update.timer monarc-backup.timer monarc-accounting.timer >/dev/null
systemctl reload caddy || systemctl restart caddy

echo
echo "MONARC CRM is running at: https://$DOMAIN"
echo "Next: create the first director login by running:  monarc-create-director"
