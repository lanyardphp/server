# Environment variables

Beside Laravel's own (`laravel/laravel`'s `.env.example`), the server reads these. `api/.env.example` holds the values for development, and the root's `.env.example` those for `compose.yaml`.

| Variable | Sets | Unset |
|---|---|---|
| `LANYARD_SECRETS` | `id:base64-secret` pairs, comma-separated, at least 32 random bytes each, the current one first. They MAC access tokens and encrypt the signing keys; to rotate, put a new one in front and run `php artisan lanyard:keys:rotate --unless-too-soon` | required |
| `LANYARD_ISSUER` | the issuer: the exact value in discovery and in every token's `iss` | `APP_URL` |
| `LANYARD_CA_BUNDLE` | a CA bundle for calls to apps (back-channel logout) served with a private CA | the system's |
| `LANYARD_MINIMUM_ACR` | the provider's minimum level for every sign in | the weakest level |
| `LANYARD_RETIRED_KEY_RETENTION_HOURS` | how long a retired signing key stays in the JWKS | 168 (a week) |
| `LANYARD_REFRESH_TOKEN_TTL` | how long a refresh token lasts, in seconds | 1209600 (14 days) |
| `LANYARD_ADMIN_STANDING_ROLES` | whether an admin role is held for as long as it's granted, instead of taken for a while with a reason: only `true` turns it on ([Standing admin roles](#standing-admin-roles)) | `false` |
| `LANYARD_OPTIONAL_SECOND_FACTOR` | whether only those who may take an admin role have to add a second factor, while everyone else is offered one and may skip it: only `true` turns it on ([Optional second factor](#optional-second-factor)) | `false` |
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

## Standing admin roles

Admin roles are held just in time: a grant only makes someone eligible, and they take the role on the activation page for a while (4 hours at most), with a reason the audit log keeps, after verifying again. With `LANYARD_ADMIN_STANDING_ROLES=true`, a grant is the role, active until it's revoked:

- `/admin` opens for anyone granted a role, with nothing to activate. The activation page's routes (`/api/admin/activate`) answer 404, though the page and taking a role still ask for a verification from the last 5 minutes first: with an older one, the 404 comes after verifying again. The console's header shows a standing role by its name alone.
- `lanyard:break-glass` refuses: `lanyard:admin grant <login> owner` makes an owner at once ([operations.md](operations.md#break-glass)).
- The audit log keeps who granted and who revoked each role, and every change an admin makes names them, as it does just in time.

These checks stay:

- Every console page and change asks for a second factor and a verification from the last 15 minutes.
- Offboarding, letting someone sign in again, resetting someone's sign-in methods, revoking a signing key, exporting the activity log, and Admin roles (the list, granting, revoking and ending) ask for one from the last 5 minutes. With standing roles a grant is power, so this check comes before anyone gains a role.
- Each role may do what it does just in time, over the same group or app, and only an owner acts on someone who may take an admin role.
- Someone the server stops letting sign in is signed out at their next request, whatever roles they hold.

What you give up:

- Every grant is power all the time, and nothing limits how long a role is held.
- No reason for each use, and no `admin_role_activated` or `admin_role_ended` rows: for roles, the log keeps who granted and who revoked them.
- No verification just before taking power, which activating asks for (one from the last 5 minutes).
- A session stolen within 15 minutes of its last verification acts with every role granted, not only the active ones. The 15-minute verification still bounds it, not the session's whole life.
- No break-glass, with its alert in the log and its banner in the console: the `admin_role_granted` row with no actor is the only record of a new owner made from the server.

The setting is read at each request, and the switch itself isn't in the audit log. Switched on, every grant has its powers at once. Switched off, every grant without a running activation is eligible only. An activation from before the switch runs to its time and ends with one `expired` `admin_role_ended` row. Start the app again after changing it ([operations.md](operations.md#after-changing-env)).

## Optional second factor

Everyone adds a second factor before anything else: a passkey, a security key or an authenticator app. Until they have one, every page sends them to Security settings. With `LANYARD_OPTIONAL_SECOND_FACTOR=true`, only those who may take an admin role have to:

- Everyone else is still sent to Security settings first, a new account right after it signs in included, and offered one there. They add one, or choose Skip for now and carry on where they were going: the invitation they opened, or an app's sign in. Skipping takes a verification from the last 15 minutes, as any change to how they sign in does.
- A skip stays for the account: it isn't offered at the next sign in, and Security settings lets them add one whenever they like. A reset of their sign-in methods (the console's, `factors:reset`, `factors:reset-everyone`) offers one again.
- Someone who has a second factor is asked for it at every sign in, as before.
- Anyone granted an admin role, just in time or standing, has to add one before anything else, whether they skipped it or not, and can't skip it. Once nothing is granted to them, their choice stands again. The console still asks for a second factor and a verification from the last 15 minutes.
- Whatever asks for a second factor still sends someone without one to add it first, and on to where they were going once they have: an app's minimum level (the console's app settings, or `LANYARD_MINIMUM_ACR` for every app), a group's minimum level for its members, or an app's `acr_values`. To ask it of some people only, give them a group with a minimum level. The offer can't tell beforehand, so someone who skips on their way to such an app is sent back to add one.

What you give up:

- An account without a second factor is only as safe as its password and its mailbox: whoever has the password signs in as them, and so does whoever reads their email, through a password reset. Signed in, they reach every app the person uses through Lanyard.
- The risk checks have nothing more to ask of them. A sign in that looks unusual asks for a second factor only of someone who has one, so one that scores below a refusal (90) gets in with the password alone; from 60 the person is emailed about it.
- OWASP ASVS asks for a second factor of everyone at Level 2 (6.3.3). A password without one still has to be at least 15 characters (NIST SP 800-63B's rule for a password used alone), where one beside a second factor may be 8.
- Apps hear what the sign in reached (`acr` `aal1`), so one that needs more can ask for it, as above.

The setting is read at each request. Switched on, anyone without a second factor who may take no admin role is offered one at their next page. Switched off, everyone without one is sent to add one again, whatever they chose; switched back on, what they chose before stands. Start the app again after changing it ([operations.md](operations.md#after-changing-env)).

## In production

The values a production server runs with. The root `.env.example` has most of them, for `compose.yaml` ([install-docker.md](install-docker.md)) and, with the changes [install-bare-metal.md](install-bare-metal.md) lists, for a server of its own.

| Variable | In production |
|---|---|
| `APP_ENV`, `APP_DEBUG` | `production` and `false`, which `compose.yaml` sets whatever `.env` says. Under `local` the server shows its mail previews and demo links, may send the session cookie without `Secure`, and trusts any proxy |
| `APP_URL` | the site's `https://` address, which is also the issuer apps see |
| `APP_KEY` | required: `base64:` and 32 random bytes |
| `LANYARD_SECRETS` | required, as above |
| `APP_PREVIOUS_KEYS` | unset, until `APP_KEY` is rotated: then the old key, which stays until nothing made under it is needed ([operations.md](operations.md#rotating-app_key)) |
| `DB_CONNECTION`, `DB_*` | `pgsql`, PostgreSQL 18 |
| `CACHE_STORE`, `REDIS_HOST` | `redis`, on Valkey (or Redis) with no `maxmemory` and an append-only file: Keyring keeps its rate limits and risk locks in the cache. Nothing clears it on a deploy (no `cache:clear` or `optimize:clear`) |
| `SESSION_DRIVER`, `QUEUE_CONNECTION` | `database` |
| `MAIL_MAILER`, `MAIL_*` | `smtp`, with a `MAIL_FROM_ADDRESS`: no mail goes out without one |
| `LOG_CHANNEL` | `stderr`: the containers' output, or the journal under systemd |
| `KEYRING_SUPPORT_CONTACT` | your own address or page, which the security emails name |
| `TRUSTED_PROXIES` | the load balancer's addresses, only when one sits in front |
| `SESSION_SECURE_COOKIE` | unset, so the cookie is `Secure` and `__Host-` |
| `LANYARD_VERSION`, `SERVER_NAME`, `HTTP_PORT`, `HTTPS_PORT` | read by `compose.yaml` and Caddy, not the app: the release to run, the host name Caddy serves and gets a certificate for, and the host's ports |
