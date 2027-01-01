# Install on your own server

A release's tarball, `lanyard-server-X.Y.Z.tar.gz`, holds the app ready to run: `api/` with its PHP dependencies installed, the Nuxt app's build with the headers its pages need, `docker/`'s Caddyfile and `LICENSE`, plus `.env.example`. So a server needs PHP and a web server, but neither Composer nor Node. To run Lanyard with Docker instead, see [install-docker.md](install-docker.md); [upgrading.md](upgrading.md) moves an install to a new release.

The commands below are for a Linux server with systemd, run as root. They keep each release in a folder of its own under `/srv/lanyard/releases`, with `/srv/lanyard/current` linking to the one in use and `.env` and `storage/` shared between them, and run Lanyard as a user of its own, `lanyard`. `bin/ci/bare-metal-check` runs the ones whose block has a name in the comment above it, as written, in a plain FrankenPHP container, with SQLite in place of PostgreSQL and Valkey.

## What the server needs

- PHP 8.5 or later, for the console commands, the queue worker and the scheduler, with these extensions: `ctype`, `curl`, `date`, `dom`, `fileinfo`, `filter`, `hash`, `iconv`, `json`, `libxml`, `mbstring`, `openssl`, `pcntl`, `pcre`, `pdo_pgsql`, `redis`, `session`, `sodium` and `tokenizer`. `php -m` lists the ones yours has. Use PHP's production settings (`php.ini-production`), with OPcache on.
- PostgreSQL 18.
- Valkey, or Redis, for the cache, rate limits and locks. Leave `maxmemory` unset, so nothing is evicted, and set `appendonly yes` in its config, so it keeps them over a restart. On a server that caps its memory, sign-ins answer 500 once it's full, until entries expire.
- A web server: [FrankenPHP](https://frankenphp.dev/docs/) 1.14 or later, built on PHP 8.5 or later with the same extensions (its static binary has them), or nginx with PHP-FPM ([below](#nginx-and-php-fpm-instead)).
- A host name for Lanyard, such as `id.example.com`, whose DNS record points at the server, with ports 80 and 443 open to the internet. It becomes the issuer that apps see, so pick one you'll keep. Its pages send HSTS with `includeSubDomains`, so for a year after opening one, a browser goes to that host and every subdomain of it over HTTPS only: give Lanyard a host of its own, not a domain whose subdomains serve plain HTTP.
- An SMTP server Lanyard can send from.

If FrankenPHP's static binary is the only PHP on the server, write `frankenphp php-cli` wherever this page says `php`.

## Download the release

Pick a release on [the releases page](https://github.com/lanyardphp/server/releases) and check the tarball against its `SHA256SUMS`:

<!-- check: download -->
```sh
version=1.2.3
curl -fsSLO "https://github.com/lanyardphp/server/releases/download/v$version/lanyard-server-$version.tar.gz"
curl -fsSLO "https://github.com/lanyardphp/server/releases/download/v$version/SHA256SUMS"
sha256sum --check --ignore-missing SHA256SUMS
```

To check that the tarball is the release workflow's own, built at the tag, run `gh attestation verify lanyard-server-$version.tar.gz --repo lanyardphp/server --signer-workflow lanyardphp/server/.github/workflows/release.yml --source-ref refs/tags/v$version` with the [GitHub CLI](https://cli.github.com/), signed in.

## Unpack it

Make the `lanyard` user, whose home keeps FrankenPHP's certificates, then unpack the release beside the shared folder. Every file in the tarball is root's, and the app only reads them; it writes to the shared `storage/`, and its `.env` is readable by it alone. So is each release's `api/bootstrap/cache`, which holds the caches it makes, `.env`'s settings among them:

<!-- check: unpack -->
```sh
useradd --system --create-home --home-dir /var/lib/lanyard --shell /usr/sbin/nologin lanyard
mkdir -p /srv/lanyard/releases/$version /srv/lanyard/shared
tar -xzf lanyard-server-$version.tar.gz -C /srv/lanyard/releases/$version --strip-components=1
cp -R /srv/lanyard/releases/$version/api/storage /srv/lanyard/shared/storage
cp /srv/lanyard/releases/$version/.env.example /srv/lanyard/shared/.env
chown -R lanyard:lanyard /srv/lanyard/shared/storage
chown root:lanyard /srv/lanyard/shared/.env
chmod 640 /srv/lanyard/shared/.env
```

Then link the release to them, and make it the current one:

<!-- check: link -->
```sh
rm -r /srv/lanyard/releases/$version/api/storage
ln -s /srv/lanyard/shared/storage /srv/lanyard/releases/$version/api/storage
ln -s /srv/lanyard/shared/.env /srv/lanyard/releases/$version/api/.env
chown -R lanyard:lanyard /srv/lanyard/releases/$version/api/bootstrap/cache
chmod 750 /srv/lanyard/releases/$version/api/bootstrap/cache
ln -sfn releases/$version /srv/lanyard/current
```

## Fill in .env

Make the three secrets:

<!-- check: secrets -->
```sh
echo "APP_KEY=base64:$(openssl rand -base64 32)"
echo "LANYARD_SECRETS=1:$(openssl rand -base64 32)"
echo "DB_PASSWORD=$(openssl rand -hex 24)"
```

Put the three lines this prints in `/srv/lanyard/shared/.env`, in place of its empty `APP_KEY=`, `LANYARD_SECRETS=` and `DB_PASSWORD=`, and keep a copy of the file somewhere safe: without `APP_KEY` and `LANYARD_SECRETS`, nothing in the database that they encrypt can be read again, the signing keys included. The file is the one `compose.yaml` reads, so it needs these changes on a server of its own:

- `DB_HOST` and `REDIS_HOST`: where PostgreSQL and Valkey listen, `127.0.0.1` on this server.
- `APP_URL`: the site's address, `https://id.example.com`. `SERVER_NAME` goes in FrankenPHP's service below instead, and `LANYARD_VERSION`, `HTTP_PORT` and `HTTPS_PORT` are only for Compose.
- `MAIL_HOST`, `MAIL_PORT`, `MAIL_USERNAME`, `MAIL_PASSWORD` and `MAIL_FROM_ADDRESS` for your SMTP server. No mail goes out while `MAIL_FROM_ADDRESS` is empty.
- `KEYRING_SUPPORT_CONTACT`, a line of your own: where people reach you about their account (a URL or an email address), named in the security emails. Without it they name `support@example.com`.

[environment.md](environment.md) lists every other setting.

Make the database's user, with `DB_PASSWORD` as its password when asked, and its database:

```sh
runuser -u postgres -- createuser --pwprompt lanyard
runuser -u postgres -- createdb --owner=lanyard lanyard
```

## Set up the database

Make the tables and the first signing keys, and cache the app's settings and routes:

<!-- check: migrate -->
```sh
cd /srv/lanyard/current/api
runuser -u lanyard -- php artisan migrate --force
runuser -u lanyard -- php artisan lanyard:keys:rotate --if-missing
runuser -u lanyard -- php artisan optimize
```

`lanyard:keys:rotate --if-missing` makes the keys only when there are none. `optimize` reads `.env` into its cache, so run it again after changing `.env`, then restart the three services below. Never run `cache:clear` or `optimize:clear`: they empty the cache, which holds Keyring's rate limits, its risk locks and the mark of the browsers people told it to forget.

## Serve it with FrankenPHP

FrankenPHP runs the tarball's `docker/Caddyfile`, which serves Laravel on the paths it answers and the Nuxt app's build on every other, with the build's Content-Security-Policy, and gets the site's certificate for `SERVER_NAME`. Its admin API, which `systemctl reload lanyard` goes through, listens on a socket in `/run/lanyard` that only `lanyard` can open: on its default, `localhost:2019`, any account on the server could load a config of its own into it. Save this as `/etc/systemd/system/lanyard.service`, with your host name:

<!-- check: /etc/systemd/system/lanyard.service -->
```ini
[Unit]
Description=Lanyard
After=network-online.target
Wants=network-online.target

[Service]
User=lanyard
Group=lanyard
Environment=SERVER_NAME=id.example.com
Environment=LANYARD_ROOT=/srv/lanyard/current
Environment=CADDY_ADMIN=unix//run/lanyard/admin.sock
RuntimeDirectory=lanyard
RuntimeDirectoryMode=0700
ExecStart=frankenphp run --config /srv/lanyard/current/docker/Caddyfile --adapter caddyfile
ExecReload=frankenphp reload --config /srv/lanyard/current/docker/Caddyfile --adapter caddyfile --force
AmbientCapabilities=CAP_NET_BIND_SERVICE
Restart=on-failure
TimeoutStopSec=5s

[Install]
WantedBy=multi-user.target
```

The queue worker, as `/etc/systemd/system/lanyard-worker.service`:

<!-- check: /etc/systemd/system/lanyard-worker.service -->
```ini
[Unit]
Description=Lanyard queue worker
After=network-online.target

[Service]
User=lanyard
Group=lanyard
WorkingDirectory=/srv/lanyard/current/api
ExecStart=php artisan queue:work --tries=3 --max-time=3600
Restart=always
RestartSec=5s

[Install]
WantedBy=multi-user.target
```

And the scheduler, which runs Lanyard's sweeps, pruning and key rotation, as `/etc/systemd/system/lanyard-scheduler.service`:

<!-- check: /etc/systemd/system/lanyard-scheduler.service -->
```ini
[Unit]
Description=Lanyard scheduler
After=network-online.target

[Service]
User=lanyard
Group=lanyard
WorkingDirectory=/srv/lanyard/current/api
ExecStart=php artisan schedule:work
Restart=always
RestartSec=5s

[Install]
WantedBy=multi-user.target
```

If FrankenPHP came with a service of its own (its deb and rpm packages have `frankenphp.service`), it holds ports 80 and 443 too: `systemctl disable --now frankenphp`. Then start Lanyard's:

<!-- check: start -->
```sh
systemctl daemon-reload
systemctl enable --now lanyard lanyard-worker lanyard-scheduler
```

`https://id.example.com/ready` answers 200 once it's up. Everything logs to the journal: `journalctl -u lanyard -u lanyard-worker -u lanyard-scheduler`.

## nginx and PHP-FPM instead

[`docs/nginx.conf`](nginx.conf), from the release's tag, serves the same split with nginx: Laravel on the paths `docker/caddy/laravel-paths` lists, through PHP-FPM, and the Nuxt app's build on every other, with the headers the build writes for nginx (`web/.output/csp.nginx.conf` and `csp.nginx.http.conf`). Put your host name, certificate and PHP-FPM socket in it, and run PHP-FPM's pool as `lanyard` (`user` and `group`), with its socket readable by nginx. The worker and the scheduler are the services above. nginx reads the build's hashes only when it loads its config, so reload it (and PHP-FPM) after each new release, as [upgrading.md](upgrading.md) says.

## The first admin

Invite yourself:

```sh
cd /srv/lanyard/current/api
runuser -u lanyard -- php artisan invite you@example.com
```

This prints an invitation link. Open it and make an account with that address (the invitation holds for it alone), then open the link in the email that checks the address and sign in. Lanyard asks for a second factor before anything else, so add one: an owner needs one whatever `LANYARD_OPTIONAL_SECOND_FACTOR` says. Then make yourself eligible to be an owner:

```sh
runuser -u lanyard -- php artisan lanyard:admin grant you@example.com owner
```

`lanyard:admin grant` refuses an address that hasn't been checked yet. Nobody is an admin all the time, owners included: each takes a role for a while, with a reason the audit log keeps. Open `/admin`, which sends you to the activation page, and pick Owner, how long and why, verifying again when asked. When its time is up, the console sends you back there. With standing admin roles ([environment.md](environment.md#standing-admin-roles)), the grant is the role: `/admin` opens at once. From there you invite the others (People), let them take admin roles (Admin roles) and add apps. Should no owner be able to get in later, [operations.md](operations.md#break-glass) says how to get back in from the server.

## Backups

Everything Lanyard keeps is in PostgreSQL: accounts, apps, sessions, the audit log and the signing keys. Keep the dumps in a folder of their own, outside the releases, which [upgrading.md](upgrading.md) has you remove, and readable by root alone, since they hold every account's password hash:

<!-- check: backup -->
```sh
mkdir -p /srv/lanyard/backups
(umask 077; runuser -u postgres -- pg_dump --format=custom lanyard >"/srv/lanyard/backups/lanyard-$(date +%F).dump")
```

A dump is no use without `/srv/lanyard/shared/.env`, whose `APP_KEY` and `LANYARD_SECRETS` open what it encrypts, so back it up as well, kept apart from the dumps. Valkey holds rate limits and risk locks, which start again if they're lost. To restore one, a rollback's included ([upgrading.md](upgrading.md#on-your-own-server)), follow [operations.md](operations.md#restoring-an-older-backup), which stops the services first and signs everyone out before they start again. It also rotates the signing keys, `LANYARD_SECRETS` and `APP_KEY`.

## From source

For contributors, a third way: a checkout at a release's tag, built as the image builds it (`Dockerfile`): Composer installs `api/`'s dependencies without the development ones, then `npm ci` and the build in `web/`, which takes Keyring's browser code from `api/vendor`. It needs Composer and Node 24 besides what's above. Composer takes Lanyard's packages from a checkout of the monorepo beside this one (the path repository in `api/composer.json`), at the tag `.github/monorepo-ref` names:

```sh
git clone --branch v1.2.3 https://github.com/lanyardphp/server.git
git clone --branch "$(cat server/.github/monorepo-ref)" https://github.com/lanyardphp/lanyard.git lanyard-dev
cd server/api
composer install --no-dev --optimize-autoloader
cd ../web
npm ci
npm run build
```

The checkout then runs as a release does, with `LANYARD_ROOT` naming it and the `lanyard` user made as above. Its `.env` goes in `api/`, readable by the app alone, and the app writes to `api/storage` and `api/bootstrap/cache`, whose caches hold `.env`'s settings, so close that to the server's other accounts too:

<!-- check: source -->
```sh
cd ..
cp .env.example api/.env
chown root:lanyard api/.env
chmod 640 api/.env
chown -R lanyard:lanyard api/storage api/bootstrap/cache
chmod 750 api/bootstrap/cache
```

Then fill in `api/.env` as [above](#fill-in-env).
