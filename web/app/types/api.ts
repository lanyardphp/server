import type {
    Authenticator,
    ChallengeProps,
    LoginProps,
    Session as KeyringSession,
} from '@entity/keyring/vue-headless';
import type { Assurance, Place } from '~/utils/format';

/** An admin role someone may take: owner, app admin or access admin. */
export type AdminRoleTag = {
    role: string;
    /** The group or app it's narrowed to, or null for everything. */
    scope: string | null;
    /** When an activation ends, or null: not active, or standing. */
    activeUntil: string | null;
    /** Active now: until activeUntil, or standing (lanyard.admin.standing_roles), with no end. */
    active: boolean;
};

/** The signed-in person, as the headers' menu shows them. */
export type SignedInUser = {
    name: string;
    email: string;
    /** They may take an admin role, active or not: the menu offers the console. */
    adminConsole: boolean;
};

/** One link in the admin nav, with an optional count beside it. */
export type AdminNavItem = {
    title: string;
    href: string;
    count?: number | string;
};

/** A titled group of admin nav links (Directory, Apps, Access, …). */
export type AdminNavGroup = {
    title: string;
    items: AdminNavItem[];
};

/** An owner activated from the shell, shown to every admin until it ends. */
export type BreakGlass = {
    name: string;
    activeUntil: string;
};

/** The "Pretend to be in" picker's places, with KEYRING_LOCATOR=demo. */
export type DemoLocation = {
    current: string;
    places: Record<string, { city: string; country: string }>;
};

/** The session, as GET /api/session answers it. */
export type Session = {
    user: (SignedInUser & { emailVerified: boolean }) | null;
    /** The tenant's name, APP_NAME. */
    name: string;
    /** Laravel's clock, which the test clock moves. */
    now: string;
    status: string | null;
    statusMessage: string | null;
    replaceRecoveryCodes: boolean;
    demoLocation: DemoLocation | null;
    /** Whether the demo accounts exist here: APP_ENV local, testing or e2e (DatabaseSeeder::ENVIRONMENTS). */
    demo: boolean;
};

/** Who may make an account: anyone, this browser's invitation, or anyone at these domains. */
export type Registration = {
    open: boolean;
    invited: boolean;
    domains: string[];
};

/** The login page: Keyring's props, and the authorize request's hint and app. */
export type LoginPage = LoginProps & {
    /** The login_hint of the authorize request this sign in is for, or ''. */
    email: string;
    /** The app of the authorize request this sign in is for, if any. */
    app: string | null;
    registration: Registration;
};

/** The challenge and confirm pages: Keyring's props, and the app they're for. */
export type ChallengePage = ChallengeProps & {
    app: string | null;
    /** On the confirm page, "console" when it's the admin console asking again. */
    for?: 'console' | null;
};

export type RegisterPage = { registration: Registration };

/** Keyring's message for whatever sent the visitor here, already translated. */
export type StatusPage = { status: string | null };

export type ResetPasswordPage = { token: string; email: string };

/** The pages emailed links open post to `url`, a path without the link's secret. */
export type EmailVerificationPage = {
    email: string;
    url: string;
    expires: string;
    signature: string;
};

export type EmailChangePage = {
    action: 'confirm' | 'revert';
    url: string;
    token: string;
};

export type DeviceReportPage = {
    device: string;
    url: string;
    expires: string;
    signature: string;
};

/** The start page: the seeded accounts, only where they exist (DatabaseSeeder::ENVIRONMENTS). */
export type WelcomePage = {
    demoAccounts?: {
        password: string;
        totpSecret: string;
        recoveryCode: string;
        /** The secret as a QR code: an SVG the server made from it. */
        totpQr: string;
    };
};

/** One of Keyring's "was this you?" alerts, which a sign in brings once. */
export type SignInAlert = {
    type: string;
    factor: string | null;
    at: string;
    ip: string | null;
};

