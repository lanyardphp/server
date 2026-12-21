<script setup lang="ts">
/**
 * A password field with a button that shows or hides what's typed, named
 * for what it does. The button stays out of the Tab order. Attributes go
 * to the input.
 */
defineOptions({ inheritAttrs: false });

const password = defineModel<string>();
const shown = ref(false);
</script>

<template>
    <UInput
        v-model="password"
        v-bind="$attrs"
        :type="shown ? 'text' : 'password'"
        :ui="{ base: 'pe-11', trailing: 'pe-0' }"
    >
        <template #trailing>
            <button
                type="button"
                tabindex="-1"
                :aria-label="shown ? 'Hide password' : 'Show password'"
                class="flex h-full w-11 cursor-pointer items-center justify-center rounded-r-md text-muted-ink hover:text-ink"
                @click="shown = !shown"
            >
                <UIcon
                    :name="shown ? 'i-lucide-eye-off' : 'i-lucide-eye'"
                    class="size-4"
                    aria-hidden="true"
                />
            </button>
        </template>
    </UInput>
</template>
