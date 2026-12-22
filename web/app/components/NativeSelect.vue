<script setup lang="ts">
/**
 * A native <select>, styled like UInput: Nuxt UI's USelect is a combobox
 * the specs' selectOption() can't drive. Attributes such as id, name and
 * aria-invalid go on the select.
 */
const value = defineModel<string>({ default: '' });
</script>

<template>
    <select
        v-model="value"
        class="h-9 rounded-md border border-field-line bg-paper px-3 text-base text-ink md:text-sm aria-invalid:border-ink aria-invalid:shadow-[0_0_0_1px_var(--color-ink)]"
    >
        <slot />
    </select>
</template>