/**
 * Your apps: this session as Keyring counts it, Lanyard's launcher (the
 * apps this account may open, each linking to the app's own sign in, and
 * those it may ask to use, with its latest request's state), the apps it
 * signed in to, and which of the demo's settings are on.
 */
export type DashboardPage = {
    session: {
        /** Null for a session Keyring didn't sign in itself. */
        signedInAt: string | null;
        /** The factors it proved, first to last, by key. */
        factors: string[];
        assurance: Assurance;
        /** They reach more than assurance: the level they reached has lapsed with time. */
        lapsed: boolean;
    };
    yourApps: {
        open: { clientId: string; name: string; url: string }[];
        requestable: {
            clientId: string;
            name: string;
            requestState: 'pending' | 'approved' | 'denied' | null;
        }[];
    };
    connectedApps: {
        clientId: string;
        name: string;
        firstSignedInAt: string;
        lastSignedInAt: string;
    }[];
    /** Null outside the demo's environments (DatabaseSeeder::ENVIRONMENTS). */
    demoSettings: {
        /** Which locator KEYRING_LOCATOR picked, if any. */
        locator: 'demo' | 'cloudflare' | 'other' | null;
        /** Have I Been Pwned at sign in: only with BREACHED_PASSWORD_CHECK=true. */
        breachCheck: { signIns: boolean };
        /** The /emails previews, which only exist while running locally. */
        emailPreviews: boolean;
    } | null;
};

/**
 * Lanyard's your agents: the apps this account allowed to act for it, and
 * those holding a live token for one of its apps (an AI agent, say).
 */
export type Agent = {
    clientId: string;
    name: string;
    /** For an agent known by its metadata document: the host of its URL. */
    host: string | null;
    /** The apps it may use for this account, by name. */
    apps: string[];
    /** What it may do, as the consent page words it. */
    scopes: string[];
    consentedAt: string | null;
    lastUsedAt: string | null;
};

export type AgentsPage = { agents: Agent[] };

export type ProfilePage = {
    mustVerifyEmail: boolean;
    pendingEmail: {
        email: string;
        confirmed: boolean;
        needsCurrentConfirmation: boolean;
        expiresAt: string;
    } | null;
    /** The person's keys that can sign an email change in this session, by factor. */
    emailChangeKeys: string[];
};

/**
 * A sign-in method as Keyring's factors present it (name, hint, when it was
 * added and last used), plus whether it's the one asked for first.
 */
export type AuthenticatorRow = Authenticator & {
    id: string;
    isDefault: boolean;
};

/** A browser that has signed in to the account. */
export type DeviceRow = {
    id: string;
    name: string | null;
    description: string;
    ip: string | null;
    /** Empty until the app has a locator (KEYRING_LOCATOR). */
    location: Place;
    lastActiveAt: string | null;
    trusted: boolean;
    current: boolean;
    sessions: number;
};

/** One entry of Keyring's security log, with what the page shows of its meta. */
export type ActivityRow = {
    id: string;
    type: string;
    severity: 'info' | 'notice' | 'warning' | 'critical';
    factor: string | null;
    meta: {
        factors?: string[];
        name?: string;
        count?: number;
        remaining?: number;
        reason?: string;
        reasons?: string[];
        resource?: string;
    };
    /** The device the entry names, or the browser it came from. */
    device: string | null;
    ip: string | null;
    at: string;
};

/**
 * Settings → Security. While the password has to change, Keyring won't
 * list or end devices and sessions, so neither comes.
 */
export type SecurityPage = {
    authenticators: AuthenticatorRow[];
    enrollable: string[];
    devices?: DeviceRow[];
    sessions?: KeyringSession[];
    activity: ActivityRow[];
    assurance: Assurance;
    /** A passkey, security key or authenticator app. Emailed codes aren't one. */
    hasSecondFactor: boolean;
    /**
     * Whether they need one: everyone does (`required`), or where the
     * server makes it optional whoever may take an admin role (`admin`).
     * Anyone else is `offered` one until they skip it, and then goes
     * without (`skipped`).
     */
    secondFactor: 'required' | 'admin' | 'offered' | 'skipped';
    /** Held by Keyring::requirePasswordChange() until the password changes. */
    mustChangePassword: boolean;
};

