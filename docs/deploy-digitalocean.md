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

1. Click the droplet, then **Access → Launch Droplet Console**. A black window opens in the browser.
2. Paste this line and press Enter:

   ```
   curl -fsSL https://raw.githubusercontent.com/monarcglass/monarc-crm/main/deploy/setup.sh | bash
   ```

3. Wait 5–10 minutes. At the end it shows the CRM's address, like
   `https://170-64-12-34.sslip.io`.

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
  **A record** for `crm` pointing to the droplet's IP address. Then, in the console, run
  the step 2 line again with the address on the end:
  `curl -fsSL https://raw.githubusercontent.com/monarcglass/monarc-crm/main/deploy/setup.sh | bash -s crm.monarc.au`
- **If the address does not open** after step 2, the security certificate for the automatic
  address may not have been issued. Use your own address (above) instead.
- **MYOB.** Once you have MYOB developer keys, they go in the file `/srv/monarc/shared/.env`
  on the server. Claude will walk you through it.
