# Putting MONARC CRM online (DigitalOcean, Sydney)

About 20 minutes of your time, most of it waiting. You need a DigitalOcean account.

## 1. Create the server

1. Log in at digitalocean.com and choose **Create → Droplets**.
2. **Region:** Sydney (SYD1). This keeps your data in Australia.
3. **Image:** Ubuntu 24.04 (LTS) x64.
4. **Size:** Basic → Regular → **2 GB RAM / 1 CPU** (about US$12 a month).
5. **Authentication:** Password. Choose a long password and keep it in your password manager.
   Do not send it to anyone, including Claude.
6. **Backups:** turn on automated backups (recommended; about 20% extra).
7. **Hostname:** `monarc-crm`. Press **Create Droplet** and wait until it shows an IP address.

## 2. Install the CRM

The code on GitHub is private, so the server first gets its own read-only key.

1. Click the droplet, then **Access → Launch Droplet Console**. A black window opens in the browser.
2. Paste this line and press Enter. It prints one long line starting `ssh-ed25519`.

   ```
   [ -f /root/.ssh/monarc_deploy ] || ssh-keygen -q -t ed25519 -N "" -C monarc-crm-server -f /root/.ssh/monarc_deploy; cat /root/.ssh/monarc_deploy.pub
   ```

3. On GitHub, open the **monarc-crm** repository → **Settings** → **Deploy keys** →
   **Add deploy key**. Title: `CRM server`. Paste that whole line into **Key**. Leave
   **Allow write access** unticked. Press **Add key**.
4. Back in the console, paste this line and press Enter:

   ```
   rm -rf /root/monarc-crm && GIT_SSH_COMMAND="ssh -i /root/.ssh/monarc_deploy -o StrictHostKeyChecking=accept-new" git clone -q git@github.com:monarcglass/monarc-crm.git /root/monarc-crm && bash /root/monarc-crm/deploy/setup.sh
   ```

5. Wait 5–10 minutes. At the end it shows the CRM's address, like
   `https://170-64-12-34.sslip.io`.

**Already installed the CRM before the code went private?** Do steps 2–4 once. They switch
the server to the deploy key; your data stays as it is.

## 3. Create your director login

In the same console window, type `monarc-create-director` and press Enter. Give your email,
name and a password of at least 12 characters (the password does not show as you type).

## 4. Log in

1. Open the address from step 2 on your phone or computer and log in.
2. Scan the QR code with an authenticator app (Microsoft Authenticator or Google Authenticator).
3. Add your staff in **Settings → Users**.

Send Claude the address (never passwords) so it can check the site is up.

## Good to know

- **Updates install themselves.** The server checks GitHub every 5 minutes and installs any
  new version. If a new version fails to build, the current one keeps running.
- **Backups.** The database and uploaded files are copied every night at 1:30 am (Sydney time)
  and kept for 14 days on the server. DigitalOcean's backups (step 1.6) keep copies off it.
- **Your own address.** To use `crm.monarc.au`: ask whoever manages monarc.au to add an
  **A record** for `crm` pointing to the droplet's IP address. Then, in the console, run:
  `bash /root/monarc-crm/deploy/setup.sh crm.monarc.au`
- **If the address does not open** after step 2, the security certificate for the automatic
  address may not have been issued. Use your own address (above) instead.
- **Locked out of logging in.** Five wrong 6-digit codes in a row lock that person's login
  for 15 minutes; it then unlocks by itself. If someone keeps getting locked without typing
  wrong codes, another person knows their password: change it. To unlock straight away, run
  this in the server console (with their email):
  `runuser -u postgres -- psql monarc_crm -c "UPDATE \"User\" SET \"failedCodes\" = 0, \"lockedUntil\" = NULL WHERE email = 'name@example.com'"`
- **MYOB.** Once you have MYOB developer keys, they go in the file `/srv/monarc/shared/.env`
  on the server. Claude will walk you through it.