/** The kinds of Lanyard's pages the app shows at /interaction/{kind}. */
export type InteractionKind = 'consent' | 'no-access' | 'logout' | 'error';

/** An app as Lanyard's pages name it: the host of its metadata document when that is its ID. */
export type InteractionClient = { name: string; host: string | null };

/** What each of Lanyard's pages shows, with the status Lanyard's own page would have answered. */
type Interaction<K extends InteractionKind, P> = P & {
    kind: K;
    status: number;
};

export type ConsentInteraction = Interaction<
    'consent',
    {
        client: InteractionClient;
        /** The app whose resource the client asks to use for the person, if any. */
        app: InteractionClient | null;
        redirectHost: string;
        /** The client sends the code to this device, so it can't be checked. */
        loopback: boolean;
        scopes: { name: string; description: string; remembered: boolean }[];
        /** A first-party app on this device: one click, no list. */
        continue: boolean;
    }
>;

export type NoAccessInteraction = Interaction<
    'no-access',
    { client: InteractionClient; pending: boolean; requestable: boolean }
>;

export type LogoutInteraction = Interaction<
    'logout',
    { client: InteractionClient | null }
>;

export type ErrorInteraction = Interaction<'error', { reason: string }>;

/** The admin console's frame: GET /api/admin/context. */
export type AdminContext = {
    adminNav: AdminNavGroup[];
    adminRoles: AdminRoleTag[];
    breakGlass: BreakGlass[];
};

/** /admin, Overview: the frame's roles, with whether a grant is the role itself. */
export type OverviewPage = {
    /** A grant is the role itself (lanyard.admin.standing_roles), with nothing to take. */
    standing: boolean;
};

/** One of the roles someone may take, on the activation page: its ID and its whole name besides. */
export type ActivationRole = AdminRoleTag & {
    id: number;
    /** The role with what it's narrowed to: "Access admin for Staff". */
    label: string;
};

/** /admin/activate: the roles someone may take, and for how long, in minutes. */
export type ActivationPage = {
    roles: ActivationRole[];
    durations: number[];
    /** The duration chosen at first. */
    preselected: number;
};

/** One eligibility on Admin roles: whose it is, the role over what, and its end while it's active. */
export type AdminRoleRow = AdminRoleTag & {
    id: number;
    personId: string;
    person: string;
    email: string | null;
    /** Anyone's but the owner's own. */
    canChange: boolean;
};

/** /admin/roles: everyone's admin roles, and the groups and apps a grant may cover. */
export type RolesPage = {
    roles: AdminRoleRow[];
    groups: { name: string; displayName: string }[];
    apps: { id: string; name: string }[];
    /** A grant is the role itself (lanyard.admin.standing_roles), with nothing to take. */
    standing: boolean;
};

/** One app in the console's lists. */
export type ConsoleApp = {
    id: string;
    name: string;
    /** Its redirect URI's host, or "agent · host" for one known by its metadata document. */
    host: string | null;
    kind: string;
    retired: boolean;
    retiredAt: string | null;
    minimumLevel: string;
    /** Above the weakest level: an "on" tag. */
    minimumRaised: boolean;
    access: string;
    /** How it hears that someone signed out; null once retired. */
    signals: string | null;
    lastSignInAt: string | null;
};

/** The apps list, and Agents (`agents`): only the apps known by their metadata document, with nothing else. */
export type AppsPage = {
    agents: boolean;
    apps: ConsoleApp[];
    kind?: string | null;
    counts?: Record<string, number>;
    waiting?: { name: string; app: string; at: string | null }[];
    signingKey?: { kid: string; rotatedAt: string | null } | null;
    canAddApp?: boolean;
};

