import type { ChallengeProps, LoginProps } from '@entity/keyring/vue-headless';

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
