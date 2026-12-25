<?php

namespace App\Admin;

use Lanyard\Models\Client;

/**
 * An app as the console names it in its words: an agent names itself, so
 * its metadata document's host goes beside the name, and an agent calling
 * itself after a registered app reads as something else.
 *
 * @internal
 */
final class AppName
{
    public static function of(Client $client): string
    {
        $host = $client->metadataDocumentHost();

        return $host === null ? $client->name : "{$client->name} ({$host})";
    }
}