/** One app, with what its tabs show. */
export type AppDetail = ConsoleApp & {
    confidential: boolean;
    metadataDocument: boolean;
    redirectUris: string[];
    postLogoutRedirectUris: string[];
    backchannelLogoutUri: string | null;
    scopes: string[];
    claims: { claim: string; path: string }[];
    /** Shared with the other apps of one product; null: a sector of its own. */
    sector: string | null;
    /** Its own minimum level; null: none of its own. */
    minAcr: string | null;
    initiateLoginUri: string | null;
    refreshTokens: boolean;
    firstParty: boolean;
    everyone: boolean;
    requestable: boolean;
    previousSecretUntil: string | null;
};

export type AppTab = 'overview' | 'access' | 'sign-in' | 'signals' | 'activity';

/** An app's page in the console. */
export type AppPage = {
    tab: AppTab;
    app: AppDetail;
    levels: string[];
    who: {
        groups: { id: number; name: string; until: string | null }[];
        people: {
            id: string;
            name: string;
            until: string | null;
            /** Never one's own access, and only an owner an admin's. */
            canRemove: boolean;
        }[];
    };
    /** The groups the admin may give access to; none unless they may. */
    groups: { id: number; displayName: string }[];
    waiting: number;
    stream: {
        status: string;
        delivery: 'Push' | 'Poll';
        endpointUrl: string | null;
        events: string[];
    } | null;
    deliveries: { at: string; delivered: boolean }[];
    activity: { at: string; action: string; actor: string | null }[];
    can: {
        changeSettings: boolean;
        manageAccess: boolean;
        makeFirstParty: boolean;
        rotateSecret: boolean;
        retire: boolean;
    };
    /** An access admin over the app, or over everything: starts a review of its people. */
    canReview?: boolean;
};

/**
 * An app's secret, as the answer that made it holds it: the only time it's
 * shown. `created`: the app was just registered, rather than given a new
 * secret; `previousSecretUntil`: until when the one it replaces works.
 */
export type ShownSecret = {
    id: string;
    app: { id: string; name: string };
    secret: string;
    created: boolean;
    previousSecretUntil: string | null;
};

export type SigningKeyState = 'current' | 'next' | 'retired';

/** The console's signing keys: the current one first, then the next, then the retired ones, newest first. */
export type KeysPage = {
    keys: { kid: string; state: SigningKeyState; retiredAt: string | null }[];
    /** An owner: rotating and revoking. */
    canManage: boolean;
};

export type RequestState = 'waiting' | 'approved' | 'declined' | 'ended';

/** An access request's card in the console. */
export type RequestCard = {
    id: number;
    appId: string;
    app: string;
    person: string;
    email: string | null;
    /** The groups they're in now, by name. */
    groups: string[];
    reason: string | null;
    at: string | null;
    /** The level a sign-in there is held to by the provider and the app. */
    level: string;
    /** Their kinds of sign-in method beside a password, while it waits. */
    factors: string[];
    decidedBy: string | null;
    decidedAt: string | null;
    /** The end an approval gave the access; null: none. */
    until: string | null;
    canDecide: boolean;
};

/** A person's own access to an app, or their membership of a group, that ends in the next 30 days. */
export type EndingAccess = {
    personId: string;
    person: string;
    email: string | null;
    /** The app, or the apps the group gives; null: none yet. */
    app: string | null;
    appId: string | null;
    /** Set for a membership: the group that gives the access. */
    group: string | null;
    groupId: number | null;
    givenBy: string | null;
    why: string | null;
    until: string;
    canExtend: boolean;
};

/** The console's access requests, a chip's worth, and the access ending soon. */
export type RequestsPage = {
    state: RequestState;
    counts: Record<RequestState, number>;
    requests: RequestCard[];
    ending: EndingAccess[];
};

export type ActivityKind =
    | 'all'
    | 'sign-ins'
    | 'access'
    | 'logout'
    | 'signals'
    | 'agents';

