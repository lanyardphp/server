<script setup lang="ts">
/**
 * A field's error in ink words after a glyph, never red. Field puts it in
 * UFormField's error slot; anywhere else, give it an id and point the field
 * at it with aria-describedby, beside aria-invalid.
 */
const { message } = defineProps<{ message: string }>();
</script>

<template>
    <p class="flex items-start gap-1.5 text-sm text-ink">
        <UIcon
            name="i-lucide-circle-exclamation-point"
            class="mt-0.5 size-4 shrink-0"
            aria-hidden="true"
        />
        {{ message }}
    </p>
</template>
