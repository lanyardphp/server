import {
    errorMessage,
    getCredential,
    isAbort,
    routes,
    supportsWebAuthn,
    useForm,
    type Answer,
    type FreezeProof,
} from '@entity/keyring/vue-headless';

/** What each kind of key that can sign an email change is called on the page. */
const KEY_NAMES: Record<string, string> = {
    passkey: 'passkey',
    'security-key': 'security key',
};

/**
 * Asking Keyring for a new email address. The new address confirms from an
 * emailed link, and the current one has to as well, unless one of the
 * person's established keys signs the change here: so someone who can't
 * open their old mailbox can still change it. `keys` are the factors of
 * the keys that can (the page's `emailChangeKeys`), and `requested` hears
 * Keyring's answer once the change is asked for.
 */
export function useEmailChange(
    keys: () => string[],
    requested: (answer: Answer) => void,
) {
    const form = useForm({ email: '' }, { navigate: go });
    const webauthn = supportsWebAuthn();
    const signers = computed(() =>
        webauthn
            ? keys().map((factor) => ({
                  factor,
                  name: KEY_NAMES[factor] ?? 'key',
              }))
            : [],
    );

    function request(proof?: FreezeProof): Promise<Answer> {
        return form.post('/api/user/email', {
            transform: (fields) =>
                proof === undefined ? fields : { ...fields, proof },
            onSuccess: (answer) => {
                form.reset();
                requested(answer);
            },
        });
    }

    async function requestSignedWith(factor: string): Promise<void> {
        form.clearErrors();
        form.processing = true;
        const proof = await sign(factor).finally(() => {
            form.processing = false;
        });

        if (proof !== null) {
            await request(proof);
        }
    }

    /**
     * Keyring's challenge for this one address, signed by the key. Asking
     * for it is the change's first request, so a step-up's 423 goes to the
     * confirm page before the key is asked. Null when there's nothing to
     * send: Keyring wouldn't ask the key (said on `proof`), or the prompt
     * was closed.
     */
    async function sign(factor: string): Promise<FreezeProof | null> {
        const challenge = await call<{ options: Record<string, any> }>(
            'POST',
            routes.proofOptions(factor),
            { action: 'email', target: form.email },
        );

        if (!challenge.ok) {
            if (challenge.to === null) {
                form.setError(
                    'proof',
                    challenge.message ?? 'Something went wrong.',
                );
            }

            return null;
        }

        try {
            return {
                factor,
                credential: await getCredential(challenge.data.options),
            };
        } catch (error) {
            if (!isAbort(error)) {
                form.setError('proof', errorMessage(error));
            }

            return null;
        }
    }

    return { form, signers, request, requestSignedWith };
}
