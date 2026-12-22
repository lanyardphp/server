<script setup lang="ts">
/**
 * A native <select>, styled like UInput: Nuxt UI's USelect is a combobox
 * the specs' selectOption() can't drive. Attributes such as id, name and
 * aria-invalid go on the select.
 */
const { autofocus = false } = defineProps<{ autofocus?: boolean }>();

const value = defineModel<string>({ default: '' });
const select = useTemplateRef<HTMLSelectElement>('select');

// As CodeInput's: a dialog moves focus to its close button unless focus is
// already inside.
onMounted(() => {
    if (autofocus) {
        select.value?.focus();
    }
});
</script>

<template>
    <select
        ref="select"
        v-model="value"
        class="h-9 rounded-md border border-field-line bg-paper px-3 text-base text-ink md:text-sm aria-invalid:border-ink aria-invalid:shadow-[0_0_0_1px_var(--color-ink)]"
    >
        <slot />
    </select>
</template>
