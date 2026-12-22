<script setup lang="ts">
definePageMeta({ layout: 'person' });
useHead({ title: 'Appearance settings' });

// The person layout's header draws from the session.
await useSession();
// Nothing to show from the server, but the page is for someone signed in
// with a verified address, as its endpoint says.
const { data: allowed, refused: failed } = await usePageData();
</script>

<template>
    <SettingsLayout v-if="allowed">
        <h1 class="sr-only">Appearance settings</h1>

        <InsetCard aria-labelledby="appearance">
            <InsetCardHeader>
                <div>
                    <InsetCardTitle id="appearance">
                        Appearance settings
                    </InsetCardTitle>
                    <InsetCardDescription>
                        Update the appearance settings for your account
                    </InsetCardDescription>
                </div>
            </InsetCardHeader>
            <InsetCardBody class="p-4">
                <ThemeSwitch label="Appearance" />
            </InsetCardBody>
        </InsetCard>
    </SettingsLayout>
    <PageFailed v-else-if="failed" />
</template>