/** A row of the audit log, as one line. */
export type AuditLine = {
    id: number;
    at: string;
    /** The chip it's under, or what it's about ("app", "admin"). */
    key: string;
    /** What happened, to whom, where, and who did it. */
    text: string;
    /** A sign-in, delivery, signal, consent or approval: the only green. */
    wentWell: boolean;
};

/** How an app's stream of signals is going. */
export type StreamStatus = {
    app: string;
    status: 'enabled' | 'paused' | 'disabled';
    deliveredAt: string | null;
    queued: number;
    failed: number;
    /** The first queued signal's last answer, once it was tried. */
    lastAnswer: number | null;
    triedAt: string | null;
    nextTryAt: string | null;
};

/** A sender signals are taken from. */
export type SignalSender = {
    issuer: string;
    /** The app a sender is bound to; null for a security vendor. */
    app: string | null;
    events: string[];
    receivedAt: string | null;
};

/** The console's activity: a page of the audit log and the signal panels beside it. */
export type ActivityPage = {
    kind: ActivityKind;
    lines: AuditLine[];
    /** Where the next, older page starts; null on the last. */
    before: number | null;
    sent: StreamStatus[];
    received: SignalSender[];
    canExport: boolean;
    /** For the export, a plain form post; an owner's only. */
    csrfToken: string | null;
};

/** The console's people: the first 100 by name, or those a search finds. */
export type PeoplePage = {
    search: string;
    people: {
        id: string;
        name: string;
        email: string;
        groups: string[];
        /** Their sign-in methods beside a password and recovery codes. */
        factors: string[];
    }[];
    /** More people than the list shows. */
    more: boolean;
    canInvite: boolean;
};

/**
 * An invitation link, as the answer that made it holds it: the only time
 * it's shown. `days`: how long it works.
 */
export type Invitation = { email: string; link: string; days: number };

/** Until when something lasts; null: no end. */
type Lasting = { until: string | null };

/** One person in the console. */
export type PersonPage = {
    person: {
        id: string;
        name: string;
        email: string;
        verified: boolean;
        joinedAt: string | null;
        /** When they were offboarded; they can't sign in while it's set. */
        disabledAt: string | null;
    };
    groups: ({ name: string } & Lasting)[];
    /** The apps they're assigned to themselves, not through a group. */
    assignments: ({ app: string; appId: string } & Lasting)[];
    /** The apps they've signed in to. */
    grants: {
        app: string;
        appId: string;
        firstSignedInAt: string;
        lastSignedInAt: string;
    }[];
    sessions: KeyringSession[];
    factors: {
        factor: string;
        name: string | null;
        createdAt: string | null;
        lastUsedAt: string | null;
    }[];
    log: ActivityRow[];
    /** Their failures in a row at each sign-in method, the latest first. */
    failures: {
        factor: string;
        inARow: number;
        lastAt: string | null;
        /** Refused until it's unlocked, at the cap. */
        refused: boolean;
    }[];
    /** Never one's own, and only an owner an admin's. */
    canEndSessions: boolean;
    /** An access admin over everything, or an owner; never one's own, and only an owner an admin's. */
    canUnlock: boolean;
    /** Offboarding, and letting them sign in again: an access admin over everything, or an owner. */
    canOffboard: boolean;
    /** Resetting their sign-in methods: an access admin over everything, or an owner; never one's own, and only an owner an admin's. The server always sends it. */
    canResetFactors?: boolean;
};

/** The console's groups, by display name. */
export type GroupsPage = {
    groups: {
        id: number;
        /** What the groups claim sends; it never changes. */
        name: string;
        displayName: string;
        members: number;
        /** The apps it's assigned to. */
        apps: string[];
        /** Its own minimum level; null: none of its own. */
        minAcr: string | null;
    }[];
    canManage: boolean;
};

export type ConsoleGroup = {
    id: number;
    /** What the groups claim sends; it never changes. */
    name: string;
    displayName: string;
    /** Its own minimum level; null: none of its own. */
    minAcr: string | null;
};

export type GroupMember = {
    id: string;
    name: string;
    email: string | null;
    /** Never one's own membership, and only an owner an admin's. */
    canRemove: boolean;
} & Lasting;

