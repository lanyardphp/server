<?php

namespace App\Http\Controllers\Admin;

use App\Admin\AppName;
use App\Admin\ConsoleAuthorizer;
use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Date;
use Illuminate\Validation\Rule;
use Lanyard\Access\AccessReview;
use Lanyard\Access\AccessReviewItem;
use Lanyard\Access\AccessReviews;
use Lanyard\Access\Live;
use Lanyard\Access\Models\ClientAssignment;
use Lanyard\Access\Models\Group;
use Lanyard\Access\ReviewDecision;
use Lanyard\Admin\Ability;
use Lanyard\Admin\AdminRoles;
use Lanyard\Admin\RoleScope;
use Lanyard\Clients\Clients;
use Lanyard\Models\Client;

/**
 * The console's access reviews (Lanyard's AccessReviews): every review,
 * newest first, and one review's people, each with their last sign in and
 * what was decided; every active role reads them. An access admin over the
 * group or app (or over everything, or an owner) starts one, which is how
 * "Review again" starts the next, and keeps or removes each person, a
 * removal with a reason. Starting and deciding live under the group or app,
 * so the console's guard checks the ability over it; a review or item that
 * isn't of it is a 404, and the item's person is checked here: never one's
 * own access, and only an owner an admin's.
 *
 * @internal
 */
final class ReviewsController extends Controller
{
    public function __construct(private readonly AccessReviews $reviews, private readonly ConsoleAuthorizer $authorizer) {}

    public function index(): JsonResponse
    {
        // ponytail: a few queries per review; one query over the items if reviews run to thousands.
        return response()->json(['reviews' => array_map(function (AccessReview $review) {
            $items = $this->reviews->items($review);

            return [
                ...$this->row($review),
                'people' => count($items),
                'waiting' => count(array_filter($items, fn (AccessReviewItem $item) => $item->decision === null)),
            ];
        }, $this->reviews->all())]);
    }

    public function show(Request $request, string $review, Clients $clients): JsonResponse
    {
        $review = $this->review($review);
        $adminId = self::adminId($request);
        $scope = self::scope($review);
        $items = $this->reviews->items($review);
        $people = User::query()->whereKey([...array_map(fn (AccessReviewItem $item) => $item->userId, $items), ...array_filter(array_map(fn (AccessReviewItem $item) => $item->decidedBy, $items))])->get()->keyBy('id');
        $apps = Client::query()->whereKey(array_filter(array_map(fn (AccessReviewItem $item) => $item->lastSignInClientId, $items)))->get()->mapWithKeys(fn (Client $app) => [$app->id => AppName::of($app)]);
        $mayDecide = $this->authorizer->allows($adminId, Ability::RunAccessReviews, $scope);

        return response()->json([
            'review' => $this->row($review),
            'items' => collect($items)->map(fn (AccessReviewItem $item) => [
                'id' => $item->id,
                'personId' => $item->userId,
                'person' => $people->get($item->userId)->name ?? $item->userId,
                'email' => $people->get($item->userId)?->email,
                'lastSignInAt' => $item->lastSignInAt?->format(DATE_ATOM),
                'lastSignInApp' => $item->lastSignInClientId === null ? null : ($apps[$item->lastSignInClientId] ?? $item->lastSignInClientId),
                // Keep with nobody and no time: unanswered by the deadline.
                'decision' => $item->decision?->value,
                'decidedBy' => $item->decidedBy === null ? null : ($people->get($item->decidedBy)->name ?? $item->decidedBy),
                'decidedAt' => $item->decidedAt?->format(DATE_ATOM),
                // One allows() per person: fine for hundreds.
                'canDecide' => $mayDecide && $item->decision === null && $this->authorizer->allows($adminId, Ability::RunAccessReviews, $scope, $item->userId),
            ])->sortBy('person', SORT_STRING | SORT_FLAG_CASE)->values()->all(),
            'groups' => $review->clientId === null ? [] : $this->groups($review->clientId),
            'canStart' => ($review->clientId === null || $clients->stored($review->clientId) !== null)
                && $this->authorizer->allows($adminId, Ability::RunAccessReviews, $scope),
        ]);
    }

    public function startForGroup(Request $request, string $group): JsonResponse
    {
        return $this->start($request, Group::query()->find((int) $group) ?? abort(404));
    }

    /** Not a retired app's: nobody signs in to it. */
    public function startForApp(Request $request, string $client, Clients $clients): JsonResponse
    {
        return $this->start($request, $clients->stored($client) ?? abort(404));
    }

