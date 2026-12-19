import type { AdminRoleTag } from '@/types';

/** A time as the console says when something ends: "11:15", in the viewer's time zone. */
export function until(at: string): string {
    return new Date(at).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
    });
}

/** "Owner", or "Access admin for Staff" for a role narrowed to one group or app. */
export function roleName(role: AdminRoleTag): string {
    return role.scope === null ? role.role : `${role.role} for ${role.scope}`;
}
