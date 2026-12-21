<script setup lang="ts">
import type { DemoLocation } from '~/types/api';

/**
 * Only with KEYRING_LOCATOR=demo: pretend this browser is somewhere else,
 * to try the NewCountry and ImpossibleTravel risk signals on localhost.
 * The next sign in is located wherever this says.
 */
const { location } = defineProps<{ location: DemoLocation }>();

const current = ref(location.current);

async function pick(place: string) {
    if ((await call('POST', '/api/demo-location', { place })).ok) {
        current.value = place;
    }
}
</script>

<template>
    <section
        aria-labelledby="demo-location"
        class="mt-6 rounded-lg border border-dashed border-hairline p-4 text-sm"
    >
        <h2 id="demo-location" class="flex items-center gap-2 font-medium">
            <UIcon name="i-lucide-map-pin" class="size-4" aria-hidden="true" />
            Pretend to be in
        </h2>
        <p class="mt-1 text-muted-ink">
            A demo aid for the location risk signals: your next sign in comes
            from here. Paris after London is a new country. Tokyo or New York
            straight after either is impossible travel too, and the sign in is
            refused.
        </p>

        <div
            class="mt-3 grid grid-cols-2 gap-2"
            role="group"
            aria-label="Pretend to be in"
        >
            <button
                v-for="(place, key) in location.places"
                :key="key"
                type="button"
                :aria-pressed="current === key"
                class="rounded-md border border-hairline px-3 py-1.5 text-left transition-colors hover:bg-ground-2"
                :class="{
                    'border-ink bg-ground-2 font-medium': current === key,
                }"
                @click="pick(key)"
            >
                {{ place.city }}
            </button>
        </div>
    </section>
</template>
