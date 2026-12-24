# Operations

What to do on the server itself when the console can't help: getting back in, the signing keys, rotating the secrets and restoring a backup. With Docker, run the commands in the folder that holds `compose.yaml`; on your own server, as root, as the install guide's are (artisan runs as `lanyard` in `/srv/lanyard/current/api`). The comment above each command block names it: `bin/ci/compose-smoke` runs those for Docker as written and `bin/ci/bare-metal-check` those for your own server.

## Break-glass

When nobody can act as an owner in the console: the only owners lost their second factor, say, or nobody is eligible to be an owner any more. Whoever can run commands on the server can already do anything Lanyard can, so the way back in starts there, and the audit log keeps each part of it.

For the person who'll be the owner (`you@example.com` below), in this order:

1. See who may be an owner. If they aren't eligible to be one, make them eligible. `lanyard:admin grant` refuses an address that hasn't been checked yet.
2. If they lost their second factor, reset their sign-in methods: every one but the password goes (recovery codes too), and they're signed out everywhere. Check it's them asking first, outside Lanyard, in person or on a call you made: whoever has their password can add a second factor once the methods are gone. They're emailed about each one removed.
3. They sign in with their password and add a second factor. They may have to choose a new password before anything else.
4. Make them an owner for an hour. This skips the console's verification from the last few minutes, writes `break_glass_activated` with the reason to the audit log, logs an alert, and every admin page says so while it lasts. The console still asks them to sign in with a second factor and to verify again.
5. In the console, fix what locked everyone out, and let a second person be an owner (Admin roles) so one lost phone can't do it again. The hour ends on its own, and nothing of it is left after.

### With Docker

<!-- check: docker-admin-list -->
```sh
docker compose exec app php api/artisan lanyard:admin list
```

<!-- check: docker-admin-grant -->
```sh
docker compose exec app php api/artisan lanyard:admin grant you@example.com owner
```

<!-- check: docker-factors-reset -->
```sh
docker compose exec app php api/artisan factors:reset you@example.com --reason="Lost their phone, checked on a call"
```

<!-- check: docker-break-glass -->
```sh
docker compose exec app php api/artisan lanyard:break-glass you@example.com --reason="No owner could sign in"
```

### On your own server

<!-- check: bare-metal-admin-list -->
```sh
cd /srv/lanyard/current/api
runuser -u lanyard -- php artisan lanyard:admin list
```

<!-- check: bare-metal-admin-grant -->
```sh
cd /srv/lanyard/current/api
runuser -u lanyard -- php artisan lanyard:admin grant you@example.com owner
```

<!-- check: bare-metal-factors-reset -->
```sh
cd /srv/lanyard/current/api
runuser -u lanyard -- php artisan factors:reset you@example.com --reason="Lost their phone, checked on a call"
```

<!-- check: bare-metal-break-glass -->
```sh
cd /srv/lanyard/current/api
runuser -u lanyard -- php artisan lanyard:break-glass you@example.com --reason="No owner could sign in"
```

An owner resets someone else's sign-in methods from their page in the console instead (People, then "Reset sign-in methods…"), as does an access admin over everything for someone who isn't an admin.

## After changing .env

Start the app again on the new values. With Docker:

<!-- check: docker-env-apply -->
```sh
docker compose up -d --wait
```

On your own server, cache the settings again and restart the three services (with nginx, PHP-FPM in place of `lanyard`):

<!-- check: bare-metal-env-apply -->
```sh
cd /srv/lanyard/current/api
runuser -u lanyard -- php artisan optimize
systemctl restart lanyard lanyard-worker lanyard-scheduler
```

## Signing keys

Lanyard signs ID tokens, logout tokens and security events with keys of its own, kept in the database with their private halves encrypted under `LANYARD_SECRETS`. The JWKS at `/oauth/jwks` publishes the next key, the current one and the retired ones, each until the first rotation a week after it retired (`LANYARD_RETIRED_KEY_RETENTION_HOURS`), and an app may keep its copy for an hour. The scheduler rotates them every month: the next key becomes current, the current one is retired and a new next one is made. To rotate them sooner, as the schedule does:

<!-- check: docker-keys-rotate -->
```sh
docker compose exec app php api/artisan lanyard:keys:rotate --unless-too-soon
```

<!-- check: bare-metal-keys-rotate -->
```sh
cd /srv/lanyard/current/api
runuser -u lanyard -- php artisan lanyard:keys:rotate --unless-too-soon
```

