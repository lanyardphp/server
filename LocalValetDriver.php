<?php

use App\Support\LaravelPaths;
use Valet\Drivers\LaravelValetDriver;

require_once __DIR__.'/api/app/Support/LaravelPaths.php';

/**
 * Valet's driver for this repo, for development only: it serves the paths
 * docker/caddy/laravel-paths lists (the ones for developing included) from
 * Laravel in api/, and every other from the Nuxt app's build in
 * web/.output/public (npm run build in web/), as docker/Caddyfile does. The
 * app's documents get the headers the Caddyfile gives them, but HSTS, from
 * the build's web/.output/csp.json; its other files get Valet's own.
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

        $file = $this->nuxtFile($sitePath, $uri);

        // A document goes through frontControllerPath(), which sends its headers.
        return str_ends_with($file, '.html') ? false : $file;
    }

    /**
     * Laravel's front controller, or the Nuxt app's document, which Valet
     * then requires and so prints as it is, once its headers are sent.
     */
    public function frontControllerPath(string $sitePath, string $siteName, string $uri): ?string
    {
        if ($this->isLaravelPath($sitePath, $uri)) {
            return parent::frontControllerPath("$sitePath/api", $siteName, $uri);
        }

        $this->sendDocumentHeaders($sitePath, $uri);

        return $this->nuxtFile($sitePath, $uri);
    }

    /**
     * The build's headers for the app's documents (web/scripts/csp.ts): its
     * Content-Security-Policy and the rest, and no Referer from the pages
     * emailed links open.
     */
    private function sendDocumentHeaders(string $sitePath, string $uri): void
    {
        $build = json_decode((string) file_get_contents("$sitePath/web/.output/csp.json"), true);

        foreach ($build['headers'] as $name => $value) {
            header("$name: $value");
        }

        if (preg_match("~{$build['emailedLink']}~", $uri) === 1) {
            header('Referrer-Policy: no-referrer');
        }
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
