<?php

namespace Tests\Feature;

use App\Http\Middleware\HandleInertiaRequests;
use App\Http\Middleware\SendPageLoadsToTheApp;
use Illuminate\Support\Facades\Route;
use Tests\TestCase;

/**
 * With Keyring's routes under a prefix, a page load of one of them (an
 * emailed link, one of Keyring's own redirects) goes to the Nuxt app's page
 * at the same path without the prefix, query and all, before Keyring's
 * controller runs, so nothing is done twice: no challenge is presented to
 * a page load and again to the page's own request. The page's requests ask
 * for JSON and get through.
 */
class SendPageLoadsToTheAppTest extends TestCase
{
    private const string QUERY = 'email=ada%40example.test&expires=1766140200&signature=abc';

    private int $handled = 0;

    protected function setUp(): void
    {
        parent::setUp();

        config(['keyring.prefix' => 'api']);

        Route::middleware(['web', SendPageLoadsToTheApp::class])
            ->match(['GET', 'POST'], 'api/reset-password/{token}', function () {
                $this->handled++;

                return ['handled' => true];
            });
    }

    public function test_a_page_load_goes_to_the_apps_page_with_its_query_before_the_controller_runs()
    {
        $this->get('/api/reset-password/the-token?'.self::QUERY)
            ->assertRedirect('/reset-password/the-token?'.self::QUERY);
        $this->call('HEAD', '/api/reset-password/the-token?'.self::QUERY)
            ->assertRedirect('/reset-password/the-token?'.self::QUERY);

        $this->assertSame(0, $this->handled);
    }

    /**
     * A React page's Inertia visit, such as after a console action answered
     * 423, loads the app's page in full rather than getting a redirect
     * Inertia can't show.
     */
    public function test_an_inertia_visit_loads_the_apps_page_in_full()
    {
        $this->withHeaders(['X-Inertia' => 'true', 'X-Requested-With' => 'XMLHttpRequest', 'X-Inertia-Version' => (string) app(HandleInertiaRequests::class)->version(request())])
            ->get('/api/reset-password/the-token?'.self::QUERY)
            ->assertStatus(409)
            ->assertHeader('X-Inertia-Location', url('/reset-password/the-token').'?'.self::QUERY);

        $this->assertSame(0, $this->handled);
    }

    public function test_the_apps_own_requests_get_through()
    {
        $this->getJson('/api/reset-password/the-token?'.self::QUERY)->assertOk()->assertJsonPath('handled', true);
        $this->post('/api/reset-password/the-token')->assertOk();

        $this->assertSame(2, $this->handled);
    }

    public function test_without_a_prefix_nothing_is_sent_anywhere()
    {
        config(['keyring.prefix' => '']);

        $this->get('/api/reset-password/the-token')->assertOk();

        $this->assertSame(1, $this->handled);
    }
}
