<?php

namespace App\Http\Middleware;

use App\Admin\ConsoleAuthorizer;
use App\Admin\ConsoleContext;
use Closure;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\ResponseFactory;
use Lanyard\Admin\AdminRole;
use Lanyard\Admin\AdminRoles;
use Symfony\Component\HttpFoundation\Response;

/**
 * The admin console's own gate, after the routes' second factor and recent
 * verification: someone never made an admin gets a 403, someone eligible
 * with no role active is sent to activate one (admin:eligible lets them
 * through, for that page), and the route must allow what an active role
 * holds (ConsoleAuthorizer). The Nuxt app asks in JSON, so it's told why
 * (a 403 with the reason "activate") and where to go, as one of Keyring's
 * redirects, which its forms follow too. The console's
 * pages Inertia still renders get what the admin layout shows
 * (ConsoleContext) as shared props.
 *
 * @internal
 */
final readonly class AdminConsole
{
    public function __construct(
        private AdminRoles $roles,
        private ConsoleAuthorizer $authorizer,
        private ConsoleContext $context,
        private ResponseFactory $inertia,
    ) {}

    public function handle(Request $request, Closure $next, string $needs = 'active'): Response
    {
        $adminId = (string) $request->user()?->getAuthIdentifier();
        // Reading them ends any whose time is up.
        $roles = $this->roles->of($adminId);

        abort_if($roles === [], 403);

        if ($needs !== 'eligible') {
            if (! array_filter($roles, fn (AdminRole $role) => $role->isActive())) {
                return $this->toActivate($request);
            }

            $this->authorizer->authorizeRoute($request, $adminId);
        }

        $this->inertia->share([
            'adminNav' => fn () => $this->context->nav($adminId),
            'adminRoles' => fn () => $this->context->roles($adminId),
            'breakGlass' => fn () => $this->context->breakGlass(),
        ]);

        return $next($request);
    }

    private function toActivate(Request $request): Response
    {
        if ($request->expectsJson()) {
            return new JsonResponse([
                'message' => 'Activate an admin role first.',
                'reason' => 'activate',
                'redirect' => ConsoleContext::page('admin.activate'),
            ], 403);
        }

        // A full load from a page Inertia renders: the activation page is the Nuxt app's.
        return Inertia::location(ConsoleContext::page('admin.activate'));
    }
}
