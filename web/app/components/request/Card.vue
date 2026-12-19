<script setup lang="ts">
import type { RequestCard, RequestState } from '~/types/api';

/**
 * One access request: who asks for which app and why, what the app needs
 * against what they sign in with, and while it waits the decision, or who
 * may make it; once decided, who decided and when.
 */
const { request, state, tag } = defineProps<{
    request: RequestCard;
    state: RequestState;
    tag: string;
}>();
const emit = defineEmits<{ decided: [] }>();

const FACTORS: Record<string, string> = {
    passkey: 'a passkey',
    'security-key': 'a security key',
    totp: 'an authenticator app',
    'email-code': 'an emailed code',
};

const waiting = computed(() => state === 'waiting');
const firstName = computed(() => request.person.split(' ')[0]);

const factors = computed(() =>
    request.factors.length === 0
        ? 'only a password'
        : new Intl.ListFormat('en', { type: 'conjunction' }).format(
              request.factors.map((factor) => FACTORS[factor] ?? factor),
          ),
);

const decision = computed(() => {
    const decided = `${state === 'declined' ? 'Declined' : 'Approved'} by ${request.decidedBy ?? '—'}${request.decidedAt ? `, ${dateTime(request.decidedAt)}` : ''}`;

    if (state === 'ended') {
        return `${decided}; the access it gave has ended`;
    }

    if (state === 'approved') {
        return `${decided}${request.until ? `, until ${dateTime(request.until)}` : ', with no end'}`;
    }

    return decided;
});
</script>

<template>
    <article
        :aria-label="`${request.person} asks for ${request.app}`"
        class="flex flex-col gap-3.5 rounded-card border border-line bg-paper px-5 py-4.5"
    >
        <div class="flex items-start gap-3">
            <span
                aria-hidden="true"
                class="grid size-9 flex-none place-items-center rounded-full border border-hairline bg-ground-2 text-[13px] font-semibold text-ink"
            >
                {{ initials(request.person) }}
            </span>
            <div class="min-w-0 flex-1">
                <h2
                    class="font-sans text-[15px] font-normal tracking-normal text-soft"
                >
                    <b class="font-semibold text-ink">{{ request.person }}</b>
                    asks for
                    <b class="font-semibold text-ink">{{ request.app }}</b>
                </h2>
                <p class="text-[13px] text-muted-ink">
                    {{
                        [request.email, ...request.groups]
                            .filter(Boolean)
                            .join(' · ')
                    }}
                </p>
            </div>
            <UBadge v-if="waiting">{{ tag }}</UBadge>
            <UBadge v-else color="neutral" variant="outline">{{ tag }}</UBadge>
        </div>

        <blockquote
            v-if="request.reason"
            class="rounded-[10px] bg-ground-2 px-3.5 py-2.5 text-sm leading-relaxed text-soft"
        >
            “{{ request.reason }}”
        </blockquote>

        <p class="flex flex-wrap gap-x-4 gap-y-1.5 text-[13px] text-muted-ink">
            <span v-if="request.at" class="font-mono text-xs">
                {{ when(request.at) }}
            </span>
            <span v-if="waiting">
                {{ request.app }} needs
                <UBadge color="neutral" variant="outline">{{
                    request.level
                }}</UBadge
                >, {{ firstName }} has {{ factors }}
            </span>
            <span v-else>{{ decision }}</span>
        </p>

        <template v-if="waiting">
            <RequestDecide
                v-if="request.canDecide"
                :request="request"
                @decided="emit('decided')"
            />
            <p v-else class="text-[13px] text-muted-ink">
                An access admin for {{ request.app }} decides this one.
            </p>
        </template>
    </article>
</template>
