<!-- What a person's page shows in place of the data the server failed to
send it (a 5xx, say), so the page is never left blank under its header. -->
<template>
    <div
        class="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-1 px-4 pt-8 pb-14 sm:px-6"
    >
        <h1 class="text-[30px] leading-[1.1] font-medium">
            Something went wrong
        </h1>
        <p class="max-w-prose text-[15px] text-muted-ink">
            Try again in a moment.
        </p>
    </div>
</template>
