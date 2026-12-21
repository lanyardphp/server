<script setup lang="ts">
/**
 * The seal at rest, before anyone has signed in: a paper disc in a dashed
 * line ring with the mark in off grey (the Sign-in mockup's 64 px glyph,
 * 40 px small, as on the challenge page).
 */
const { small = false } = defineProps<{ small?: boolean }>();
</script>

<template>
    <svg
        role="img"
        aria-label="No session yet"
        viewBox="-90 -90 180 180"
        :class="small ? 'size-10' : 'size-16'"
    >
        <circle
            r="80"
            stroke-width="3"
            stroke-dasharray="4 6"
            class="fill-paper stroke-line"
        />
        <g
            transform="translate(-51 -53) scale(1.6)"
            fill="none"
            stroke-width="3.5"
            stroke-linecap="round"
            stroke-linejoin="round"
            class="stroke-off"
        >
            <path d="M28 44V31A4 4 0 0 1 36 31V40" />
            <path d="M22 52V31A10 10 0 0 1 42 31V48" />
            <path d="M16 57L16 47.07M16 38.14L16 31A16 16 0 0 1 48 31L48 54" />
            <path
                d="M10 58L10 31A22 22 0 0 1 43.17 12.04M49.52 17.69A22 22 0 0 1 54 31L54 57"
            />
        </g>
    </svg>
</template>
