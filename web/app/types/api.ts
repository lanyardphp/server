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
    activeUntil: string | null;
};

/** The signed-in person, as the headers' menu shows them. */
export type SignedInUser = {
    name: string;
    email: string;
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
    user: { name: string; email: string; emailVerified: boolean } | null;
    /** The tenant's name, APP_NAME. */
    name: string;
    /** Laravel's clock, which the test clock moves. */
    now: string;
    status: string | null;
    statusMessage: string | null;
    replaceRecoveryCodes: boolean;
    demoLocation: DemoLocation | null;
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
export type ChallengePage = ChallengeProps & { app: string | null };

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
    demoSettings: {
        /** Which locator KEYRING_LOCATOR picked, if any. */
        locator: 'demo' | 'cloudflare' | 'other' | null;
        /**
         * Have I Been Pwned: sign ins only with BREACHED_PASSWORD_CHECK=true,
         * new passwords then or, left unset, in production.
         */
        breachCheck: { signIns: boolean; newPasswords: boolean };
        /** The /emails previews, which only exist while running locally. */
        emailPreviews: boolean;
    };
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
