# Lanyard server

Lanyard's standalone identity provider: a Laravel API and a Nuxt app, whose sign-in is [Keyring](https://github.com/entity/keyring) (passwords, passkeys, security keys, two-factor, risk signals), with Lanyard's provider (`lanyard/lanyard`, `lanyard/keyring`) and directory (`lanyard/directory`) installed, and an admin console for apps, people, groups, access, access reviews, activity, reports, signing keys and admin roles. Apps sign in to it with any OpenID client, or with `lanyard/connect`.

Lanyard's packages, their docs and the test relying party live in the monorepo, [`lanyardphp/lanyard`](https://github.com/lanyardphp/lanyard). This repository is the server: the Laravel app in `api/` and the Nuxt app in `web/` that serves every page, with the browser suites, the conformance runs and the CI scripts around it. [`docs/environment.md`](docs/environment.md) lists the variables it reads.

Lanyard is before 1.0: a minor version may break things.

## Installing

Each release is an image and a tarball. [Install it with Docker](docs/install-docker.md), with Compose running PostgreSQL and Valkey beside it, or [on a server of your own](docs/install-bare-metal.md), with PHP and FrankenPHP or nginx but no Composer or Node. [Upgrading](docs/upgrading.md) moves either to a new release, and [operations](docs/operations.md) covers getting back in when no owner can, the signing keys, rotating the secrets and restoring a backup. [`docs/public-api.md`](docs/public-api.md) lists what an install, its apps and the links people were sent can count on through 1.x: the variables, the paths, the image, `compose.yaml`'s services and volumes, the release's layout and that of a server of its own.

## Development

PHP 8.5 or 8.6, Composer, Node and Docker (the databases, the SSO suite and the conformance suite run in containers, on ports Docker picks).

The packages come from a checkout of the monorepo beside this one, at `../lanyard-dev`, through a Composer path repository (`api/composer.json`; `bin/ci/monorepo-path` finds it):

```bash
gh repo clone lanyardphp/lanyard ../lanyard-dev   # or, with a clone elsewhere: ln -s <your clone> ../lanyard-dev
npm ci                       # the browser suites' tools
(cd api && composer install && npm ci)   # npm for the emails' build
(cd web && npm ci && npm run build)
(cd ../lanyard-dev/tests/relying-party && composer install)
bin/ci/lint                  # the keyring page's tests, the env table in docs/environment.md and .dockerignore, then Pint, PHPStan and composer-require-checker, and last docs/public-api.md
bin/ci/php-tests sqlite      # this app's suite (or pgsql, mysql)
bin/ci/all                   # everything CI runs
```

The image (`Dockerfile`) runs the app on FrankenPHP as `docker/Caddyfile` says, as a user other than root. It builds from this repo, which `.dockerignore` narrows to what the image needs, and the monorepo as a second build context:

```bash
docker build --build-context monorepo=../lanyard-dev --tag lanyard-server .
```

[`docs/nginx.conf`](docs/nginx.conf) is the same split for nginx with PHP-FPM.

`compose.yaml` runs a release's image with PostgreSQL and Valkey: the app, the queue worker, the scheduler and, before them, the migrations and the first signing keys. It mounts nothing from a checkout, so it and a `.env` made from `.env.example` are a whole install. `compose.dev.yaml` runs this checkout instead (with `api/`'s dependencies installed and its `.env` holding `APP_KEY` and `LANYARD_SECRETS`), the Nuxt app coming from `nuxt dev` with hot reload, and seeds a new database with the accounts below:

```bash
export UID GID=$(id -g)                    # bash or zsh: PHP runs as you, so it can write api/storage on Linux
docker compose -f compose.dev.yaml up -d   # then https://localhost:8443 (HTTPS_PORT picks another port)
```

Each `vX.Y.Z` tag is a release (`.github/workflows/release.yml`). The image goes to GHCR as `ghcr.io/lanyardphp/server`, tagged `X.Y.Z` and `X.Y`, for amd64 and arm64. The GitHub Release holds `lanyard-server-X.Y.Z.tar.gz` for servers without Docker (the image's app: `api/` with its production dependencies, the Nuxt app's build with its header files, `docker/` and `LICENSE`, plus `.env.example`), so such a server needs PHP and a web server but neither Composer nor Node. Beside it are `compose.yaml`, `env.example` (the production `.env.example` with the release in `LANYARD_VERSION`) and `SHA256SUMS`. The workflow builds against the monorepo tag `.github/monorepo-ref` names, so that file names a tag when a release is cut. `bin/release/files` lists what the tarball holds and writes `.dockerignore`. To build a release here, for this machine's architecture and without pushing anything, run `bin/release/build`; `bin/ci/release-check` builds one and checks it:

