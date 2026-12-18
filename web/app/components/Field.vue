<script setup lang="ts">
/**
 * Nuxt UI's form field (label, description, the input in its slot) with
 * Lanyard's error. The error slot is passed only while there is an error:
 * given at all, UFormField renders its error wrapper, margin included, and
 * hides any help.
 */
defineOptions({ inheritAttrs: false });

const { error } = defineProps<{ error?: string }>();
</script>

<template>
    <UFormField v-bind="$attrs" :error="error">
        <slot />
        <template v-if="error" #error>
            <InputError :message="error" />
        </template>
    </UFormField>
</template>
