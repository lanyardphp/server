import type { AdminRoleTag } from '~/types/api';

/** "Owner", or "Access admin for Staff" for a role narrowed to one group or app. */
export function roleName(role: AdminRoleTag): string {
    return role.scope === null ? role.role : `${role.role} for ${role.scope}`;
}
