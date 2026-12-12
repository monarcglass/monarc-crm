#!/usr/bin/env bash
# Creates the first director login. Run once on the server: monarc-create-director
set -euo pipefail
cd /srv/monarc/current
read -rp "Director's email: " DIRECTOR_EMAIL
read -rp "Director's full name: " DIRECTOR_NAME
read -rsp "Password (at least 12 characters): " DIRECTOR_PASSWORD; echo
export DIRECTOR_EMAIL DIRECTOR_NAME DIRECTOR_PASSWORD
sudo -u monarc HOME=/srv/monarc --preserve-env=DIRECTOR_EMAIL,DIRECTOR_NAME,DIRECTOR_PASSWORD npm run -s create-director
echo "Done. Log in at the CRM's address and set up two-factor with an authenticator app."
