# The server's public surface in 0.x

<!-- Written by bin/ci/public-api; bin/ci/lint fails when it is not current. -->

This is what an install of the server, the apps that sign in through it and the links people were sent count on in 0.x, read from the files that define each part, and what may still change before 1.0.0: a patch release keeps all of it, while a minor release may remove or change a part of it, saying so in [upgrading.md](upgrading.md). The JSON under `/api` is the Nuxt app's own and may change in any release, apart from the emailed links below, and so may the pages' markup and wording, the server's own tables and its config files, which an install sets through the variables below. Lanyard's packages, with their routes, commands and tables, keep a list of their own: the monorepo's [docs/public-api.md](https://github.com/lanyardphp/lanyard/blob/main/docs/public-api.md).

In a path, `{name}` is a part that varies and `{name?}` one that may be left out; `X.Y.Z` is a release's version and `X.Y` its minor version. Any change to what is listed fails `bin/ci/lint` until this file is written again, so it shows in review.

## Environment variables

### The app's

As [environment.md](environment.md) lists them, which `bin/ci/lint` holds to what `api/config/` reads beside Laravel's own.

| Variable | Unset |
|---|---|
| `BREACHED_PASSWORD_CHECK` | Keyring's default: new passwords, in production |
| `BREACHED_PASSWORD_REFUSE_UNCHECKED` | `false` |
| `KEYRING_ATTESTATION_ROOTS` | none |
| `KEYRING_LOCATOR` | nothing located |
| `KEYRING_REVEAL_TAKEN` | `false` |
| `KEYRING_SUPPORT_CONTACT` | `support@example.com` |
| `LANYARD_ADMIN_STANDING_ROLES` | `false` |
| `LANYARD_CA_BUNDLE` | the system's |
| `LANYARD_CLIENT_METADATA_DOCUMENTS` | `false` |
| `LANYARD_CLIENT_METADATA_DOCUMENT_HOSTS` | none |
| `LANYARD_CLIENT_METADATA_DOCUMENT_MAX_CACHE` | 3600 |
| `LANYARD_CLIENT_METADATA_DOCUMENT_MIN_CACHE` | 300 |
| `LANYARD_ISSUER` | `APP_URL` |
| `LANYARD_MINIMUM_ACR` | the weakest level |
| `LANYARD_OPTIONAL_SECOND_FACTOR` | `false` |
| `LANYARD_QUEUE` | the app's default |
| `LANYARD_QUEUE_CONNECTION` | the app's default |
| `LANYARD_REFRESH_TOKEN_TTL` | 1209600 (14 days) |
| `LANYARD_RETIRED_KEY_RETENTION_HOURS` | 168 (a week) |
| `LANYARD_SECRETS` | required |
| `LANYARD_SIGNALS_MAX_AGE` | 86400 (24 hours) |
| `OCTANE_HTTPS` | `false` |
| `OCTANE_ROADRUNNER_COMMAND` | `vendor/bin/roadrunner-worker` |
| `OCTANE_ROADRUNNER_HTTP_MIDDLEWARE` | `static` |
| `OCTANE_SERVER` | `roadrunner` |
| `OCTANE_STATE_FILE` | `storage/logs/octane-server-state.json` |
| `OIDC_REGISTRATION` | `invite` |
| `OIDC_REGISTRATION_DOMAINS` | none |
| `SECURITY_KEY_ATTESTATION` | `false` |
| `SECURITY_KEY_MODELS` | any model the roots vouch for |
| `SESSION_SECURE_COOKIE` | on, unless `APP_ENV` is `local` or `e2e` |
| `TRUSTED_PROXIES` | none |

### compose.yaml's

| Variable | Unset |
|---|---|
| `APP_KEY` | required |
| `APP_URL` | required |
| `DB_DATABASE` | `lanyard` |
| `DB_PASSWORD` | required |
| `DB_USERNAME` | `lanyard` |
| `HTTPS_PORT` | `443` |
| `HTTP_PORT` | `80` |
| `LANYARD_SECRETS` | required |
| `LANYARD_VERSION` | required |
| `SERVER_NAME` | required |

### docker/Caddyfile's

