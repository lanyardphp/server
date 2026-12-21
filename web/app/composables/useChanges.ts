import {
    errorMessage,
    isAbort,
    proveWithKey,
    type Answer,
    type FreezeProof,
    type FrozenChanges,
    type ProvableChange,
} from '@entity/keyring/vue-headless';

type Method = 'POST' | 'PUT' | 'PATCH' | 'DELETE';

/**
 * A change an established key can prove while the account is frozen, the
 * person's factors, and what to do with the answer once it's sent again
 * with the proof.
 */
type Provable = {
    change: ProvableChange;
    factors: string[];
    retried: (answer: Answer) => void;
};

/** The keys that can prove a change while the account is frozen, and their button. */
const KEYS: Record<string, string> = {
    passkey: 'Use your passkey',
    'security-key': 'Use your security key',
};

/**
 * Changes from a person's own pages (Keyring's routes), each through
 * call(), so a step-up's 423 goes to the confirm page and back, and what
 * the answer says as a toast, success or not. A refusal that stays here
 * (`cannot-confirm`, a field's rule, a freeze) shows its own words; a
 * freeze that one of the person's established keys could lift (`skip`)
 * offers to prove the change with it and send it again.
 */
export function useChanges() {
    const toast = useToast();

    function tell(answer: Answer): void {
        if (answer.ok) {
            if (typeof answer.data.message === 'string') {
                toast.add({ title: answer.data.message });
            }

            return;
        }

        // call() has taken the browser where the answer sent it (a 423).
        if (answer.to !== null) {
            return;
        }

        toast.add({
            title:
                Object.values(answer.errors)[0] ??
                answer.message ??
                'Something went wrong.',
            color: 'error',
        });
    }

    /**
     * `quiet` says nothing when it works; `handled` picks out a refusal the
     * caller answers itself (a password to ask for), which says nothing
     * either.
     */
    async function change<T extends Record<string, any>>(
        method: Method,
        url: string,
        body: Record<string, unknown> = {},
        {
            quiet = false,
            handled = () => false,
            provable,
        }: {
            quiet?: boolean;
            handled?: (answer: Answer<T>) => boolean;
            provable?: Provable;
        } = {},
    ): Promise<Answer<T>> {
        const answer = await call<T>(method, url, body);
        const frozen = answer.ok
            ? undefined
            : (answer.data?.frozen as FrozenChanges | undefined);

        if (handled(answer) || (quiet && answer.ok)) {
            return answer;
        }

        if (frozen !== undefined && provable !== undefined) {
            offerProof(answer, frozen, provable, async (proof) =>
                provable.retried(
                    await change(method, url, { ...body, proof }, { quiet }),
                ),
            );
        } else {
            tell(answer);
        }

        return answer;
    }

    function offerProof(
        answer: Answer,
        frozen: FrozenChanges,
        { change: provable, factors }: Omit<Provable, 'retried'>,
        retry: (proof: FreezeProof) => Promise<unknown>,
    ): void {
        const key = frozen.skip.find(
            (factor) => factor in KEYS && factors.includes(factor),
        );

        async function prove(factor: string) {
            try {
                await retry(await proveWithKey(factor, provable));
            } catch (error) {
                if (!isAbort(error)) {
                    toast.add({ title: errorMessage(error), color: 'error' });
                }
            }
        }

        const title = answer.message ?? 'That can’t change just now.';

        if (key === undefined) {
            toast.add({ title, color: 'error', actions: [] });

            return;
        }

        // Its button is the only way to the change, so it waits for the
        // person, however long they take to reach it.
        toast.add({
            title,
            color: 'error',
            duration: 0,
            actions: [{ label: KEYS[key], onClick: () => void prove(key) }],
        });
    }

    return { change, tell };
}
