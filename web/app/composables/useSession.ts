import type { Session } from '~/types/api';

/**
 * The session as /api/session answers it, asked once per page load: who is
 * signed in, the tenant's name, and the demo's location picker.
 */
export async function useSession(): Promise<Session> {
    const session = useState<Session | null>('session', () => null);

    session.value ??= (await call<Session>('GET', '/api/session')).data;

    return session.value;
}
