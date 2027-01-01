<?php

namespace Tests;

use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use Illuminate\Testing\TestResponse;
use Keyring\Testing\InteractsWithKeyring;

abstract class TestCase extends BaseTestCase
{
    use InteractsWithKeyring;

    /**
     * The props of each of Keyring's pages the Nuxt app reads, by page, as
     * web/app/types/api.ts has them: Keyring's own and this app's beside them.
     */
    private const array KEYRING_PAGES = [
        'login' => ['canResetPassword', 'canRegister', 'status', 'email', 'app', 'registration' => ['open', 'invited', 'domains']],
        'register' => ['registration' => ['open', 'invited', 'domains']],
        'challenge' => ['purpose', 'factor', 'authenticator', 'challenge', 'alternatives', 'canTrustDevice', 'app'],
        'confirm' => ['purpose', 'factor', 'authenticator', 'challenge', 'alternatives', 'canTrustDevice', 'app', 'for'],
        'forgot-password' => ['status'],
        'reset-password' => ['token', 'email'],
        'verify-email' => ['status'],
        'email-verification' => ['email', 'url', 'expires', 'signature'],
        'email-change' => ['action', 'url', 'token'],
        'device-report' => ['device', 'url', 'expires', 'signature'],
    ];

    /**
     * The data of each of the app's own pages the Nuxt app reads, by the
     * name of the route under /api that answers it, as web/app/types/api.ts
     * has it.
     */
    private const array APP_PAGES = [
        'home' => [],
        'dashboard' => [
            'session' => ['signedInAt', 'factors', 'assurance', 'lapsed'],
            'yourApps' => ['open', 'requestable'],
            'connectedApps',
            'demoSettings' => ['locator', 'breachCheck' => ['signIns'], 'emailPreviews'],
        ],
        'agents' => ['agents'],
        'profile.edit' => ['mustVerifyEmail', 'pendingEmail', 'emailChangeKeys'],
        'security.edit' => ['authenticators', 'enrollable', 'devices', 'sessions', 'activity', 'assurance', 'hasSecondFactor', 'secondFactor', 'mustChangePassword'],
        'admin.context' => ['adminNav', 'adminRoles', 'breakGlass'],
        'admin.home' => ['standing'],
        'admin.activate' => ['roles' => ['*' => ['id', 'role', 'label', 'scope', 'activeUntil', 'active']], 'durations', 'preselected'],
        'admin.apps' => ['agents', 'kind', 'counts' => ['all'], 'apps' => ['*' => self::APP_ROW], 'waiting' => ['*' => ['name', 'app', 'at']], 'signingKey', 'canAddApp'],
        'admin.agents' => ['agents', 'apps' => ['*' => self::APP_ROW]],
        'admin.apps.create' => [],
        'admin.apps.show' => [
            'tab',
            'app' => ['id', 'name', 'host', 'kind', 'retired', 'retiredAt', 'minimumLevel', 'minimumRaised', 'access', 'signals', 'lastSignInAt', 'confidential', 'metadataDocument', 'redirectUris', 'postLogoutRedirectUris', 'backchannelLogoutUri', 'scopes', 'claims', 'sector', 'minAcr', 'initiateLoginUri', 'refreshTokens', 'firstParty', 'everyone', 'requestable', 'previousSecretUntil'],
            'levels', 'who' => ['groups', 'people'], 'groups', 'waiting', 'stream', 'deliveries', 'activity',
            'can' => ['changeSettings', 'manageAccess', 'makeFirstParty', 'rotateSecret', 'retire'], 'canReview',
        ],
        'admin.keys' => ['keys' => ['*' => ['kid', 'state', 'retiredAt']], 'canManage'],
        'admin.roles' => [
            'roles' => ['*' => ['id', 'personId', 'person', 'email', 'role', 'scope', 'activeUntil', 'active', 'canChange']],
            'groups' => ['*' => ['name', 'displayName']],
            'apps' => ['*' => ['id', 'name']],
            'standing',
        ],
        'admin.requests' => [
            'state',
            'counts' => ['waiting', 'approved', 'declined', 'ended'],
            'requests' => ['*' => ['id', 'appId', 'app', 'person', 'email', 'groups', 'reason', 'at', 'level', 'factors', 'decidedBy', 'decidedAt', 'until', 'canDecide']],
            'ending' => ['*' => ['personId', 'person', 'email', 'app', 'appId', 'group', 'groupId', 'givenBy', 'why', 'until', 'canExtend']],
        ],
        'admin.people' => ['search', 'people' => ['*' => ['id', 'name', 'email', 'groups', 'factors']], 'more', 'canInvite'],
        'admin.people.show' => [
            'person' => ['id', 'name', 'email', 'verified', 'joinedAt', 'disabledAt'],
            'groups' => ['*' => ['name', 'until']],
            'assignments' => ['*' => ['app', 'appId', 'until']],
            'grants' => ['*' => ['app', 'appId', 'firstSignedInAt', 'lastSignedInAt']],
            'sessions', 'factors' => ['*' => ['factor', 'name', 'createdAt', 'lastUsedAt']], 'log', 'canEndSessions', 'canOffboard', 'canResetFactors',
        ],
        'admin.groups' => ['groups' => ['*' => ['id', 'name', 'displayName', 'members', 'apps', 'minAcr']], 'canManage'],
        'admin.groups.show' => [
            'group' => ['id', 'name', 'displayName', 'minAcr'],
            'members' => ['*' => ['id', 'name', 'email', 'until', 'canRemove']],
            'apps' => ['*' => ['app', 'appId', 'until']],
            'canManage', 'canManageMembers', 'canChangeMinimum', 'levels', 'canReview',
        ],
        'admin.reviews' => ['reviews' => ['*' => [...self::REVIEW, 'people', 'waiting']]],
        'admin.reviews.show' => [
            'review' => self::REVIEW,
            'items' => ['*' => ['id', 'personId', 'person', 'email', 'lastSignInAt', 'lastSignInApp', 'decision', 'decidedBy', 'decidedAt', 'canDecide']],
            'groups' => ['*' => ['id', 'name', 'reviewId']],
            'canStart',
        ],
        'admin.lockouts' => ['people' => ['*' => ['id', 'name', 'email', 'locks' => ['*' => ['factor', 'everywhere', 'since']], 'canUnlock']]],
        'admin.minimums' => ['provider' => ['acr', 'variable'], 'apps' => ['*' => ['id', 'name', 'minAcr']], 'groups' => ['*' => ['id', 'displayName', 'minAcr']]],
        'admin.reports' => ['tab', 'mfa', 'inactive', 'apps'],
        'admin.activity' => [
            'kind',
            'lines' => ['*' => ['id', 'at', 'key', 'text', 'wentWell']],
            'before',
            'sent' => ['*' => ['app', 'status', 'deliveredAt', 'queued', 'failed', 'lastAnswer', 'triedAt', 'nextTryAt']],
            'received' => ['*' => ['issuer', 'app', 'events', 'receivedAt']],
            'canExport',
            'csrfToken',
        ],
    ];

