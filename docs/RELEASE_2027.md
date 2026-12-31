# Putting the final-2027 version live: database, app stores, website

Do the parts **in this order**. The new app and website both need the new database, and an older app keeps
working against it.

1. Database (Supabase)
2. iPhone (App Store) and Android (Google Play)
3. Website (minnaboapp.no)

App commands run from the `minnabo` folder on the PC, in **Git Bash**. Website commands run on the server.

---

## 1. Database

Follow [APPLY_MIGRATIONS_2027.md](APPLY_MIGRATIONS_2027.md) to the end. In short:

```bash
set -a; source .env; set +a
bash scripts/test-migrations.sh          # must end with ALL CHECKS PASSED (Docker Desktop running)
npx supabase migration list              # see what is missing
npm run db:push                          # answer Y
npm run db:types                         # then: npm run typecheck
```

Then the edge functions (step 6 in that file), and turn off e-mail and phone sign-ups in the dashboard (step 7).

---

## 2. App Store and Google Play

### 2a. Once per PC: log in to Expo

```bash
npx eas-cli whoami        # shows your Expo account; if it says "Not logged in":
npx eas-cli login
```

### 2b. Pick the version number

`app.json` says **1.3.0** today. Open App Store Connect → MinNabo → the version list to see what is live.

| What is live in the stores | Command (both stores) | Version people get |
|---|---|---|
| 1.3.0 is already live | `npm run release -- minor --both` | **1.4.0** |
| 1.3.0 never went out (1.2.0 is the newest live) | `npm run release -- --both --same-version` | **1.3.0** |

Try it first without building anything:

```bash
npm run release -- minor --both --dry-run
```

If it goes out as 1.4.0, add a short «Nytt i MinNabo» list for 1.4.0 in `src/content/whatsNew.ts` first. Without
one, nobody is shown what is new. Ask me and I'll write it from the change log.

### 2c. Build and upload

Run the command you picked from the table. The script:

1. runs the typecheck and all tests, and stops if anything fails;
2. raises the version in `app.json`. If the build fails, it puts the old number back;
3. builds in the EAS cloud. The iPhone build is sent to App Store Connect automatically. The build number
   goes up by itself.

A build takes about 20–40 minutes per platform. You can follow it at expo.dev → MinNabo → Builds.

### 2d. iPhone: send it for review

App Store Connect → MinNabo → **+ Version** (the new number):

1. **Build:** pick the build that just arrived. It takes 10–30 minutes to show up after the upload.
2. **Nytt i denne versjonen:** write what changed (short, in Norwegian).
3. **Screenshots:** the whole app has a new look, so replace the old ones.
4. **Legg til for vurdering** → **Send til vurdering**. Review usually takes 1–2 days.

### 2e. Android: upload the build yourself

`eas.json` has no Google service account yet, so the script builds the Android file (.aab) but doesn't upload it.

1. When the Android build is done, download the **.aab** from expo.dev → MinNabo → Builds → the Android build →
   **Download**.
2. Play Console → MinNabo → **Produksjon** → **Opprett ny versjon**.
3. Upload the .aab, write the version notes, then **Neste** → **Lagre** → **Send til gjennomgang**.

To make Android upload by itself next time: create a service account key in Google Cloud for the Play Console,
save the JSON file **outside git**, and add this to `eas.json` under `submit.production`:

```json
"android": { "serviceAccountKeyPath": "../keys/play-service-account.json", "track": "production" }
```

### Why not an over-the-air update

This version has new native packages (the Expo update) and a new version number. An over-the-air update
(`eas update`) only reaches phones that already run the same version, so this release needs real store builds.
Small fixes to 1.4.0 later can go over the air:

```bash
npx eas-cli update --channel production --message "Kort beskrivelse"
```

---

## 3. Website (minnaboapp.no)

The website code is already on GitHub (`minnaboweb`, branch `master`). Deploy it after the database (part 1).

### 3a. On the server

Log in to the server as you normally do (user `saber`), then:

```bash
sudo bash /webapps/bogdan/minnaboweb/deploy/deploy.sh
```

It fetches the new code, installs packages, builds the CSS, runs the website's own Django migrations (schema `web`
only, including `partners.0007_billing_plans`), adds new settings, collects static files, runs the safety check
and restarts the site. It ends with «Done – the website is running the new code.» If it doesn't, read the log:

```bash
sudo journalctl -u minnabo -n 60 --no-pager
```

### 3b. Once: the yearly partner prices in Stripe

The website build on 2026-12-30 added yearly payment. Create the prices in Stripe once:

```bash
sudo bash /webapps/bogdan/minnaboweb/deploy/manage.sh stripe_sync_products
```

### 3c. Check

- Open https://minnaboapp.no and the partner portal, and log in to the admin portal.
- `systemctl list-timers 'minnabo-*'` – the background jobs are listed with a next run time.

---

## Short checklist

- [ ] Backup taken, `test-migrations.sh` passes
- [ ] `npm run db:push`, cron job `minnabo-lift-holidays` is there, `npm run db:types`
- [ ] Edge functions deployed (if not done with 1.3)
- [ ] E-mail and phone sign-ups off in Supabase
- [ ] «Nytt i MinNabo» for the new version (only if it goes out as 1.4.0)
- [ ] `npm run release -- … --both`
- [ ] App Store Connect: build, text, new screenshots, sent for review
- [ ] Play Console: .aab uploaded, sent for review
- [ ] Server: `deploy.sh`, then `stripe_sync_products` once
