#!/usr/bin/env bash
# A throwaway app for the browser tests: its own SQLite database (also for
# sessions and the cache), no queue, and mail written to the log, where the
# tests read the links it carries. Registration is open to anyone, which is
# what registration.spec.ts covers (the IdP's default, by invitation, is
# tests/Feature/Auth/InviteOnlyRegistrationTest.php's). Builds the Nuxt
# app, starts the database from scratch, then serves both as production
# does: FrankenPHP on docker/Caddyfile, Laravel on the paths
# docker/caddy/laravel-paths lists and the Nuxt app's build on every other,
# or Laravel in Octane's workers (docker/Caddyfile.worker) when
# E2E_SERVER=octane. Playwright runs this.
set -euo pipefail
cd "$(dirname "$0")/../../api"

# APP_ENV comes from the environment, where Laravel looks for it to choose
# .env.e2e, and stays out of that file: before starting FrankenPHP, Octane
# forgets the file's variables but stops at the first one set outside it,
# and a variable it misses keeps its first value through every reload, so
# configureApp() couldn't change it.
export APP_ENV=e2e
database="$PWD/database/e2e.sqlite"

cat > .env.e2e <<ENV
APP_NAME="Keyring Example"
APP_KEY=base64:$(head -c 32 /dev/urandom | base64)
LANYARD_SECRETS=e2e:$(head -c 32 /dev/urandom | base64)
APP_DEBUG=true
APP_URL=http://localhost:$PORT
DB_CONNECTION=sqlite
DB_DATABASE=$database
SESSION_DRIVER=database
CACHE_STORE=database
QUEUE_CONNECTION=sync
MAIL_MAILER=log
HASH_DRIVER=argon2id
ARGON_MEMORY=1024
ARGON_TIME=1
LOG_CHANNEL=single
OIDC_REGISTRATION=open
ENV

# Never point the browser tests at a real database: ask the app itself.
actual=$(php artisan tinker --execute 'echo config("database.default")."|".config("database.connections.sqlite.database");')
if [[ "$actual" != "sqlite|$database" ]]; then
    echo "The e2e app would use '$actual', not $database. Stopping." >&2
    exit 1
fi

rm -f "$database"
touch "$database"
php artisan migrate --seed --force --no-interaction >/dev/null
npm run build --prefix ../web >/dev/null

# FrankenPHP's own build for this machine, of the version the Dockerfile's base
# image runs, fetched once into ./frankenphp (gitignored), where Octane looks
# for it too, and checked against the release's SHA-256 on every start.
version=1.14.2
case "$(uname -s)-$(uname -m)" in
    Darwin-arm64) build=mac-arm64 sha256=0cc857b324979d33f1f53ade8f978733dbb8c00bc18e2cb6d20a993dc99f5cb1 ;;
    Linux-x86_64) build=linux-x86_64 sha256=351894416c08caf906f2ae890e09fd3941bf58127a0d7bba5791cd8381cdccad ;;
    Linux-aarch64) build=linux-aarch64 sha256=ccdbacf9d2b07512c90c3353439a5e6d0758021f3d7dd11787d894b9babca7c7 ;;
    *)
        echo "FrankenPHP $version has no build for $(uname -sm)." >&2
        exit 1
        ;;
esac
sha256_of() { php -r 'echo @hash_file("sha256", $argv[1]);' "$1"; }
if [[ "$(sha256_of frankenphp)" != "$sha256" ]]; then
    curl -fsSL -o frankenphp.download "https://github.com/php/frankenphp/releases/download/v$version/frankenphp-$build"
    if [[ "$(sha256_of frankenphp.download)" != "$sha256" ]]; then
        rm -f frankenphp.download
        echo "The FrankenPHP $version download doesn't match its SHA-256. Stopping." >&2
        exit 1
    fi
    chmod +x frankenphp.download
    mv frankenphp.download frankenphp
fi

export SERVER_NAME="http://localhost:$PORT" LANYARD_ROOT="$(cd .. && pwd)"

# One Octane worker unless told otherwise, so every request runs in the same
# long-lived app: the strictest test for state leaking from one person's
# request to the next. E2E_OCTANE_WORKERS runs several at once, and
# E2E_OCTANE_MAX_REQUESTS replaces each after that many requests. This
# folder goes first on PATH, so Octane finds the binary above.
if [[ "${E2E_SERVER:-php}" == octane ]]; then
    PATH="$PWD:$PATH" exec php artisan octane:frankenphp --caddyfile=../docker/Caddyfile.worker \
        --host=localhost --port="$PORT" \
        --workers="${E2E_OCTANE_WORKERS:-1}" --max-requests="${E2E_OCTANE_MAX_REQUESTS:-1000}"
fi

# No admin endpoint: nothing here reloads the config.
export CADDY_GLOBAL_OPTIONS='admin off'
exec ./frankenphp run --config ../docker/Caddyfile