| Variable | Unset |
|---|---|
| `CADDY_GLOBAL_OPTIONS` | empty |
| `CADDY_SERVER_EXTRA_DIRECTIVES` | empty |
| `LANYARD_ROOT` | `/app` |
| `LANYARD_WEB` | `spa` |
| `SERVER_NAME` | `localhost` |

## Paths

### Laravel's

Every route outside `/api`, as the app runs in production.

| Method | Path | Name |
|---|---|---|
| GET, HEAD | `/.well-known/oauth-authorization-server` | `lanyard.oauth-authorization-server` |
| GET, HEAD | `/.well-known/openid-configuration` | `lanyard.discovery` |
| GET, HEAD | `/.well-known/passkey-endpoints` | `well-known.passkeys` |
| GET, HEAD | `/.well-known/ssf-configuration` | `lanyard.ssf-configuration` |
| GET, HEAD | `/invitations/continue` | `lanyard.directory.invitation` |
| POST | `/oauth/access-requests` | `lanyard.access-requests` |
| POST | `/oauth/agents/revoke` | `lanyard.agents.revoke` |
| GET, HEAD | `/oauth/authorize` | `lanyard.authorize` |
| POST | `/oauth/authorize` |  |
| POST | `/oauth/consent` | `lanyard.consent` |
| GET, HEAD | `/oauth/interactions/{kind}/{handle}` | `lanyard.interactions.show` |
| POST | `/oauth/interactions/{kind}/{handle}` | `lanyard.interactions.decide` |
| POST | `/oauth/introspect` | `lanyard.introspect` |
| GET, HEAD | `/oauth/jwks` | `lanyard.jwks` |
| GET, HEAD | `/oauth/logout` | `lanyard.logout` |
| POST | `/oauth/logout` |  |
| POST | `/oauth/logout/confirm` | `lanyard.logout.confirm` |
| POST | `/oauth/revoke` | `lanyard.revoke` |
| POST | `/oauth/signals` | `lanyard.signals` |
| POST | `/oauth/ssf/poll` | `lanyard.ssf.poll` |
| GET, HEAD | `/oauth/ssf/status` | `lanyard.ssf.status` |
| DELETE | `/oauth/ssf/stream` | `lanyard.ssf.stream.delete` |
| GET, HEAD | `/oauth/ssf/stream` | `lanyard.ssf.stream.read` |
| POST | `/oauth/ssf/stream` | `lanyard.ssf.stream.create` |
| POST | `/oauth/ssf/verify` | `lanyard.ssf.verify` |
| POST | `/oauth/token` | `lanyard.token` |
| GET, POST, HEAD | `/oauth/userinfo` | `lanyard.userinfo` |
| GET, HEAD | `/ready` | `ready` |
| GET, HEAD | `/up` | `up` |

### Emailed links

