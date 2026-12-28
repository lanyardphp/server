# Lanyard server

Lanyard's standalone identity provider: a Laravel API and a Nuxt app, whose sign-in is [Keyring](https://github.com/keyringauth/keyring) (passwords, passkeys, security keys, two-factor, risk signals), with Lanyard's provider (`lanyard/lanyard`, `lanyard/keyring`) and directory (`lanyard/directory`) installed, and an admin console for apps, people, groups, access, access reviews, activity, reports, signing keys and admin roles. Apps sign in to it with any OpenID client, or with `lanyard/connect`.

Lanyard's packages, their docs and the test relying party live in the monorepo, [`lanyardphp/lanyard`](https://github.com/lanyardphp/lanyard). This repository is the server: the Laravel app in `api/` and the Nuxt app in `web/` that serves every page, with the browser suites, the conformance runs and the CI scripts around it. [`docs/environment.md`](docs/environment.md) lists the variables it reads.

In 0.x a patch release keeps what [`docs/public-api.md`](docs/public-api.md) lists, while a minor release may still change it before 1.0.0; [the changelog](CHANGELOG.md) and [upgrading](docs/upgrading.md) say what each release asks of an install.

## Installing

Each release is an image and a tarball. [Install it with Docker](docs/install-docker.md), with Compose running PostgreSQL and Valkey beside it, or [on a server of your own](docs/install-bare-metal.md), with PHP and FrankenPHP or nginx but no Composer or Node. [Upgrading](docs/upgrading.md) moves either to a new release, and [operations](docs/operations.md) covers getting back in when no owner can, the signing keys, rotating the secrets and restoring a backup. [`docs/public-api.md`](docs/public-api.md) lists what an install, its apps and the links people were sent can count on, which a patch release keeps: the variables, the paths, the image, `compose.yaml`'s services and volumes, the release's layout and that of a server of its own.

## Development

PHP 8.5 or 8.6, Composer, Node and Docker (the databases, the SSO suite and the conformance suite run in containers, on ports Docker picks).

The packages come from a checkout of the monorepo beside this one, at `../lanyard-dev`, through a Composer path repository (`api/composer.json`; `bin/ci/monorepo-path` finds it):

```bash
git clone https://github.com/lanyardphp/lanyard.git ../lanyard-dev   # or, with a clone elsewhere: ln -s <your clone> ../lanyard-dev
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

Each `vX.Y.Z` tag is a release (`.github/workflows/release.yml`). The image goes to GHCR as `ghcr.io/lanyardphp/server`, tagged `X.Y.Z` and `X.Y`, for amd64 and arm64. The GitHub Release holds `lanyard-server-X.Y.Z.tar.gz` for servers without Docker (the image's app: `api/` with its production dependencies, the Nuxt app's build with its header files, `docker/` and `LICENSE`, plus `.env.example`), so such a server needs PHP and a web server but neither Composer nor Node. Beside it are `compose.yaml`, `env.example` (the production `.env.example` with the release in `LANYARD_VERSION`) and `SHA256SUMS`. The image and each of those files have a build provenance attestation, which `gh attestation verify` checks against the workflow and the tag, as the install guides show. The workflow's build job, which can only read, builds against the monorepo tag `.github/monorepo-ref` names, so that file names a tag when a release is cut. Its publish job, in the `release` environment and on a runner of its own, runs none of the build's code: it refuses a version already released, pushes the image as built, attests it and the files, and only then tags the image (never moving `X.Y.Z` to another build's image, and `X.Y` only for the newest `X.Y` patch tagged) and makes the GitHub Release as a draft, which it publishes once every file is on it, marked Latest only for the newest `vX.Y.Z` tag. The only gate is the "Release tags" ruleset, by which only an admin can push a `v*` tag: the environment holds no secret, and the job publishes with `GITHUB_TOKEN`, which any workflow someone with write access pushes on a branch can ask for, so who has write access, and immutable releases, are what keep a release as it was published. Dispatched by hand (`gh workflow run release.yml -R lanyardphp/server --ref <branch>`), the workflow only builds, as 0.0.0 and against whatever `.github/monorepo-ref` names, so a change to it can be tried without a tag. `bin/release/files` lists what the tarball holds and writes `.dockerignore`. To build a release here, for this machine's architecture and without pushing anything, run `bin/release/build`; `bin/ci/release-check` builds one and checks it:

```bash
bin/release/build 1.2.3 ../release   # the image ghcr.io/lanyardphp/server:1.2.3, and the assets in ../release
```

A release comes after the monorepo's at the same version, once its tag `v<version>` is on GitHub ([its RELEASING.md](https://github.com/lanyardphp/lanyard/blob/main/RELEASING.md)). Nothing here pushes to `main` or pushes a tag from a checkout: the release reaches `main` as a pull request, and the tag is made on GitHub. The blocks run in one Bash shell, one after the other, and only the version changes from one release to the next:

1. In a fresh folder, clone this repository, with the monorepo beside it at the release's tag, where `bin/ci/monorepo-path` and the path repository find it:

   ```bash
   version=0.2.0                 # the monorepo's release
   release_day=$(date -u +%F)    # the day it's released, in UTC
   mkdir "server-$version" && cd "server-$version"
   gh repo clone lanyardphp/lanyard lanyard-dev -- --branch "v$version"
   gh repo clone lanyardphp/server server
   cd server
   ```

2. Make the release commit on `release/<version>`: `.github/monorepo-ref` names the monorepo's tag, and `CHANGELOG.md`'s `## Unreleased` becomes the release's heading, dated. Every check runs on it, then it goes to GitHub as a pull request, whose CI checks the monorepo out at that tag:

   ```bash
   git switch -c "release/$version"
   echo "v$version" >.github/monorepo-ref
   perl -pi -e "s/^## Unreleased\$/## $version ($release_day)/" CHANGELOG.md
   git diff                      # the tag and the heading, nothing else
   git commit -qam "chore: release $version"
   npm ci
   (cd api && composer install && npm ci)
   (cd web && npm ci && npm run build)
   (cd ../lanyard-dev/tests/relying-party && composer install)
   bin/ci/all                    # every check, on the release commit
   bin/ci/release-check          # the image and the tarball, built and started
   git push -u origin "release/$version"
   gh pr create -R lanyardphp/server --base main --head "release/$version" --fill
   ```

