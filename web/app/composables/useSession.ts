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
 * A session that has just ended answers once with one of Keyring's
 * statuses (a 401 `signed-out`): asked again it's a guest's, keeping
 * Keyring's message to say why, for whichever page shows statuses next.
 * Any other failure (a 5xx, say) is no status, and is asked again once
 * too; failing again, the session is a guest's with no name, so no page
 * takes the failure for someone signed in.
 */
async function askForSession(): Promise<Session> {
    const answer = await request<Session>('GET', '/api/session');

    if (answer.ok) {
        return answer.data;
    }

    const again = await request<Session>('GET', '/api/session');
    const ended = typeof answer.data.status === 'string';

    return {
        ...(again.ok ? again.data : guestWithoutName()),
        status: ended ? answer.data.status : null,
        statusMessage: ended ? answer.message : null,
    };
}

function guestWithoutName(): Session {
    return {
        user: null,
        name: '',
        now: new Date().toISOString(),
        status: null,
        statusMessage: null,
        replaceRecoveryCodes: false,
        demoLocation: null,
        demo: false,
    };
}
