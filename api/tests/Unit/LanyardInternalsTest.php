<?php

namespace Tests\Unit;

use PHPUnit\Framework\TestCase;
use RecursiveDirectoryIterator;
use RecursiveIteratorIterator;
use ReflectionClass;

/**
 * Lanyard marks the classes it may change in any release @internal, so the
 * app keeps to the rest: what Lanyard's public API list (the monorepo's
 * docs/public-api.md) keeps through 1.x.
 */
class LanyardInternalsTest extends TestCase
{
    public function test_the_app_uses_no_class_lanyard_marks_internal()
    {
        $internal = [];

        foreach (self::lanyardNames() as $name => $file) {
            $doc = (new ReflectionClass($name))->getDocComment();

            if ($doc !== false && preg_match('/^\s*(?:\/\*\*|\*)\s*@internal\b/m', $doc)) {
                $internal[] = "{$name} ({$file})";
            }
        }

        $this->assertSame([], $internal);
    }

    /**
     * The Lanyard names the app's code imports or writes out in full, each
     * with a file it's in.
     *
     * @return array<class-string, string>
     */
    private static function lanyardNames(): array
    {
        $root = dirname(__DIR__, 2);
        $names = [];

        foreach (['app', 'bootstrap', 'config', 'database', 'routes'] as $folder) {
            $files = new RecursiveIteratorIterator(new RecursiveDirectoryIterator("{$root}/{$folder}", RecursiveDirectoryIterator::SKIP_DOTS));

            foreach ($files as $file) {
                if ($file->getExtension() !== 'php') {
                    continue;
                }

                $previous = null;

                foreach (token_get_all(file_get_contents($file->getPathname())) as $token) {
                    if (! is_array($token) || $token[0] === T_WHITESPACE) {
                        continue;
                    }

                    $name = match (true) {
                        $token[0] === T_NAME_FULLY_QUALIFIED => ltrim($token[1], '\\'),
                        $token[0] === T_NAME_QUALIFIED && $previous === T_USE => $token[1],
                        default => null,
                    };

                    if ($name !== null && str_starts_with($name, 'Lanyard\\')) {
                        $names[$name] ??= substr($file->getPathname(), strlen($root) + 1);
                    }

                    $previous = $token[0];
                }
            }
        }

        return $names;
    }
}
