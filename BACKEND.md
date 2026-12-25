# MinNabo Backend (Supabase)

The app runs against a hosted Supabase project.
Project ref: **`hvxuzvhzsaocsnwznsai`** — `https://hvxuzvhzsaocsnwznsai.supabase.co`

Login is **Vipps only** (product rule 3). There is no e-mail, phone or password login,
no OTP and no demo password accounts.

## 0. Running the app without the backend

`npm run test-login` runs the app in a browser at `http://localhost:8200` with a test
login and demo data (`dev/test-login/`, swapped in by `metro.config.js` only when
`MINNABO_TEST_LOGIN=1`). Nothing reaches Supabase, Vipps or real users, and it is never
part of a store build. Add demo examples for new features to `dev/test-login/client.ts`.

---

## 1. Environment

Copy `.env.example` → `.env` (gitignored) and fill in:

| Var | Where to get it | Used by |
|---|---|---|
| `EXPO_PUBLIC_SUPABASE_URL` | Project Settings → API → Project URL | the app (bundled) |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | Project Settings → API → publishable key (`sb_publishable_…`) | the app (bundled) |
| `SUPABASE_DB_PASSWORD` | Project Settings → Database → password | `supabase link` / `db push` |
| `SUPABASE_DB_URL` | Project Settings → Database → Connection string (Direct), with the password inlined | `psql` |
| `SUPABASE_SERVICE_ROLE_KEY` | Project Settings → API → service_role / secret key (`sb_secret_…`) | `scripts/test-backend.ts` |
| `SUPABASE_ACCESS_TOKEN` | supabase.com/dashboard/account/tokens | the CLI (or run `npx supabase login` instead) |

`EXPO_PUBLIC_*` are the only vars that reach the app bundle. The rest are used
only by the CLI and the `scripts/`; nothing under `src/` or `app/` imports them.

---

## 2. Link the project

```bash
set -a; source .env; set +a
npx supabase login            # once, if SUPABASE_ACCESS_TOKEN is not set
npx supabase link --project-ref hvxuzvhzsaocsnwznsai --password "$SUPABASE_DB_PASSWORD"
```

---

## 3. Migrations

`supabase/migrations/` (0001 → 0114) is the source of truth. Each file starts with a
comment saying what it adds and why. `app-schema.sql` is a reference dump of the result
(regenerate it after a migration; never run it against the project).

Before pushing, load every migration into a throwaway Postgres and run the behaviour
checks as real signed-in users:

```bash
bash scripts/test-migrations.sh      # ends with ALL CHECKS PASSED
```

Add a check to `supabase/tests/new_features_checks.sql` with every migration.
Then apply and regenerate the TS types:

```bash
set -a; source .env; set +a
npm run db:push
npm run db:types      # writes src/lib/database.types.ts
```

`0054_website.sql` and `0062_website.sql` come from the website repo (minnaboweb).

To make someone an admin: `update profiles set role = 'admin' where id = '<uuid>';`

---

## 4. Accounts and youth rules

- **`vipps-login`** (edge function) runs the Vipps login (app-to-app, PKCE). It needs a
  birth date from Vipps, refuses under 15, refuses suspended accounts and closed
  registration (`app_settings` `platform.registration_open`), creates the user with an
  internal `<uuid>@vipps.minnabo.invalid` address and stores the Vipps details in
  `profile_private`. The app turns the returned token into a session (`src/auth/vipps.ts`).
- **Only Vipps creates accounts:** a trigger on `auth.users` (0114) refuses any user that
  Supabase Auth creates without that internal address, so e-mail or phone sign-up with the
  public key can't skip the age check. Also keep **Authentication → Providers → Email /
  Phone sign-ups** switched off in the dashboard.
- **Youth (under 18):** `is_youth()` reads the birth date in `profile_private`. Triggers and
  RPCs refuse what a youth account may not do (0038, 0084, 0094, 0114). The app only
  mirrors these rules.

---

## 5. Edge functions

```bash
npx supabase functions deploy <name> --no-verify-jwt
```

| Function | What it does | Auth |
|---|---|---|
| `vipps-login` | Vipps login + account creation (see §4) | none (Vipps code + PKCE) |
| `delete-account` | Deletes the caller's account (Innstillinger → Slett konto) | caller's JWT |
| `send-push` | Sends push notifications from the `notifications` queue | `x-push-secret` |
| `retention` | Nightly clean-up that keeps the storage periods in Personvern | `x-push-secret` |
| `snow-alert` | Snow warnings for snømåking | `x-push-secret` |
| `link-preview` | Link cards in chat (private addresses blocked) | caller's JWT |
| `translate-message`, `transcribe`, `draft-from-photo` | «Vis på norsk», talemelding to text, Legg ut from a photo | caller's JWT |

`PUSH_SECRET` is set with `npx supabase secrets set PUSH_SECRET=<random string>`, and the
same value goes in the `app_secrets` row `push_secret` (see 0039).

---

## 6. Realtime

Publication `supabase_realtime` includes `messages`, `conversations`,
`conversation_participants`, `proposals` and `notifications` (chat and Innboks), plus
`app_settings`, `categories`, `kommuner`, `partners`, `partner_placements` and
`donation_records`, so changes made on the website show up in the app at once. The client
subscribes via `src/api/realtime.ts`.

---

## 7. Tests

- **Unit / component:** `npm test` — runs against the in-memory mock client, never the network.
- **Database:** `bash scripts/test-migrations.sh` — see §3.
- **State-machine parity:** `tests/domain/proposalMachineParity.test.ts` asserts the
  plpgsql `proposal_next()` matches `src/domain/proposalMachine.ts`. Update both when the
  rules change.
- **Backend integration:** `npm run test:backend` — creates throwaway users with the
  service-role key, checks RLS boundaries and the proposal lifecycle against the live
  project, then deletes them. Needs a populated `.env`.

---

## 8. Manual QA — the two end-to-end flows

Use two Vipps accounts on two phones (or a phone + a TestFlight/emulator build).

**Flow 1 — oppdrag → tilbud → avtale → fullført → vurdering**
1. Account A: Legg ut → «Jeg trenger hjelp» → publish an oppdrag.
2. Account B: open it → send a tilbud.
3. Account A: Mottatte tilbud → open the tilbud → Godta → Avtale.
4. Both: mark the job as done, then leave a review. Check it shows on the other's profile.

**Flow 2 — «Tilbyr hjelp» → chat → tilbud from the helper → avtale**
1. Account A: Legg ut → «Jeg kan hjelpe» → publish an offer.
2. Account B: open it → «Spør om hjelp» → chat opens.
3. Account A (the helper) sends the tilbud in the chat → Account B accepts → Avtale.
   The offer stays open for the next person.

Check along the way: new messages and tilbud appear live without refresh; push
notifications arrive; a non-participant opening `/chat/<id>` gets "no access".
