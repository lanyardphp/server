<?php

namespace App\Support;

/**
 * The paths docker/caddy/laravel-paths hands to Laravel, read as Caddy reads
 * them: its @laravel matcher's on every server, its @laravel_local matcher's
 * only while developing. Every other path is the Nuxt app's. For what can't
 * ask Caddy: the route coverage test and LocalValetDriver.php, which loads
 * this file by its path, so it needs nothing but PHP.
 */
final readonly class LaravelPaths
{
    /** @param array<string, list<string>> $patterns each matcher's path patterns, by its name */
    private function __construct(private array $patterns) {}

    public static function read(string $file): self
    {
        $patterns = [];
        $matcher = '';

        foreach (file($file, FILE_IGNORE_NEW_LINES) ?: [] as $line) {
            $words = preg_split('/\s+/', trim($line), flags: PREG_SPLIT_NO_EMPTY) ?: [''];

            if (preg_match('/^@(\w+)$/', $words[0], $name) === 1) {
                $matcher = $name[1];
            }

            if ($words[0] === 'path') {
                $patterns[$matcher] = [...$patterns[$matcher] ?? [], ...array_slice($words, 1)];
            }
        }

        return new self($patterns);
    }

    /** @return list<string> */
    public function everywhere(): array
    {
        return $this->patterns['laravel'] ?? [];
    }

    /** @return list<string> */
    public function whileDeveloping(): array
    {
        return $this->patterns['laravel_local'] ?? [];
    }

    public function serves(string $path, bool $developing): bool
    {
        $patterns = $developing ? [...$this->everywhere(), ...$this->whileDeveloping()] : $this->everywhere();

        return array_any($patterns, fn (string $pattern) => self::matches($pattern, $path));
    }

    /** Caddy's path matcher: the whole path, or its start when the pattern ends in *, in any case. */
    public static function matches(string $pattern, string $path): bool
    {
        if (str_ends_with($pattern, '*')) {
            return str_starts_with(strtolower($path), strtolower(substr($pattern, 0, -1)));
        }

        return strcasecmp($pattern, $path) === 0;
    }
}
