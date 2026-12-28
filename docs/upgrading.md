# Upgrading

Read the release's notes and [CHANGELOG.md](../CHANGELOG.md) first. In 0.x a patch release keeps what [public-api.md](public-api.md) lists, so the install, its apps and the links people were sent go on working, while a minor release may still change a part of it before 1.0.0, and this page then says what that release asks of an install. Moving to 0.2.0, the first release, from a checkout of `main` is [its own section](#to-020-from-main-or-the-010-line). Then back up the database and `.env` as your install guide says ([Docker](install-docker.md#backups), [your own server](install-bare-metal.md#backups)), so a rollback has something to go back to.

A rollback restores that backup, which brings back whatever was revoked or taken away after it: a key revoked since signs again, sessions ended since work again, and someone offboarded since can sign in again. So it restores it as [operations.md](operations.md#restoring-an-older-backup) restores an older backup, doing those again before anyone can sign in. Just before rolling back, export the audit log (an owner, in the console: Activity, then Export JSON Lines): the backup has none of its rows since, and they say what to do again. If a secret came out of `.env` since the backup, put it back first, as that restore's first part says.

## With Docker

In the install's folder, download the new release's `compose.yaml` and `env.example`, check them, and compare the example with your `.env`:

```sh
version=1.2.4
for file in compose.yaml env.example SHA256SUMS; do
    curl -fsSLO "https://github.com/lanyardphp/server/releases/download/v$version/$file"
done
sha256sum --check --ignore-missing SHA256SUMS
diff env.example .env
```

To check that `SHA256SUMS` and the new image are the release workflow's, run `gh attestation verify` on both, as [the install did](install-docker.md#download-the-release).

In `.env`, set `LANYARD_VERSION` to the new release and add any new setting the diff shows. Then pull the new image and start it:

```sh
docker compose pull
docker compose up -d --wait
```

The `migrate` service brings the database up to date before the app, the worker and the scheduler start again on the new image.

To roll back, download the old release's `compose.yaml` again and set `LANYARD_VERSION` back, then follow [the restore in operations.md](operations.md#restoring-an-older-backup) from where it stops the app: it puts the backup back, revokes again, shuts out again and signs everyone out before its last command starts the old release.

## On your own server

Download and check the new tarball, then unpack it beside the release in use and link it to the shared `.env` and `storage/`, as the install did:

<!-- check: download -->
```sh
version=1.2.4
curl -fsSLO "https://github.com/lanyardphp/server/releases/download/v$version/lanyard-server-$version.tar.gz"
curl -fsSLO "https://github.com/lanyardphp/server/releases/download/v$version/SHA256SUMS"
sha256sum --check --ignore-missing SHA256SUMS
```

To check that the tarball is the release workflow's, run `gh attestation verify` on it, as [the install did](install-bare-metal.md#download-the-release).

<!-- check: unpack -->
```sh
mkdir /srv/lanyard/releases/$version
tar -xzf lanyard-server-$version.tar.gz -C /srv/lanyard/releases/$version --strip-components=1
rm -r /srv/lanyard/releases/$version/api/storage
ln -s /srv/lanyard/shared/storage /srv/lanyard/releases/$version/api/storage
ln -s /srv/lanyard/shared/.env /srv/lanyard/releases/$version/api/.env
chown -R lanyard:lanyard /srv/lanyard/releases/$version/api/bootstrap/cache
chmod 750 /srv/lanyard/releases/$version/api/bootstrap/cache
```

Compare the release's `.env.example` with yours for new settings: `diff /srv/lanyard/releases/$version/.env.example /srv/lanyard/shared/.env`.

Then switch `current` to it, and reload FrankenPHP straight after. Each build's pages carry inline scripts whose hashes are in its Content-Security-Policy, and FrankenPHP reads those hashes, and the folder Laravel runs from, only when it loads its config. Until the reload, the new pages' scripts are refused and the app loads blank, while Laravel still runs the old release. Then bring the database up to date, cache the new release's settings, and restart the worker and the scheduler on it:

<!-- check: switch -->
```sh
ln -sfn releases/$version /srv/lanyard/current.next
mv -T /srv/lanyard/current.next /srv/lanyard/current
systemctl reload lanyard
cd /srv/lanyard/current/api
runuser -u lanyard -- php artisan migrate --force
runuser -u lanyard -- php artisan optimize
runuser -u lanyard -- php artisan queue:restart
systemctl restart lanyard-scheduler
```

`mv -T` swaps the link in one step, so nothing ever finds `current` missing. With nginx, reload nginx and PHP-FPM in place of `systemctl reload lanyard`: nginx reads the hashes in `csp.nginx.conf` only when it loads its config, and PHP-FPM may run the old release's files for a while after the switch. `queue:restart` lets the worker finish its job and stop, and systemd starts it again in the new release.

Keep the release before for a rollback, and remove older ones from `/srv/lanyard/releases` when you like.

To roll back, stop the services, switch `current` back the same way and cache the old release's settings (its version in place of the one below). With nginx, stop PHP-FPM in place of `lanyard`, and reload nginx after the switch, so it reads the old release's hashes:

<!-- check: rollback -->
```sh
systemctl stop lanyard lanyard-worker lanyard-scheduler
ln -sfn releases/1.2.3 /srv/lanyard/current.next
mv -T /srv/lanyard/current.next /srv/lanyard/current
cd /srv/lanyard/current/api
runuser -u lanyard -- php artisan optimize
```

Then restore the backup, since the new release's migrations may have changed the tables: follow [the restore in operations.md](operations.md#restoring-an-older-backup) from where it stops the services (they're stopped already). It revokes again, shuts out again and signs everyone out before it starts them in the old release.

