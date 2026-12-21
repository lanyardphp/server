<!-- Signing out, from the pages for someone signed in who hasn't verified
their address: a button that reads as a link, as tall as a thumb. -->
<template>
    <button
        type="button"
        class="mx-auto flex min-h-11 items-center text-sm text-ink underline decoration-neutral-300 underline-offset-4 transition-colors duration-300 ease-out hover:decoration-current dark:decoration-neutral-500"
        @click="signOut()"
    >
        <slot />
    </button>
</template>