3. Merge it once its checks pass, while `main` is still where the branch was cut. When `main` has moved, merge it into the branch, run the checks again, push, and run this again:

   ```bash
   gh pr checks "release/$version" -R lanyardphp/server --watch &&
       git fetch origin && git merge-base --is-ancestor origin/main HEAD &&
       gh pr merge "release/$version" -R lanyardphp/server --merge
   ```

4. Tag the release's merge commit (an empty `sha` while the pull request hasn't merged, which GitHub refuses). The tag starts the release workflow, which checks the release, then publishes the image and the GitHub Release; follow it under Actions:

   ```bash
   sha=$(gh pr view "release/$version" -R lanyardphp/server --json state,mergeCommit --jq 'select(.state == "MERGED") | .mergeCommit.oid')
   gh api repos/lanyardphp/server/git/refs -f ref="refs/tags/v$version" -f sha="$sha"
   ```

5. Once the release is out, point `.github/monorepo-ref` back to `main` in a pull request, so CI tests what comes next against the monorepo's `main`, not the tag:

   ```bash
   git fetch origin
   git switch --no-track -c ci/monorepo-main origin/main
   echo main >.github/monorepo-ref
   git commit -qam "ci: test against the monorepo's main again"
   git push -u origin ci/monorepo-main
   gh pr create -R lanyardphp/server --base main --head ci/monorepo-main --fill
   ```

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

With `APP_ENV` `local`, Two-Factor User may also take the owner role in the admin console: `/admin` sends them to activate it, with a reason, for a while. A local seed also makes the first signing keys when there are none, so it needs `LANYARD_SECRETS` in `api/.env` (`bin/sso-demo` makes one on its first run).

## Testing

[`docs/testing.md`](docs/testing.md) lists every job: this app's PHPUnit suite, its browser suite, the SSO and console suite against the relying party, and the OpenID conformance suite's provider and SSF transmitter plans.

## Docs

In the monorepo: [installing](https://github.com/lanyardphp/lanyard/blob/main/docs/install.md), [how it works](https://github.com/lanyardphp/lanyard/blob/main/docs/how-it-works.md), [the threat model](https://github.com/lanyardphp/lanyard/blob/main/docs/threat-model.md), [host operations](https://github.com/lanyardphp/lanyard/blob/main/docs/host-operations.md), [connecting apps](https://github.com/lanyardphp/lanyard/blob/main/docs/connecting-apps.md) (a Laravel app, any other OpenID client, an MCP client), [picking an adapter](https://github.com/lanyardphp/lanyard/blob/main/docs/adapters.md), [the public API](https://github.com/lanyardphp/lanyard/blob/main/docs/public-api.md) and [dependency injection in the packages](https://github.com/lanyardphp/lanyard/blob/main/docs/dependency-injection.md).

## Licence

MIT, under [`LICENSE`](LICENSE), with the upstream notices of keyring-example and Laravel.
