# syntax=mirror.gcr.io/docker/dockerfile:1.29.0@sha256:572cebbc2b15e6f84c077742952674889cb63cd5e9b80abdffcbe587b6f19183
# The server's image: FrankenPHP serving Laravel (api/) on the paths
# docker/caddy/laravel-paths lists and the Nuxt app's build (web/) on every
# other, as docker/Caddyfile says. Lanyard's packages come from a checkout of
# the monorepo, given as a build context of its own:
#
#   docker build --build-context monorepo=../lanyard-dev --tag lanyard-server .
#
# .dockerignore lets in only what the image needs. Every image is pinned by
# its digest as well as its tag, and pulled through Google's mirror of
# Docker Hub, which limits anonymous pulls per IP: the Dockerfile frontend
# on the first line too, since COPY --exclude needs 1.19 or later and the
# builder's own may be older (Docker 28's, on GitHub's runners, is).

# PHP 8.5 with the extensions the app needs beyond the image's own:
# PostgreSQL, Valkey (or Redis) and signals for the queue worker. PHP's
# production settings, and no X-Powered-By naming its version. The SSO suite
# runs this stage with the repo mounted (tests/e2e/compose).
FROM mirror.gcr.io/dunglas/frankenphp:1.14.2-php8.5.14-trixie@sha256:5dfb1f8d72fb9bc7eda424708b2cd75ea5fe8bece3db4da855c1250afd16c08c AS base
RUN install-php-extensions pdo_pgsql pcntl redis-6.3.0 \
    && cp "$PHP_INI_DIR/php.ini-production" "$PHP_INI_DIR/php.ini" \
    && echo 'expose_php = Off' > "$PHP_INI_DIR/conf.d/lanyard.ini"
# Never root: the binary may still bind ports 80 and 443, and Caddy keeps
# its certificates and settings in /data/caddy and /config/caddy. The
# image's welcome page goes.
RUN setcap cap_net_bind_service=+ep /usr/local/bin/frankenphp \
    && chown -R www-data:www-data /data/caddy /config/caddy \
    && rm -r /app/public
USER www-data
CMD ["frankenphp", "run", "--config", "/app/docker/Caddyfile", "--adapter", "caddyfile"]

# compose.dev.yaml's: the base stage as the user who owns the checkout it
# mounts (UID and GID, 1000 when not given). On Linux a bind mount keeps the
# host's owners, so www-data couldn't write api/storage there.
FROM base AS development
ARG UID=1000 GID=1000
USER root
RUN chown -R "$UID:$GID" /data/caddy /config/caddy
USER $UID:$GID

# api/ with its production dependencies. api/composer.json's path repository
# finds Lanyard's packages at ../../lanyard-dev/packages and copies them into
# vendor/, without the installs and lock files a working checkout holds, so
# a release built from one matches a release built from a clean clone.
FROM base AS vendor
USER root
RUN apt-get update \
    && apt-get install --yes --no-install-recommends unzip \
    && rm -rf /var/lib/apt/lists/*
ENV COMPOSER_ALLOW_SUPERUSER=1 COMPOSER_MIRROR_PATH_REPOS=1
COPY --from=mirror.gcr.io/library/composer:2.11.2@sha256:cd3a90dc5624c59a2f9ddf80dad08569f06416db31de519024f249d63bca554b /usr/bin/composer /usr/local/bin/composer
COPY --from=monorepo --exclude=*/vendor --exclude=*/node_modules --exclude=*/composer.lock packages /lanyard-dev/packages
COPY api/composer.json api/composer.lock api/
RUN composer install --no-dev --no-autoloader --no-scripts --no-interaction --no-progress --working-dir=api
COPY api api
# Laravel writes only its caches and storage; the rest stays root's.
RUN composer dump-autoload --no-dev --optimize --working-dir=api \
    && chown -R www-data:www-data api/bootstrap/cache api/storage

# The Nuxt app's build, and beside it the headers its pages need, for Caddy
# and for nginx (web/scripts/csp.ts). nuxt.config.ts takes Keyring's browser
# helpers from the Composer package. Static files, the same on every
# platform, so a multi-platform build makes them once, natively.
FROM --platform=$BUILDPLATFORM mirror.gcr.io/library/node:24.22.3-trixie-slim@sha256:4d00acb4bcc42c454c4eb801526f7ad7f772ea3bd4fd168c5cc2e384abcbb9d4 AS web
WORKDIR /app/web
COPY web/package.json web/package-lock.json web/.npmrc ./
RUN npm ci --no-audit --no-fund
COPY web ./
COPY --from=vendor /app/api/vendor/keyring/keyring/js/src /app/api/vendor/keyring/keyring/js/src
RUN npm run build

FROM base
COPY --from=vendor /app/api api
COPY --from=web /app/web/.output web/.output
COPY docker docker
COPY LICENSE LICENSE
ENTRYPOINT ["/app/docker/entrypoint"]
# Setting ENTRYPOINT clears the CMD this stage would take from base.
CMD ["frankenphp", "run", "--config", "/app/docker/Caddyfile", "--adapter", "caddyfile"]
