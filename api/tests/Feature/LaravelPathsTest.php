<?php

namespace Tests\Feature;

use App\Support\LaravelPaths;
use Illuminate\Routing\Route as RouteDefinition;
use Illuminate\Support\Facades\Route;
use Tests\TestCase;

/**
 * FrankenPHP (docker/Caddyfile), Valet and the nginx example
 * (docs/nginx.conf) hand a request to Laravel only when its path is in
 * docker/caddy/laravel-paths; every other path is the Nuxt app's. A route
 * missing from that file can't be reached, and a path in it that no route
 * answers hides the Nuxt app's page behind Laravel's 404.
 */
class LaravelPathsTest extends TestCase
{
    /** Files in public/, which no route answers. */
    private const FILES = ['/images/emails/*'];

    public function test_every_route_is_on_a_path_laravel_serves()
    {
        $paths = $this->laravelPaths();

        foreach ($this->routePaths() as $path) {
            $this->assertTrue($paths->serves($path, developing: false), "$path isn't in docker/caddy/laravel-paths.");
        }
    }

    public function test_every_path_laravel_serves_has_a_route_or_is_a_file()
    {
        $routePaths = $this->routePaths();

        foreach (array_diff($this->laravelPaths()->everywhere(), self::FILES) as $pattern) {
            $this->assertTrue($this->anyMatches($pattern, $routePaths), "No route answers $pattern.");
        }
    }

    public function test_the_routes_only_there_while_developing_are_on_paths_laravel_serves_only_while_developing()
    {
        $paths = $this->laravelPaths();
        $everywhere = $this->routePaths();
        $this->registerTheRoutesForDeveloping();
        $developing = array_diff($this->routePaths(), $everywhere);

        $this->assertNotEmpty($developing);

        foreach ($developing as $path) {
            $this->assertTrue($paths->serves($path, developing: true), "$path isn't in docker/caddy/laravel-paths.");
            $this->assertFalse($paths->serves($path, developing: false), "$path is served outside development.");
        }

        foreach ($paths->whileDeveloping() as $pattern) {
            $this->assertTrue($this->anyMatches($pattern, $developing), "No route answers $pattern while developing.");
        }
    }

    /**
     * Laravel serves the API, the protocol, invitation links, the health
     * checks and the emails' images; every page and every other file is the
     * Nuxt app's, the favicons and robots.txt included.
     */
    public function test_laravel_serves_only_the_api_the_protocol_and_the_emails_images()
    {
        $paths = $this->laravelPaths();

        $this->assertEqualsCanonicalizing(
            ['/api', '/api/*', '/oauth/*', '/.well-known/*', '/invitations/*', '/up', '/ready', '/images/emails/*'],
            $paths->everywhere(),
        );
        $this->assertEqualsCanonicalizing(['/try/*', '/emails', '/emails/*'], $paths->whileDeveloping());
    }

    /**
     * nginx can't read Caddy's matcher, so the example writes the same paths
     * as one case-insensitive regex location: whatever Caddy gives Laravel,
     * it does, and nothing more.
     */
    public function test_the_nginx_example_sends_laravel_the_paths_caddy_does()
    {
        $paths = $this->laravelPaths();
        $location = $this->nginxLaravelLocation();

        foreach ($this->probePaths($paths) as $path) {
            $this->assertSame(
                $paths->serves($path, developing: false),
                preg_match("#{$location}#i", $path) === 1,
                "docs/nginx.conf and docker/caddy/laravel-paths disagree on $path.",
            );
        }
    }

    public function test_a_path_matches_as_caddy_matches_it()
    {
        $this->assertTrue(LaravelPaths::matches('/login', '/login'));
        $this->assertFalse(LaravelPaths::matches('/login', '/login/totp'));
        $this->assertTrue(LaravelPaths::matches('/login/*', '/login/totp'));
        $this->assertFalse(LaravelPaths::matches('/login/*', '/login'));
        $this->assertFalse(LaravelPaths::matches('/login/*', '/logins/x'));
        $this->assertTrue(LaravelPaths::matches('/admin/*', '/ADMIN/apps'));
    }

    private function laravelPaths(): LaravelPaths
    {
        return LaravelPaths::read(base_path('../docker/caddy/laravel-paths'));
    }

    /**
     * A path each route answers, with x for every parameter, and once more
     * without its optional parameters.
     *
     * @return list<string>
     */
    private function routePaths(): array
    {
        return collect(Route::getRoutes()->getRoutes())
            ->flatMap(fn (RouteDefinition $route) => [
                $route->uri(),
                preg_replace('#/?\{\w+\?}#', '', $route->uri()),
            ])
            ->map(fn (string $uri) => '/'.ltrim(preg_replace('#\{\w+\??}#', 'x', $uri), '/'))
            ->unique()
            ->values()
            ->all();
    }

    /** The regex of the nginx example's one case-insensitive location, Laravel's. */
    private function nginxLaravelLocation(): string
    {
        $config = file_get_contents(base_path('../docs/nginx.conf'));

        $this->assertSame(1, preg_match_all('/^\s*location ~\* (\S+) \{$/m', $config, $locations));

        return $locations[1][0];
    }

    /**
     * Every route's path, each path the matcher lists with and without its
     * trailing slash, with a letter more and in capitals, and the Nuxt app's
     * pages.
     *
     * @return list<string>
     */
    private function probePaths(LaravelPaths $paths): array
    {
        $listed = collect($paths->everywhere())
            ->map(fn (string $pattern) => rtrim($pattern, '*'))
            ->flatMap(fn (string $path) => [$path, rtrim($path, '/')])
            ->flatMap(fn (string $path) => [$path, "{$path}x", strtoupper($path)]);

        return $listed
            ->merge($this->routePaths())
            ->merge(['/', '/login', '/interaction/consent', '/reset-password/x', '/admin/apps', '/emails', '/try/x'])
            ->unique()
            ->values()
            ->all();
    }

    /** @param list<string> $paths */
    private function anyMatches(string $pattern, array $paths): bool
    {
        return array_any($paths, fn (string $path) => LaravelPaths::matches($pattern, $path));
    }

    /** The routes routes/web.php only registers while running locally, registered again as they'd be there. */
    private function registerTheRoutesForDeveloping(): void
    {
        $this->app['env'] = 'local';
        Route::middleware('web')->group(base_path('routes/web.php'));
    }
}
