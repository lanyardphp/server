<script setup lang="ts">
useHead({ title: 'Appearance settings' });

const session = await useSession();
// Nothing to show from the server, but the page is for someone signed in
// with a verified address, as its endpoint says.
const { data: allowed } = await usePageData();
</script>

<template>
    <PersonLayout
        v-if="allowed && session.user"
        :tenant="session.name"
        :user="session.user"
    >
        <SettingsLayout>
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
    </PersonLayout>
</template>
