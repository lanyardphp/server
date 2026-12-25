# Security

Please report a vulnerability privately, through GitHub's private vulnerability reporting on the monorepo: [`lanyardphp/lanyard`](https://github.com/lanyardphp/lanyard), Security, "Report a vulnerability". Not in an issue or a pull request. That one intake covers this server as well as every package and the example app.

Fixes go into the newest 0.x minor version, as a patch release, for the server and the packages alike; an older minor version gets none. Before 1.0.0 a minor version may change what [the public surface](docs/public-api.md) lists, so taking a fix can mean moving to the newest minor version first, as [upgrading](docs/upgrading.md) says. Private vulnerability reporting is turned on when the repositories go public.
