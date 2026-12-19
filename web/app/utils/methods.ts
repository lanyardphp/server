/** A sign-in method as the security page names it, with its icon. */
export type MethodInfo = {
    label: string;
    icon: string;
    /** What it is, where that needs saying. */
    note?: string;
};

const methods: Record<string, MethodInfo> = {
    passkey: { label: 'Passkey', icon: 'i-lucide-fingerprint' },
    'security-key': { label: 'Security key', icon: 'i-lucide-key-round' },
    totp: { label: 'Authenticator app', icon: 'i-lucide-smartphone' },
    // Whoever reads the inbox can reset the password too, so an emailed
    // code is an extra step at sign in and never a second factor.
    'email-code': {
        label: 'Email code',
        icon: 'i-lucide-mail',
        note: 'An extra step, not a second factor',
    },
    recovery: { label: 'Recovery codes', icon: 'i-lucide-life-buoy' },
};

export function factorInfo(factor: string): MethodInfo {
    return methods[factor] ?? { label: factor, icon: 'i-lucide-key-round' };
}
