# Environment variables

Beside Laravel's own (`laravel/laravel`'s `.env.example`), the server reads these. `api/.env.example` holds the values for development.

| Variable | Sets | Unset |
|---|---|---|
| `LANYARD_SECRETS` | `id:base64-secret` pairs, comma-separated, at least 32 random bytes each, the current one first. They MAC access tokens and encrypt the signing keys; to rotate, put a new one in front and run `php artisan lanyard:keys:rotate --unless-too-soon` | required |
| `LANYARD_ISSUER` | the issuer: the exact value in discovery and in every token's `iss` | `APP_URL` |
| `LANYARD_CA_BUNDLE` | a CA bundle for calls to apps (back-channel logout) served with a private CA | the system's |
| `LANYARD_MINIMUM_ACR` | the provider's minimum level for every sign in | the weakest level |
| `LANYARD_RETIRED_KEY_RETENTION_HOURS` | how long a retired signing key stays in the JWKS | 168 (a week) |
| `LANYARD_REFRESH_TOKEN_TTL` | how long a refresh token lasts, in seconds | 1209600 (14 days) |
| `LANYARD_SIGNALS_MAX_AGE` | how long after its `iat` a pushed security event token is accepted, in seconds | 86400 (24 hours) |
| `LANYARD_QUEUE_CONNECTION` | the queue connection for back-channel logout and security event jobs | the app's default |
| `LANYARD_QUEUE` | the queue for the same jobs (a worker must listen to it) | the app's default |
| `LANYARD_CLIENT_METADATA_DOCUMENTS` | whether an agent may use its client metadata document's URL as its `client_id` | `false` |
| `LANYARD_CLIENT_METADATA_DOCUMENT_HOSTS` | the hosts trusted for those documents: comma-separated, exact hosts | none |
| `LANYARD_CLIENT_METADATA_DOCUMENT_MIN_CACHE` | the shortest a fetched document is kept, in seconds | 300 |
| `LANYARD_CLIENT_METADATA_DOCUMENT_MAX_CACHE` | the longest a fetched document is kept, in seconds | 3600 |
| `OIDC_REGISTRATION` | who may make an account: `invite` (someone holding an invitation, under the address it was sent to, plus the allowed domains) or `open` (anyone) | `invite` |
| `OIDC_REGISTRATION_DOMAINS` | the allowed domains: comma-separated, exact domains, subdomains not included | none |
| `TRUSTED_PROXIES` | a proxy in front of the app believed about HTTPS and the visitor's address: comma-separated addresses or CIDR ranges naming every hop, or `REMOTE_ADDR` (only behind exactly one hop, the app reachable through it alone). A catch-all (`*`, `**`, a range of prefix length 0) is refused outside `APP_ENV=local` | none |
| `SESSION_SECURE_COOKIE` | the session cookie is `Secure`, and then named `__Host-<app>-session` unless `SESSION_DOMAIN` is set; empty counts as unset | on, unless `APP_ENV` is `local` or `e2e` |
| `CSP_ENFORCE` | the Inertia shell's Content Security Policy is enforced (`Content-Security-Policy`) rather than only reported (`Content-Security-Policy-Report-Only`): `true`, `1`, `yes` or `on`; anything else is off | `false` |
| `CSP_REPORT_URI` | where browsers send that policy's violation reports (`report-uri`); sent only from pages with no route parameters and no query string, so a one-time token in a URL never reaches it | none |
| `KEYRING_SUPPORT_CONTACT` | where people reach you about their account (a URL or an email address), named in the security emails | `support@example.com` |
| `KEYRING_LOCATOR` | where sign ins come from, for the device list and the location risk signals: `cloudflare` (only when every request comes through Cloudflare, whose ranges `TRUSTED_PROXIES` names: the headers are read from a trusted proxy alone) or `demo` (a "Pretend to be in" picker, only under `APP_ENV` `local` or `testing`) | nothing located |
| `KEYRING_REVEAL_TAKEN` | registration says when an address is taken and signs new users in straight away, which lets anyone check who has an account | `false` |
| `BREACHED_PASSWORD_CHECK` | Have I Been Pwned: `true` checks new passwords everywhere and every password sign in, `false` never | Keyring's default: new passwords, in production |
| `BREACHED_PASSWORD_REFUSE_UNCHECKED` | a new password is refused while that service can't be reached | `false` |
| `SECURITY_KEY_ATTESTATION` | a new security key has to prove who made it, against the roots below | `false` |
| `KEYRING_ATTESTATION_ROOTS` | the makers' root certificates: full paths to PEM files, comma-separated | none |
| `SECURITY_KEY_MODELS` | with attestation on, the only models taken, by AAGUID, comma-separated | any model the roots vouch for |
| `OCTANE_SERVER` | Laravel Octane's server: `roadrunner`, `swoole` or `frankenphp` | `roadrunner` |
| `OCTANE_HTTPS` | Octane makes every absolute link https | `false` |
| `OCTANE_STATE_FILE` | where Octane keeps its server's state | `storage/logs/octane-server-state.json` |
| `OCTANE_ROADRUNNER_COMMAND` | RoadRunner's worker command | `vendor/bin/roadrunner-worker` |
| `OCTANE_ROADRUNNER_HTTP_MIDDLEWARE` | RoadRunner's HTTP middleware | `static` |
