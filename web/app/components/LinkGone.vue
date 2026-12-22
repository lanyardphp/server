<script setup lang="ts">
/**
 * What a page an emailed link opens shows in its place once the link no
 * longer works. Your account loads in full, as leaving such a page does.
 */
const { tenant } = defineProps<{ tenant: string }>();
</script>

<template>
    <AuthLayout :tenant="tenant" title="This link no longer works">
        <p class="text-center text-sm text-muted-ink">
            Start again from
            <TextLink to="/dashboard" external>your account</TextLink>.
        </p>
    </AuthLayout>
</template>