An emailed link is `/api` and the path of the page it opens: Laravel sends a browser that loads one on to that page, its query as it was. These are the routes under `/api` behind the pages marked `emailedLink`, which say so when a link has expired or been used; [invitations](#laravels) are Laravel's alone.

| Path | Name | Opens |
|---|---|---|
| `/api/devices/{device}/report` | `keyring.devices.report` | `/devices/{device}/report` |
| `/api/email-changes/{change}/confirm/{token}` | `keyring.email.confirm` | `/email-changes/{change}/{action}/{token}` |
| `/api/email-changes/{change}/revert/{token}` | `keyring.email.revert` | `/email-changes/{change}/{action}/{token}` |
| `/api/email/verify/{id}/{hash}` | `verification.verify` | `/email/verify/{id}/{hash}` |
| `/api/reset-password/{token}` | `password.reset` | `/reset-password/{token}` |

### Pages

The Nuxt app's, from `web/app/pages`, the not-found page aside.

- `/`
- `/admin`
- `/admin/activate`
- `/admin/activity`
- `/admin/agents`
- `/admin/apps`
- `/admin/apps/new`
- `/admin/apps/{client}`
- `/admin/groups`
- `/admin/groups/{group}`
- `/admin/keys`
- `/admin/lockouts`
- `/admin/minimum-levels`
- `/admin/people`
- `/admin/people/{person}`
- `/admin/reports`
- `/admin/requests`
- `/admin/reviews`
- `/admin/reviews/{review}`
- `/admin/roles`
- `/agents`
- `/confirm/{factor?}`
- `/dashboard`
- `/devices/{device}/report`
- `/email-changes/{change}/{action}/{token}`
- `/email/verify`
- `/email/verify/{id}/{hash}`
- `/forgot-password`
- `/interaction/consent`
- `/interaction/error`
- `/interaction/logout`
- `/interaction/no-access`
- `/login`
- `/login/challenge/{factor?}`
- `/register`
- `/reset-password/{token}`
- `/settings`
- `/settings/appearance`
- `/settings/profile`
- `/settings/security`

## The image

- Tags: `ghcr.io/lanyardphp/server:X.Y.Z`, `ghcr.io/lanyardphp/server:X.Y`, from `.github/workflows/release.yml`
- A build provenance attestation from `.github/workflows/release.yml`, on GitHub and in GHCR beside the image
- Holds `/app/api`, `/app/web/.output`, `/app/docker`, `/app/LICENSE`
- Runs `/app/docker/entrypoint` with `frankenphp run --config /app/docker/Caddyfile --adapter caddyfile` unless given another command, as `www-data`

## compose.yaml

The project `lanyard`, its required values given as `{NAME}`. An image other than the server's is named without its tag, which a release may move.

| Service | Image | Ports | Volumes |
|---|---|---|---|
| `app` | `ghcr.io/lanyardphp/server:{LANYARD_VERSION}` | `80:80/tcp`, `443:443/tcp`, `443:443/udp` | `caddy_data:/data/caddy`, `caddy_config:/config/caddy` |
| `cache` | `mirror.gcr.io/valkey/valkey` |  | `cache:/data` |
| `db` | `mirror.gcr.io/library/postgres` |  | `db:/var/lib/postgresql` |
| `migrate` | `ghcr.io/lanyardphp/server:{LANYARD_VERSION}` |  |  |
| `scheduler` | `ghcr.io/lanyardphp/server:{LANYARD_VERSION}` |  |  |
| `worker` | `ghcr.io/lanyardphp/server:{LANYARD_VERSION}` |  |  |

| Volume or network | Docker's name |
|---|---|
| `cache` | `lanyard_cache` |
| `caddy_config` | `lanyard_caddy_config` |
| `caddy_data` | `lanyard_caddy_data` |
| `db` | `lanyard_db` |
| `default` | `lanyard_default` |

## The release

Its assets are `lanyard-server-X.Y.Z.tar.gz`, `compose.yaml`, `env.example`, `SHA256SUMS`, each with a build provenance attestation from `.github/workflows/release.yml`. The tarball holds `lanyard-server-X.Y.Z/`, and in it:

- `.env.example`
- `LICENSE`
- `api/app`
- `api/artisan`
- `api/bootstrap`
- `api/composer.json`
- `api/composer.lock`
- `api/config`
- `api/database`
- `api/public`
- `api/resources/views`
- `api/routes`
- `api/storage`
- `api/vendor`
- `docker`
- `web/.output`

## On a server of its own

As [install-bare-metal.md](install-bare-metal.md) sets it up: Lanyard runs as `lanyard`, its FrankenPHP service sets `CADDY_ADMIN`, `LANYARD_ROOT`, `SERVER_NAME`, and it keeps these paths:

- `/etc/systemd/system/lanyard-scheduler.service`
- `/etc/systemd/system/lanyard-worker.service`
- `/etc/systemd/system/lanyard.service`
- `/run/lanyard`
- `/run/lanyard/admin.sock`
- `/srv/lanyard/backups`
- `/srv/lanyard/backups/lanyard-{date}.dump`
- `/srv/lanyard/current`
- `/srv/lanyard/current/api`
- `/srv/lanyard/current/docker/Caddyfile`
- `/srv/lanyard/releases`
- `/srv/lanyard/releases/{version}`
- `/srv/lanyard/releases/{version}/.env.example`
- `/srv/lanyard/releases/{version}/api/.env`
- `/srv/lanyard/releases/{version}/api/bootstrap/cache`
- `/srv/lanyard/releases/{version}/api/storage`
- `/srv/lanyard/shared`
- `/srv/lanyard/shared/.env`
- `/srv/lanyard/shared/storage`
- `/var/lib/lanyard`
