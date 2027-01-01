# Install with Docker

A release's `compose.yaml` runs Lanyard on one server: the app (FrankenPHP, with automatic HTTPS for your host name), a queue worker, the scheduler, PostgreSQL and Valkey, with a one-off service that brings the database up to date and makes the first signing keys before the others start. It mounts nothing from a checkout, so `compose.yaml` and a `.env` are the whole install. To run Lanyard without Docker, see [install-bare-metal.md](install-bare-metal.md); [upgrading.md](upgrading.md) moves an install to a new release.

`bin/ci/compose-smoke` runs every command on this page as written, apart from the download, for which it uses the files in this repository. The comment above each command block names it for that script.

## Before you start

- A Linux server, amd64 or arm64, with Docker Engine 27 or later and its Compose plugin. Lanyard's network carries IPv6 as well, so visitors over IPv6 keep their own address: Docker gives it a subnet of its own from version 27, and can't make it without ip6tables working on the host.
- A host name for Lanyard, such as `id.example.com`, whose DNS record points at the server. It becomes the issuer that apps see, so pick one you'll keep. Its pages send HSTS with `includeSubDomains`, so for a year after opening one, a browser goes to that host and every subdomain of it over HTTPS only: give Lanyard a host of its own, not a domain whose subdomains serve plain HTTP.
- Ports 80 and 443 open to the internet (TCP, and UDP 443 for HTTP/3). Caddy, in the app, gets and renews the site's certificate through them.
- An SMTP server Lanyard can send from: it emails links to check addresses and reset passwords, and tells people about changes to their account.

## Download the release

