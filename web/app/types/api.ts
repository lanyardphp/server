/** An admin role someone may take: owner, app admin or access admin. */
export type AdminRoleTag = {
    role: string;
    /** The group or app it's narrowed to, or null for everything. */
    scope: string | null;
    activeUntil: string | null;
};
