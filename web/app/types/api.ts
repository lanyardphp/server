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