```bash
bin/release/build 1.2.3 ../release   # the image ghcr.io/lanyardphp/server:1.2.3, and the assets in ../release
```

To cut a release:

1. Point `.github/monorepo-ref` at the monorepo's tag for it, and move `CHANGELOG.md`'s Unreleased under the new version.
2. Push the tag `vX.Y.Z`. The workflow checks the release, then publishes the image and the GitHub Release.
3. The first time, make the `server` package public on GHCR (in its package settings, "Change visibility"), so Docker pulls it for the install guide's commands without signing in. The release's assets are public once the repository is.

A change to the packages is a pull request on the monorepo. When one changes a package's `composer.json` requirements, run `composer update 'lanyard/*'` in `api/` and commit the lock with the app change that goes with it; `.github/monorepo-ref` names the monorepo branch CI checks out beside this repo.

### The SSO demo

Valet serves this app as `lanyard.test`, and the relying party in the monorepo (`../lanyard-dev/tests/relying-party`, one codebase) as app A and app B, without sudo. For `lanyard.test` it uses `LocalValetDriver.php`, which splits the paths as `docker/Caddyfile` does: Laravel on the ones `docker/caddy/laravel-paths` lists, the Nuxt app's build (`npm run build` in `web/`) on every other, its documents with the headers the build writes (`web/.output/csp.json`), its Content-Security-Policy included.

```bash
ln -s "$PWD" ~/.config/valet/Sites/lanyard
ln -s "$(cd ../lanyard-dev/tests/relying-party && pwd)" ~/.config/valet/Sites/test-relying-party
ln -s "$(cd ../lanyard-dev/tests/relying-party && pwd)" ~/.config/valet/Sites/test-relying-party-b
bin/sso-demo
```

The relying party's README sets up its `.env` and `.env.b`. `bin/sso-demo` then registers both apps here, writes their client IDs and secrets into those files, and rebuilds all three databases. Use the Valet hostnames, never `localhost:port`: cookies aren't scoped by port, so ports would share a session and fake the single sign-on.

### Accounts

Seeded by `api/database/seeders/DatabaseSeeder.php`, and shown on the welcome page, only with `APP_ENV` `local`, `testing` or `e2e`: anywhere else seeding refuses to run, since anyone who read this could sign in with them.

| Account                                          | Password   | Authenticator app secret                                         |
| ------------------------------------------------ | ---------- | ---------------------------------------------------------------- |
| `2fa@keyring.test` (Two-Factor User)             | `password` | `JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP` (QR code on the welcome page) |
| `second@keyring.test` (Second User), the invitee | `password` | `KRUGKIDROVUWG2ZAMJZG653OEBTG66BA`                               |
| `third@keyring.test` (Third User), in Staff      | `password` | `JRQW46LBOJSCA5DINFZGIIDQMVZHG33O`                               |
| `demo@keyring.test`                              | `password` | none: signing in asks for one first                              |

## Testing

[`docs/testing.md`](docs/testing.md) lists every job: this app's PHPUnit suite, its browser suite, the SSO and console suite against the relying party, and the OpenID conformance suite's provider and SSF transmitter plans.

## Docs

In the monorepo: [installing](https://github.com/lanyardphp/lanyard/blob/main/docs/install.md), [how it works](https://github.com/lanyardphp/lanyard/blob/main/docs/how-it-works.md), [the threat model](https://github.com/lanyardphp/lanyard/blob/main/docs/threat-model.md), [host operations](https://github.com/lanyardphp/lanyard/blob/main/docs/host-operations.md) and [dependency injection in the packages](https://github.com/lanyardphp/lanyard/blob/main/docs/dependency-injection.md).

## Licence

MIT, under [`LICENSE`](LICENSE), with the upstream notices of keyring-example and Laravel.
