#!/usr/bin/env bash
# Nightly copy of the database and uploaded files, kept for 14 days on the server.
set -euo pipefail
DIR=/srv/monarc/backups
STAMP=$(date +%Y-%m-%d)
runuser -u postgres -- pg_dump -Fc monarc_crm > "$DIR/db-$STAMP.dump"
tar -czf "$DIR/files-$STAMP.tar.gz" -C /srv/monarc/shared storage
chown monarc:monarc "$DIR"/*-"$STAMP".*
find "$DIR" -type f -mtime +14 -delete
