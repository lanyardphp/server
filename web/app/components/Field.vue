<script setup lang="ts">
/**
 * Nuxt UI's form field (label, description, the input in its slot) with
 * Lanyard's error. The error slot is passed only while there is an error:
 * given at all, UFormField renders its error wrapper, margin included, and
 * hides any help. A link beside the label goes in the hint slot, which
 * nothing describes the input with.
 */
defineOptions({ inheritAttrs: false });

const { error } = defineProps<{ error?: string }>();
</script>

<template>
    <UFormField v-bind="$attrs" :error="error">
        <slot />
        <template v-if="$slots.hint" #hint>
            <slot name="hint" />
        </template>
        <template v-if="error" #error>
            <InputError :message="error" />
        </template>
    </UFormField>
</template>
