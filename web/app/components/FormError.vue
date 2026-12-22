<script setup lang="ts">
/**
 * What refused a form when no field did and nothing sent the browser on
 * (the `error` of Keyring's useForm): a 404 for something gone meanwhile,
 * a 429, a 500, no answer at all. Laravel's abort() answers without words,
 * so those get some.
 */
const { error } = defineProps<{ error: string | null }>();
</script>

<template>
    <InputError
        v-if="error !== null"
        :message="error || 'Something went wrong.'"
        role="alert"
    />
</template>
