import { request } from '@entity/keyring/vue-headless';
import type { Session } from '~/types/api';

/**
 * The session as /api/session answers it, asked once per page load: who is
 * signed in, the tenant's name, and the demo's location picker.
 */
export async function useSession(): Promise<Session> {
    const session = useState<Session | null>('session', () => null);

    session.value ??= await askForSession();

    return session.value;
}

/**
 * /api/session answers guests too, so it never sends the browser anywhere.
 * A session that has just ended answers once with Keyring's 401
 * `signed-out`: asked again it's a guest's, keeping Keyring's message to
 * say why, for whichever page shows statuses next.
 */
async function askForSession(): Promise<Session> {
    const answer = await request<Session>('GET', '/api/session');

    if (answer.ok) {
        return answer.data;
    }

    const guest = (await request<Session>('GET', '/api/session')).data;

    return {
        ...guest,
        status: answer.data.status ?? null,
        statusMessage: answer.message,
    };
}
