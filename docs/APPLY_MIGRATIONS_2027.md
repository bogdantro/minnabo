# Applying the final-2027 migrations to the live database

The final-2027 build added 15 migrations, 0120 to 0185 (plus 0190 for videos). Until now they have only run in the throwaway test
database (`bash scripts/test-migrations.sh`). This is the order to put them on the hosted Supabase project
(`hvxuzvhzsaocsnwznsai`). It takes about 10 minutes. Run every command from the project folder in **Git Bash**.

`db push` sends **every** migration the live database doesn't have yet, in number order. If migration 0114
(the security review) was never pushed, it goes first in the same run. That is fine and intended.

## 1. Before you start

1. **Take a backup.** Supabase dashboard → Database → Backups. Check that last night's backup is there. On the
   free plan, download one first with `npx supabase db dump -f backup-before-2027.sql`.
2. **Check that the test still passes.** It uses the portable Postgres in the website folder, so Docker is not needed:

   ```bash
   bash scripts/test-migrations.sh
   ```

   It must end with `ALL CHECKS PASSED`. If it doesn't, stop and send me the output.

## 2. Connect to the project (skip if you did it before)

```bash
set -a; source .env; set +a
npx supabase login            # only if SUPABASE_ACCESS_TOKEN is not in .env
npx supabase link --project-ref hvxuzvhzsaocsnwznsai --password "$SUPABASE_DB_PASSWORD"
```

## 3. See what will be sent

```bash
npx supabase migration list
```

The **Remote** column is empty for the migrations that are still missing. Expect 0120, 0125, 0130, 0131, 0135,
0140, 0155, 0156, 0160, 0165, 0166, 0175, 0176, 0180, 0185, 0190 and 0191, plus 0114 if it was never pushed. Nothing below
0114 should be missing. If something is, stop and tell me.

## 4. Push

```bash
npm run db:push
```

Answer `Y` when it lists the files. Each migration runs in its own transaction. If one fails, it is rolled back
and the ones after it are not run. Send me the error, fix it, and run `npm run db:push` again. It continues from
the migration that failed.

## 5. Check it worked

1. Run `npx supabase migration list` again. Every row should have a Remote value.
2. **The new timed job.** 0125 adds `minnabo-lift-holidays`, which ends «Feriemodus» by itself every 10 minutes.
   In SQL Editor run:

   ```sql
   select jobname, schedule, active from cron.job order by jobname;
   ```

   `minnabo-lift-holidays` must be there and active. So must the older jobs `minnabo-tidy-notices` and
   `minnabo-repeat-visits`.
3. **Update the app's database types** (keeps the code in step with the live schema):

   ```bash
   npm run db:types
   ```

   If this changes `src/lib/database.types.ts`, run `npm run typecheck`. Tell me if it reports errors.

## 6. Edge functions (only if not deployed since App 1.3)

These four functions changed after the version on `main` before today. If they were already deployed with App
1.3, skip this step. Deploying again does no harm.

```bash
npx supabase functions deploy send-push --no-verify-jwt
npx supabase functions deploy link-preview
npx supabase functions deploy draft-from-photo
npx supabase functions deploy translate-message
```

## 7. In the Supabase dashboard (from the security review, 0114)

Authentication → Sign In / Providers: turn **e-mail** and **phone** sign-ups **off**. Only Vipps creates
accounts. The 0114 trigger already blocks the others, but turning them off removes the doors as well.

**Upload limit for videos (0190).** Storage → Settings → *Upload file size limit*: set it to at least
**100 MB**. Videos of up to a minute (and 100 MB) can now be added wherever photos can. The buckets allow 100 MB,
but this project-wide limit wins: on the free plan it is fixed at 50 MB, so bigger videos fail until the
project is on the Pro plan. Videos also use more storage than photos; keep an eye on Storage usage the first weeks.

## 8. Then the app and the website

- **App:** the new screens need the new database. Push the database first, then release the app build
  (`npm run release`, see `scripts/release.ts`). An older app keeps working against the new database. Every
  migration only adds things or relaxes a check.
- **Website (minnaboweb):** deploy after the database too, once its open final-2027 rows are done.

## If something goes wrong

The migrations only add tables, columns and functions, or replace a function with a new version. None of them
deletes data. The safest way back is the backup from step 1. Don't undo a migration by hand. Send me the error
instead.

## «Selges» and replies on oppslag (0191)

`0191_oppslag_selges.sql` goes up with the others in `npm run db:push`: the sale fields on oppslag, «Merk som solgt»,
chat with the seller (youth too), and a varsel by name to the person whose comment you answer. Nothing to set in
the dashboard. Run `npm run db:types` afterwards.

## Videos (0190)

`0190_media_videos.sql` goes up with the others in `npm run db:push`. After that, open the Supabase dashboard →
Storage → Settings and set «Upload file size limit» to at least 100 MB. The free plan stops at 50 MB, so a video
between 50 and 100 MB fails until the limit is raised (or the plan allows it).
