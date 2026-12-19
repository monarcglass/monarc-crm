#!/usr/bin/env bash
# Nightly copy of the database and uploaded files, kept for 14 days on the server.
set -euo pipefail
umask 077 # backups hold password hashes and two-factor secrets: owner-only
DIR=/srv/monarc/backups
STAMP=$(date +%Y-%m-%d)
runuser -u postgres -- pg_dump -Fc monarc_crm > "$DIR/db-$STAMP.dump"
tar -czf "$DIR/files-$STAMP.tar.gz" -C /srv/monarc/shared storage
chown monarc:monarc "$DIR"/*-"$STAMP".*
chmod 600 "$DIR"/* 2>/dev/null || true # tighten backups made before the umask
find "$DIR" -type f -mtime +14 -delete
