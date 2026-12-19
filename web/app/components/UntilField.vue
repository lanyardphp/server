<script setup lang="ts">
/**
 * The optional last day of some access, as a date input named "until"
 * (its v-model, "" for none) that the form sends through endOfDay(); its
 * error, by `${id}-error`, goes where the form shows the others.
 */
const { id, error } = defineProps<{ id: string; error?: string }>();

const date = defineModel<string>({ default: '' });
</script>

<template>
    <div class="grid gap-1.5">
        <label
            :for="id"
            class="text-[13px] leading-none font-medium text-ink/80 select-none"
        >
            Until (optional)
        </label>
        <UInput
            :id="id"
            v-model="date"
            name="until"
            type="date"
            :min="today()"
            class="w-auto"
            :aria-invalid="error ? true : undefined"
            :aria-describedby="error ? `${id}-error` : undefined"
        />
    </div>
</template>