## To 0.2.0, from `main` or the 0.1.0 line

0.2.0 is the first release. 0.1.0 named an internal line and was never published, so this is for an install running a checkout of `main`, or of the 0.1.0 line `main` carried from 2026-11-24, the starter kit (`lanyard/starter-kit`): a Laravel app at the root of its folder, with React and Inertia. [CHANGELOG.md](../CHANGELOG.md) lists what changed since. A release runs another way: the Laravel app is in `api/`, the Nuxt app's build serves every page, and the web server sends the Content-Security-Policy. So install 0.2.0 as [install-docker.md](install-docker.md) or [install-bare-metal.md](install-bare-metal.md) says, and bring the old install's data across:

- **The secrets.** Put the old `.env`'s `APP_KEY` and `LANYARD_SECRETS` in the new one: they open what the database encrypts ([operations.md](operations.md#rotating-lanyard_secrets) says what each covers). Fill in the rest as the guide says. `CSP_ENFORCE`, `CSP_REPORT_URI` and `VITE_APP_NAME` are no longer read; [environment.md](environment.md) lists what is.
- **The database**, on PostgreSQL, which a release runs on. Its tables carry over: 0.2.0's migrations only add to the 0.1.0 line's (Keyring 0.8.2's three, `users.disabled_at`, and Lanyard's audit log, admin roles, retired apps and access reviews), and the install runs them on every start with Docker, and in its "Set up the database" on your own server. On your own server, name the old database in `.env` (`DB_HOST` and the rest) in place of making a new one. With Docker, restore a dump of the old database (`pg_dump --format=custom`) into the `db` service after the guide's [Start it](install-docker.md#start-it) and before its [The first admin](install-docker.md#the-first-admin): a restore makes the database again, so whatever was made in it first is gone. Restore it as the guide's [Backups](install-docker.md#backups) section restores one, with one change: the old tables belong to the old install's database user (`postgres` in the 0.1.0 line's `.env.example`), which the `db` service doesn't have, so its `pg_restore` line becomes `docker compose exec -T db sh -c 'pg_restore --no-owner --no-privileges --username="$POSTGRES_USER" --dbname="$POSTGRES_DB"' <old.dump`, and the tables then belong to the service's own user.
- **The first owner.** The 0.1.0 line had no console, so nobody there holds an admin role: make one as the guide's first admin is made (`lanyard:admin grant`, then the activation page).