Within an hour of the last rotation it changes nothing and says when to run it again: an app may not have the next key yet.

### Revoking a key that may have leaked

Revoke it by its `kid`, which the JWKS lists and the header of everything it signed names (the one below is an example):

<!-- check: docker-keys-revoke -->
```sh
docker compose exec app php api/artisan lanyard:keys:revoke Jh2nT0yVwq9rK3LmP8sXc4bZf6aE1uDgH5iO7jQkR0w
```

<!-- check: bare-metal-keys-revoke -->
```sh
cd /srv/lanyard/current/api
runuser -u lanyard -- php artisan lanyard:keys:revoke Jh2nT0yVwq9rK3LmP8sXc4bZf6aE1uDgH5iO7jQkR0w
```

It leaves the JWKS at once, nothing signs with it again and Lanyard accepts no `id_token_hint` it signed; a current key is replaced by the next one, which the apps already have. Then ask every app to fetch the JWKS again: until its copy runs out, an hour at most, an app still accepts ID tokens and logout tokens forged with the revoked key, so whoever holds it can sign in there as anyone.

A private half is stored encrypted, so it leaks with the database and `LANYARD_SECRETS` together, or from the running server, and then every key leaked. Then put a new secret first in `LANYARD_SECRETS` and start the app on it (below), revoke every key, the next one first, so its replacement is made under the new secret, then the current one, then each retired one, rotate `APP_KEY` as well if it leaked from the running server, and sign everyone out (`keyring:sign-out --all --force`). [Host operations](https://github.com/lanyardphp/lanyard/blob/main/docs/host-operations.md#signing-keys) gives the whole order and why, and when the old secret and the old `APP_KEY` can come out.

## Rotating `LANYARD_SECRETS`

`LANYARD_SECRETS` MACs and encrypts what Lanyard makes: access and refresh tokens, codes, invitation links, the signing keys' private halves and the IdP sessions' handles among them. Every secret in the list is read, and the first one makes everything new.

1. Make a new secret as the install did (`openssl rand -base64 32`) and put it first in `.env`, with an ID of its own: `LANYARD_SECRETS=2:<new>,1:<old>`.
2. Start the app on the new `.env` (above), then rotate the signing keys (above), which encrypts each one again under the new secret. If it says it's too soon, run it again when it says.
3. Leave the old secret in the list until nothing made with it is still in use: IdP sessions and the refresh tokens issued in them last 30 days at most (Keyring's limit on a session), invitation links 7 days, and an app's security event stream keeps its authorization header until the app makes the stream again. [Host operations](https://github.com/lanyardphp/lanyard/blob/main/docs/host-operations.md#rotating-lanyard_secrets) lists each and how to check.
4. Take it out of `.env` and start the app again.

## Rotating `APP_KEY`

`APP_KEY` encrypts what Keyring keeps secret, each authenticator app's secret among them, keys the hashes that find sessions and check recovery codes, and encrypts Laravel's cookies and signs its links.

1. Make a new key: `base64:` and 32 random bytes (`openssl rand -base64 32`). In `.env`, put it in `APP_KEY` and the old key in `APP_PREVIOUS_KEYS` (comma-separated, newest first, if you keep more than one).
2. Start the app on the new `.env` (above).

Then leave the old key in `APP_PREVIOUS_KEYS`: what was made under it only works while it's listed. Taken out, the next `lanyard:sweep`, within a minute, ends every session from before and signs everyone out of every app, authenticator apps set up before stop working, and so do recovery codes made before. It can come out once the sessions from before are over (30 days at most), everyone with an authenticator app from before has set it up again or had their sign-in methods reset (`factors:reset`, under Break-glass), and everyone with recovery codes from before has made new ones. A leaked key has to come out that way as soon as it can, since while it's listed whoever holds it can forge signed links and cookies.

## Restoring an older backup

A dump brings everything back as it was when it was taken. A signing key revoked since is in the JWKS and signs again, tokens revoked and sessions ended since work again, someone offboarded since can sign in again with their groups, apps and admin roles, and whatever else was taken away since is back. The audit log's rows since the dump are gone. So export the audit log more often than you dump the database (an owner, in the console: Activity, then Export JSON Lines) and keep the exports off the server: the newest one says what to do again. [Host operations](https://github.com/lanyardphp/lanyard/blob/main/docs/host-operations.md#backing-up-and-restoring) lists everything a restore brings back.

Restore it in this order, before anyone can sign in again:

1. Give the app the secrets the dump was made under. If it's older than a rotation of `LANYARD_SECRETS` whose old secret has come out of `.env` since, put that secret back behind the current one; if it's older than a rotation of `APP_KEY` whose old key has come out, put that key back in `APP_PREVIOUS_KEYS`. Then start the app on the new `.env` (After changing .env, above). Without its secret, the dump's signing keys, IdP sessions, refresh tokens and streams' authorization headers can't be read; without its key, its authenticator apps and recovery codes stop working. Afterwards each comes out again as its rotation says (for `LANYARD_SECRETS`, from rotating the signing keys on).
2. Stop the app, the worker and the scheduler, put the dump back (its name in place of the one below) and bring its tables up to date.
3. Revoke again each key the export shows revoked since the dump (a `signing_key_revoked` row, its `kid` in `details`), one command each.
4. Shut out again each person the export shows offboarded since the dump (a `person_offboarded` row, by its `user_id`), their IDs in place of the ones below.
5. Sign everyone out, then start it all. Every session ends, and with each one every access and refresh token issued in it; the worker then sends the apps their logout tokens.
6. As an owner in the console, do again the rest of what the export has since the dump, in its order, those that took something away first: offboard again each person shut out above (People), which takes away their groups, apps, consents and admin roles again, remove each member and each assignment again, turn each setting off again, and reset again the sign-in methods of each person with a `factors_reset` row. [Host operations](https://github.com/lanyardphp/lanyard/blob/main/docs/host-operations.md#backing-up-and-restoring) goes through each kind of row. Ask the apps to fetch the JWKS again if a key was revoked again, and ask everyone who changed a password or an email address since the dump to change it again, and to make new recovery codes if they used one.

### With Docker

<!-- check: docker-restore -->
```sh
docker compose stop app worker scheduler
docker compose exec -T db sh -c 'dropdb --username="$POSTGRES_USER" --force "$POSTGRES_DB" && createdb --username="$POSTGRES_USER" "$POSTGRES_DB"'
docker compose exec -T db sh -c 'pg_restore --username="$POSTGRES_USER" --dbname="$POSTGRES_DB"' <lanyard-2026-12-19.dump
docker compose run --rm migrate
```

<!-- check: docker-restore-revoke-key -->
```sh
docker compose run --rm --no-deps app php api/artisan lanyard:keys:revoke Jh2nT0yVwq9rK3LmP8sXc4bZf6aE1uDgH5iO7jQkR0w
```

<!-- check: docker-restore-shut-out -->
```sh
echo "update users set disabled_at = now() at time zone 'utc' where id in (42, 57)" | docker compose exec -T db sh -c 'psql --username="$POSTGRES_USER" --dbname="$POSTGRES_DB" --set=ON_ERROR_STOP=1'
```

<!-- check: docker-restore-start -->
```sh
docker compose run --rm --no-deps app php api/artisan keyring:sign-out --all --force
docker compose up -d --wait
```

### On your own server

With nginx, stop PHP-FPM in place of `lanyard`, and start it again last: while it runs it serves the restored database.

<!-- check: bare-metal-restore -->
```sh
systemctl stop lanyard lanyard-worker lanyard-scheduler
runuser -u postgres -- dropdb --force lanyard
runuser -u postgres -- createdb --owner=lanyard lanyard
runuser -u postgres -- pg_restore --dbname=lanyard </srv/lanyard/backups/lanyard-2026-12-19.dump
cd /srv/lanyard/current/api
runuser -u lanyard -- php artisan migrate --force
```

<!-- check: bare-metal-restore-revoke-key -->
```sh
cd /srv/lanyard/current/api
runuser -u lanyard -- php artisan lanyard:keys:revoke Jh2nT0yVwq9rK3LmP8sXc4bZf6aE1uDgH5iO7jQkR0w
```

<!-- check: bare-metal-restore-shut-out -->
```sh
echo "update users set disabled_at = now() at time zone 'utc' where id in (42, 57)" | runuser -u postgres -- psql --dbname=lanyard --set=ON_ERROR_STOP=1
```

<!-- check: bare-metal-restore-start -->
```sh
cd /srv/lanyard/current/api
runuser -u lanyard -- php artisan keyring:sign-out --all --force
systemctl start lanyard lanyard-worker lanyard-scheduler
```
