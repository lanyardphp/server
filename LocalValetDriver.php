<?php

use App\Support\LaravelPaths;
use Valet\Drivers\LaravelValetDriver;

require_once __DIR__.'/api/app/Support/LaravelPaths.php';

/**
 * Valet's driver for this repo, for development only: it serves the paths
 * docker/caddy/laravel-paths lists (the ones for developing included) from
 * Laravel in api/, and every other from the Nuxt app's build in
 * web/.output/public (npm run build in web/), as docker/Caddyfile does. It
 * sends none of the Caddyfile's headers: the browser suite and the compose
 * suite check those.
 */
class LocalValetDriver extends LaravelValetDriver
{
    public function serves(string $sitePath, string $siteName, string $uri): bool
    {
        return true;
    }

    public function isStaticFile(string $sitePath, string $siteName, string $uri)
    {
        if ($this->isLaravelPath($sitePath, $uri)) {
            return parent::isStaticFile("$sitePath/api", $siteName, $uri);
        }

        return $this->nuxtFile($sitePath, $uri);
    }

    /**
     * Laravel's front controller, or, for the paths Valet asks only this
     * about (/ and *.php), the Nuxt app's document, which Valet then requires
     * and so prints as it is.
     */
    public function frontControllerPath(string $sitePath, string $siteName, string $uri): ?string
    {
        if ($this->isLaravelPath($sitePath, $uri)) {
            return parent::frontControllerPath("$sitePath/api", $siteName, $uri);
        }

        return $this->nuxtFile($sitePath, $uri);
    }

    private function isLaravelPath(string $sitePath, string $uri): bool
    {
        return LaravelPaths::read("$sitePath/docker/caddy/laravel-paths")->serves($uri, developing: true);
    }

    /** docker/caddy/spa's try_files: the file, its folder's index.html, or 200.html. */
    private function nuxtFile(string $sitePath, string $uri): string
    {
        $public = "$sitePath/web/.output/public";

        foreach (["$public$uri", "$public$uri/index.html"] as $file) {
            if (is_file($file)) {
                return $file;
            }
        }

        return "$public/200.html";
    }
}
