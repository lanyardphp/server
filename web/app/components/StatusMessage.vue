<!-- A flashed status ("We've emailed you a link", "Saved"), as an ink note
with a tick, never green. It's announced to screen readers when it appears. -->
<template>
    <div
        role="status"
        class="flex items-start gap-2 rounded-field border border-line bg-paper px-3 py-2 text-sm text-ink"
    >
        <UIcon
            name="i-lucide-circle-check"
            class="mt-0.5 size-4 shrink-0"
            aria-hidden="true"
        />
        <p><slot /></p>
    </div>
</template>
