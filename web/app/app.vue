<template>
    <UApp :toaster="{ position: 'bottom-right', progress: false }">
        <NuxtPage />
        <!--
            An open dialog marks the rest of the page aria-hidden, sparing
            live regions and their ancestors. With this one in it, the app's
            root is spared and only what it held then is hidden, so the
            toaster's announcer, which renders into the root when a toast
            comes, is heard for a toast the dialog raises.
        -->
        <div aria-live="polite" />
    </UApp>
</template>
