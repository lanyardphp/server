# Upgrading

Read the release's notes and [CHANGELOG.md](../CHANGELOG.md) first: before 1.0, a minor release may break things. Then back up the database and `.env` as your install guide says ([Docker](install-docker.md#backups), [your own server](install-bare-metal.md#backups)), so a rollback has something to go back to.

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