    public function decideForGroup(Request $request, string $group, string $review, string $item): JsonResponse
    {
        return $this->decide($request, RoleScope::group((int) $group), $review, $item);
    }

    public function decideForApp(Request $request, string $client, string $review, string $item): JsonResponse
    {
        return $this->decide($request, RoleScope::client($client), $review, $item);
    }

    /** A review of the group's members or the app's people, until AccessReviews' default deadline. */
    private function start(Request $request, Group|Client $of): JsonResponse
    {
        $review = $this->reviews->start($of, self::adminId($request));

        return response()->json(['id' => $review->id, 'message' => "A review of {$this->name($review)} is started."], 201);
    }

    private function decide(Request $request, RoleScope $scope, string $review, string $item): JsonResponse
    {
        $review = $this->review($review);
        $item = ConsoleAuthorizer::isId($item) ? $this->reviews->item((int) $item) : null;

        if ($item === null || $item->reviewId !== $review->id || ! self::scope($review)->equals($scope)) {
            abort(404);
        }

        $adminId = self::adminId($request);
        $this->authorizer->authorize($adminId, Ability::RunAccessReviews, $scope, $item->userId);
        $given = $request->validate([
            'decision' => ['required', Rule::enum(ReviewDecision::class)],
            // Core asks for it too; asked here, the console says it as for its other reasons.
            'reason' => [Rule::requiredIf($request->input('decision') === ReviewDecision::Remove->value), 'nullable', 'string', 'max:'.AdminRoles::REASON_MAX_LENGTH],
        ]);
        $decision = ReviewDecision::from($given['decision']);

        $this->reviews->decide($item->id, $decision, $given['reason'] ?? null, $adminId);

        $name = User::query()->find($item->userId)->name ?? $item->userId;

        return response()->json(['message' => $decision === ReviewDecision::Keep ? "{$name} is kept." : "{$name} is removed from {$this->name($review)}."]);
    }

    /**
     * The groups the app is assigned to now, each with its newest review.
     *
     * @return list<array{id: int, name: string, reviewId: int|null}>
     */
    private function groups(string $clientId): array
    {
        $newest = collect($this->reviews->all())->whereNotNull('groupId')->unique('groupId')->keyBy('groupId');

        return array_values(ClientAssignment::query()->with('group')->where('client_id', $clientId)->whereNotNull('group_id')->tap(new Live(Date::now()))->get()
            ->map(fn (ClientAssignment $assignment) => ['id' => (int) $assignment->group_id, 'name' => (string) $assignment->group?->display_name, 'reviewId' => $newest->get($assignment->group_id)?->id])
            ->sortBy('name', SORT_STRING | SORT_FLAG_CASE)->all());
    }

    /** @return array{id: int, kind: string, scopeId: int|string, name: string, startedAt: string, startedBy: string|null, deadline: string, ended: bool} */
    private function row(AccessReview $review): array
    {
        return [
            'id' => $review->id,
            'kind' => $review->groupId === null ? 'app' : 'group',
            'scopeId' => $review->groupId ?? (string) $review->clientId,
            'name' => $this->name($review),
            'startedAt' => $review->startedAt->format(DATE_ATOM),
            'startedBy' => $review->startedBy === null ? null : (User::query()->find($review->startedBy)->name ?? $review->startedBy),
            'deadline' => $review->deadline->format(DATE_ATOM),
            'ended' => $review->ended,
        ];
    }

    /** The group's or app's name; a review goes with its group or app. */
    private function name(AccessReview $review): string
    {
        if ($review->groupId !== null) {
            return (string) (Group::query()->find($review->groupId)->display_name ?? "Group {$review->groupId}");
        }

        $app = Client::query()->find($review->clientId);

        return $app === null ? (string) $review->clientId : AppName::of($app);
    }

    /** The review by its ID as stored ("012" isn't 12), or a 404. */
    private function review(string $id): AccessReview
    {
        return (ConsoleAuthorizer::isId($id) ? $this->reviews->find((int) $id) : null) ?? abort(404);
    }

    private static function scope(AccessReview $review): RoleScope
    {
        return $review->groupId === null ? RoleScope::client((string) $review->clientId) : RoleScope::group($review->groupId);
    }

    private static function adminId(Request $request): string
    {
        return (string) $request->user()->getAuthIdentifier();
    }
}
