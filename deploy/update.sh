#!/usr/bin/env bash
# Installs the newest version from GitHub if there is one. Runs every few minutes
# (monarc-update.timer). The old version keeps running unless the new one builds.
set -euo pipefail
APP_DIR=${APP_DIR:-/srv/monarc}
RUN_AS=${RUN_AS:-monarc}
as_app() {
  if [ "$(id -un)" = "$RUN_AS" ]; then "$@"
  else runuser -u "$RUN_AS" -- env HOME="$APP_DIR" PATH="$PATH" "$@"; fi
}

exec 9>"$APP_DIR/.update.lock"
flock -n 9 || { echo "An update is already running."; exit 0; }

as_app git -C "$APP_DIR/repo" fetch -q origin main
NEW=$(as_app git -C "$APP_DIR/repo" rev-parse origin/main)
OLD=$(cat "$APP_DIR/.deployed" 2>/dev/null || true)
if [ "$NEW" = "$OLD" ] && [ "${1:-}" != "--force" ]; then exit 0; fi

SHORT=${NEW:0:12}
REL="$APP_DIR/releases/$SHORT"
echo "Installing version $SHORT"
rm -rf "$REL"
as_app mkdir -p "$REL"
as_app bash -c "git -C '$APP_DIR/repo' archive '$NEW' | tar -x -C '$REL'"
as_app ln -sfn "$APP_DIR/shared/.env" "$REL/.env"
(
  cd "$REL"
  as_app npm ci --no-audit --no-fund --loglevel=error
  as_app npx prisma generate >/dev/null
  as_app env NODE_ENV=production npx next build >/dev/null
  as_app npx prisma migrate deploy
) || { echo "Version $SHORT did not build; the current version keeps running."; rm -rf "$REL"; exit 1; }

ln -sfn "$REL" "$APP_DIR/current"
echo "$NEW" > "$APP_DIR/.deployed"
if [ "${SKIP_RESTART:-}" != "1" ]; then systemctl restart monarc.service; fi
# Keep the last three versions.
ls -1dt "$APP_DIR"/releases/*/ | tail -n +4 | xargs -r rm -rf
echo "Version $SHORT is live."
