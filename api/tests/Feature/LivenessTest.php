<?php

namespace Tests\Feature;

use Illuminate\Routing\Router;
use Tests\TestCase;

/**
 * GET /up, for a load balancer or a container's healthcheck: PHP answers.
 * Laravel's own page there loads a script and fonts from CDNs, which would
 * run on the origin that holds the session, so /up answers plain JSON.
 */
class LivenessTest extends TestCase
{
    public function test_a_browser_gets_json_that_loads_nothing_and_starts_no_session(): void
    {
        $response = $this->get('/up', ['Accept' => 'text/html'])
            ->assertOk()
            ->assertHeader('Content-Type', 'application/json')
            ->assertExactJson(['status' => 'up']);

        $this->assertSame([], $response->headers->getCookies());
        $router = app(Router::class);
        $this->assertSame([], $router->gatherRouteMiddleware($router->getRoutes()->getByName('up')), 'No route middleware: no session, no throttle');
    }
}
