# Operations

What to do on the server itself when the console can't help. With Docker, run the commands in the folder that holds `compose.yaml`; on your own server, as `lanyard` in `/srv/lanyard/current/api`. The comment above each command block names it.

## Break-glass

When nobody can act as an owner in the console: the only owners lost their second factor, say, or nobody is eligible to be an owner any more. Whoever can run commands on the server can already do anything Lanyard can, so the way back in starts there, and the audit log keeps each part of it.

For the person who'll be the owner (`you@example.com` below), in this order:

1. See who may be an owner. If they aren't eligible to be one, make them eligible. `lanyard:admin grant` refuses an address that hasn't been checked yet.
2. If they lost their second factor, reset their sign-in methods: every one but the password goes (recovery codes too), and they're signed out everywhere. Check it's them asking first, outside Lanyard, in person or on a call you made: whoever has their password can add a second factor once the methods are gone. They're emailed about each one removed.
3. They sign in with their password and add a second factor. They may have to choose a new password before anything else.
4. Make them an owner for an hour. This skips the console's verification from the last few minutes, writes `break_glass_activated` with the reason to the audit log, logs an alert, and every admin page says so while it lasts. The console still asks them to sign in with a second factor and to verify again.
5. In the console, fix what locked everyone out, and let a second person be an owner (Admin roles) so one lost phone can't do it again. The hour ends on its own, and nothing of it is left after.

### With Docker

<!-- check: docker-admin-list -->
```sh
docker compose exec app php api/artisan lanyard:admin list
```

<!-- check: docker-admin-grant -->
```sh
docker compose exec app php api/artisan lanyard:admin grant you@example.com owner
```

<!-- check: docker-factors-reset -->
```sh
docker compose exec app php api/artisan factors:reset you@example.com --reason="Lost their phone, checked on a call"
```

<!-- check: docker-break-glass -->
```sh
docker compose exec app php api/artisan lanyard:break-glass you@example.com --reason="No owner could sign in"
```

### On your own server

<!-- check: bare-metal-admin-list -->
```sh
cd /srv/lanyard/current/api
runuser -u lanyard -- php artisan lanyard:admin list
```

<!-- check: bare-metal-admin-grant -->
```sh
cd /srv/lanyard/current/api
runuser -u lanyard -- php artisan lanyard:admin grant you@example.com owner
```

<!-- check: bare-metal-factors-reset -->
```sh
cd /srv/lanyard/current/api
runuser -u lanyard -- php artisan factors:reset you@example.com --reason="Lost their phone, checked on a call"
```

<!-- check: bare-metal-break-glass -->
```sh
cd /srv/lanyard/current/api
runuser -u lanyard -- php artisan lanyard:break-glass you@example.com --reason="No owner could sign in"
```

An owner resets someone else's sign-in methods from their page in the console instead (People, then "Reset sign-in methods…"), as does an access admin over everything for someone who isn't an admin.