    /** One app in the console's lists, as the Nuxt app reads it. */
    private const array APP_ROW = ['id', 'name', 'host', 'kind', 'retired', 'retiredAt', 'minimumLevel', 'minimumRaised', 'access', 'signals', 'lastSignInAt'];

    /** An access review in the console, as the Nuxt app reads it. */
    private const array REVIEW = ['id', 'kind', 'scopeId', 'name', 'startedAt', 'startedBy', 'deadline', 'ended'];

    /** What /api/session answers, every key of it the Nuxt app reads. */
    private const array SESSION = ['user', 'name', 'now', 'status', 'statusMessage', 'replaceRecoveryCodes', 'demoLocation', 'demo'];

    protected function setUp(): void
    {
        parent::setUp();

        // Don't call the breached-password API from tests.
        config(['keyring.passwords.uncompromised' => false]);
    }

    /**
     * One of Keyring's pages as the Nuxt app loads it: JSON that's never
     * cached or sniffed (its props can hold an emailed link's token), with
     * the page's name and every prop the app reads.
     */
    protected function assertKeyringPage(TestResponse $response, string $page): TestResponse
    {
        return $response
            ->assertHeader('Content-Type', 'application/json')
            ->assertHeader('Cache-Control', 'no-store, private')
            ->assertHeader('X-Content-Type-Options', 'nosniff')
            ->assertJsonPath('page', $page)
            ->assertJsonStructure(['page', 'props' => self::KEYRING_PAGES[$page]]);
    }

    /**
     * One of the app's own pages as the Nuxt app loads it: JSON that's never
     * sniffed, with every key of it the page reads.
     */
    protected function assertAppPage(TestResponse $response, string $route): TestResponse
    {
        return $response
            ->assertOk()
            ->assertHeader('Content-Type', 'application/json')
            ->assertHeader('X-Content-Type-Options', 'nosniff')
            ->assertJsonStructure(self::APP_PAGES[$route]);
    }

    /** /api/session's answer, with every key the Nuxt app reads. */
    protected function assertSession(TestResponse $response): TestResponse
    {
        return $response->assertJsonStructure(self::SESSION);
    }
}
