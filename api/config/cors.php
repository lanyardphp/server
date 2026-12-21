<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Cross-Origin Resource Sharing (CORS) Configuration
    |--------------------------------------------------------------------------
    |
    | None. The Nuxt app is served from this origin and signs in with the
    | session cookie, so nothing under /api answers another origin: Laravel's
    | default, any origin on api/*, would put the cookie-authenticated
    | endpoints within reach of every site. The directory API is called by
    | servers, which don't need CORS.
    |
    */

    'paths' => [],

    'allowed_methods' => [],

    'allowed_origins' => [],

    'allowed_origins_patterns' => [],

    'allowed_headers' => [],

    'exposed_headers' => [],

    'max_age' => 0,

    'supports_credentials' => false,

];