Pick a release on [the releases page](https://github.com/lanyardphp/server/releases) and check the files against its `SHA256SUMS`:

<!-- check: download -->
```sh
version=1.2.3
mkdir lanyard && cd lanyard
for file in compose.yaml env.example SHA256SUMS; do
    curl -fsSLO "https://github.com/lanyardphp/server/releases/download/v$version/$file"
done
sha256sum --check --ignore-missing SHA256SUMS
```

To check that `SHA256SUMS` and the image are the release workflow's own, built at the tag, run `gh attestation verify SHA256SUMS --repo lanyardphp/server --signer-workflow lanyardphp/server/.github/workflows/release.yml --source-ref refs/tags/v$version` with the [GitHub CLI](https://cli.github.com/), signed in, and the same with `oci://ghcr.io/lanyardphp/server:$version` in place of `SHA256SUMS`.

`env.example` already names the release in `LANYARD_VERSION`, which picks the image `compose.yaml` runs.

## Fill in .env

Make `.env` from the example, readable only by you, and make its three secrets:

<!-- check: env -->
```sh
cp env.example .env
chmod 600 .env
echo "APP_KEY=$(docker run --rm --entrypoint php ghcr.io/lanyardphp/server:$version api/artisan key:generate --show)"
echo "LANYARD_SECRETS=1:$(openssl rand -base64 32)"
echo "DB_PASSWORD=$(openssl rand -hex 24)"
```

Put the three lines this prints in `.env`, in place of its empty `APP_KEY=`, `LANYARD_SECRETS=` and `DB_PASSWORD=`. Keep a copy of `.env` somewhere safe: without `APP_KEY` and `LANYARD_SECRETS`, nothing in the database that they encrypt can be read again, the signing keys included. Then set:

- `SERVER_NAME`, the host name (`id.example.com`), and `APP_URL`, the same as an address (`https://id.example.com`).
- `MAIL_HOST`, `MAIL_PORT`, `MAIL_USERNAME` and `MAIL_PASSWORD` for your SMTP server, and `MAIL_FROM_ADDRESS`. No mail goes out while `MAIL_FROM_ADDRESS` is empty.
- `KEYRING_SUPPORT_CONTACT`, a line of your own: where people reach you about their account (a URL or an email address), named in the security emails. Without it they name `support@example.com`.

Write a value that holds a `$` in single quotes, since Compose reads `$` as the start of a variable. [environment.md](environment.md) lists every other setting.

## Start it

<!-- check: start -->
```sh
docker compose config --quiet
docker compose up -d --wait
```

`docker compose config` prints nothing when `.env` has every required value, and names the one that's missing otherwise. `docker compose up` returns once the app answers on `https://<your host name>/ready`. On the first start, Caddy gets the certificate before that, so DNS and port 80 must already reach the server; if it doesn't come up, `docker compose logs app` says why.

The database and the cache publish no ports: only the app is reachable from outside.

## The first admin

Invite yourself:

<!-- check: admin-invite -->
```sh
docker compose exec app php api/artisan invite you@example.com
```

This prints an invitation link. Open it and make an account with that address (the invitation holds for it alone), then open the link in the email that checks the address and sign in. Lanyard asks for a second factor before anything else, so add one: an owner needs one whatever `LANYARD_OPTIONAL_SECOND_FACTOR` says. Then make yourself eligible to be an owner:

<!-- check: admin-role -->
```sh
docker compose exec app php api/artisan lanyard:admin grant you@example.com owner
```

`lanyard:admin grant` refuses an address that hasn't been checked yet. Nobody is an admin all the time, owners included: each takes a role for a while, with a reason the audit log keeps. Open `/admin`, which sends you to the activation page, and pick Owner, how long and why, verifying again when asked. When its time is up, the console sends you back there. With standing admin roles ([environment.md](environment.md#standing-admin-roles)), the grant is the role: `/admin` opens at once. From there you invite the others (People), let them take admin roles (Admin roles) and add apps. Should no owner be able to get in later, [operations.md](operations.md#break-glass) says how to get back in from the server.

## Backups

Everything Lanyard keeps is in PostgreSQL: accounts, apps, sessions, the audit log and the signing keys. A dump of it, taken while it runs, readable by you alone as `.env` is, since it holds every account's password hash:

<!-- check: backup -->
```sh
(umask 077; docker compose exec -T db sh -c 'pg_dump --username="$POSTGRES_USER" --format=custom "$POSTGRES_DB"' >"lanyard-$(date +%F).dump")
```

A dump is no use without `.env`, whose `APP_KEY` and `LANYARD_SECRETS` open what it encrypts, so back up `.env` as well, kept apart from the dumps. The cache's volume holds rate limits and risk locks, which start again if it's lost, and Caddy's volume holds its certificates, which it gets again.

To restore a dump, stop what uses the database, make it again from the dump (its name in place of the one below) and start everything:

<!-- check: restore -->
```sh
docker compose stop app worker scheduler
docker compose exec -T db sh -c 'dropdb --username="$POSTGRES_USER" --force "$POSTGRES_DB" && createdb --username="$POSTGRES_USER" "$POSTGRES_DB"'
docker compose exec -T db sh -c 'pg_restore --username="$POSTGRES_USER" --dbname="$POSTGRES_DB"' <lanyard-2026-12-19.dump
docker compose up -d --wait
```

That brings back everything as it was when the dump was taken, keys and tokens revoked since among them. To restore an older backup, a rollback's included ([upgrading.md](upgrading.md#with-docker)), follow [operations.md](operations.md#restoring-an-older-backup) instead: it revokes those keys again and signs everyone out before anyone can sign in.

## Logs

Every service logs to its container's output:

<!-- check: logs -->
```sh
docker compose logs --tail=100 app worker scheduler
```

`docker compose logs -f` follows them. Docker's default log driver keeps every line; give it a `max-size` in `/etc/docker/daemon.json` unless something else rotates them.

## Running it

- After changing `.env`, `docker compose up -d` makes the services again with the new values.
- Never run `php artisan cache:clear` or `optimize:clear`: the cache holds Keyring's rate limits, its risk locks and the mark of the browsers people told it to forget, and emptying it restarts the limits, lifts the locks and makes forgotten browsers count as known again.
- `compose.yaml` runs Valkey with no memory cap, and nothing is evicted: entries leave as they expire. On a host that caps its memory (`maxmemory`), sign-ins answer 500 once it's full, until entries expire.
- [operations.md](operations.md) rotates the signing keys, `LANYARD_SECRETS` and `APP_KEY`, and revokes a key that may have leaked.

## Behind a load balancer

The app serves HTTPS itself, so a load balancer or proxy in front of it forwards to its port 443, and port 80 as well, which Caddy needs for its certificate. Point its health check at `/ready`.

When it ends TLS itself and connects to the app again, the app sees the balancer's address on every request, and sign-ins are rate limited and located by it. Set `TRUSTED_PROXIES` in `.env` to the balancer's addresses so the app believes the `X-Forwarded-For` and `X-Forwarded-Proto` it sends:

```ini
TRUSTED_PROXIES=10.0.0.0/24
```

It takes addresses or CIDR ranges, comma-separated, naming every hop, or `REMOTE_ADDR` when exactly one hop sits in front and the app can't be reached any other way. The app refuses a catch-all such as `*`, since it would let a visitor choose the address they're counted under.