/** One group in the console. */
export type GroupPage = {
    group: ConsoleGroup;
    members: GroupMember[];
    apps: ({ app: string; appId: string } & Lasting)[];
    canManage: boolean;
    canManageMembers: boolean;
    /** An access admin over the group, or over every group. */
    canChangeMinimum: boolean;
    /** The levels the provider declares, weakest first. */
    levels: string[];
    /** An access admin over the group, or over everything: starts a review of its members. */
    canReview?: boolean;
};

/** A one-off access review of a group's members or an app's people. */
export type ConsoleReview = {
    id: number;
    kind: 'group' | 'app';
    /** The group's ID, or the app's. */
    scopeId: number | string;
    name: string;
    startedAt: string;
    startedBy: string | null;
    deadline: string;
    /** Past its deadline: the unanswered are kept. */
    ended: boolean;
};

/** Every review, newest first. */
export type ReviewsPage = {
    reviews: (ConsoleReview & { people: number; waiting: number })[];
};

export type ReviewItem = {
    id: number;
    personId: string;
    person: string;
    email: string | null;
    /** Their latest sign in when the review started, and where; null: never. */
    lastSignInAt: string | null;
    lastSignInApp: string | null;
    /** Keep with nobody and no time: unanswered by the deadline. */
    decision: 'keep' | 'remove' | null;
    decidedBy: string | null;
    decidedAt: string | null;
    /** Never one's own access, and only an owner an admin's. */
    canDecide: boolean;
};

/** One review; an app's lists the groups it's assigned to, each with its newest review. */
export type ReviewPage = {
    review: ConsoleReview;
    items: ReviewItem[];
    groups: { id: number; name: string; reviewId: number | null }[];
    canStart: boolean;
};

export type LockedOutPerson = {
    id: string;
    name: string;
    email: string;
    locks: {
        factor: string;
        /** Refused from every browser, not only those they haven't signed in from. */
        everywhere: boolean;
        since: string | null;
    }[];
    canUnlock: boolean;
};

/** Who is refused a way of signing in for too many failures in a row. */
export type LockoutsPage = { people: LockedOutPerson[] };

/** The least level people sign in at: the provider's, each app's and each group's. */
export type MinimumLevelsPage = {
    /** The environment sets it; null: none, the weakest level declared. */
    provider: { acr: string | null; variable: string };
    apps: { id: string; name: string; minAcr: string | null }[];
    groups: { id: number; displayName: string; minAcr: string | null }[];
};

/** A tab of the Reports page, by its query value. */
export type ReportTab = 'mfa' | 'inactive' | 'apps';

/** How many who can sign in have a second factor or a passkey, and how many have each kind. */
export type MfaReport = {
    people: number;
    withSecondFactor: number;
    kinds: { factor: string; people: number }[];
};

export type InactiveAccount = {
    id: string;
    name: string;
    email: string;
    joinedAt: string | null;
    /** Null: never seen. */
    lastSeenAt: string | null;
};

/** How many who can sign in were seen in the last `days`, and those who weren't. */
export type InactiveReport = {
    days: number;
    people: number;
    active: number;
    /** Never seen first, then whoever has gone unseen longest; at most 100. */
    accounts: InactiveAccount[];
    /** How many days Keyring's security log keeps a sign in. */
    logDays: number;
};

export type AppUsageRow = {
    id: string;
    name: string;
    retired: boolean;
    /** Who signed in to it with an ID token, also those who may no longer use it. */
    people: number;
    /** Those whose latest sign in there was in the last `days`. */
    active: number;
    firstSignInAt: string | null;
    lastSignInAt: string | null;
};

export type AppUsageReport = { days: number; apps: AppUsageRow[] };

/** The Reports page: the open tab's report, the others null. */
export type ReportsPage = {
    tab: ReportTab;
    mfa: MfaReport | null;
    inactive: InactiveReport | null;
    apps: AppUsageReport | null;
};
