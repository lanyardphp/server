<script setup lang="ts">
/**
 * Lanyard's pages the app shows (consent, no access, the logout question,
 * an error): the sign-in pages' layout and theme switch around a card
 * whose parts sit 18 px apart, with an optional mark above the heading and
 * the lead paragraph under it, as Lanyard's own pages had them. With
 * takeFocus, the heading takes focus as it shows, to be read out: the card
 * stands in for one whose pressed button went with it.
 */
const {
    tenant,
    title,
    takeFocus = false,
} = defineProps<{ tenant: string; title: string; takeFocus?: boolean }>();

const heading = useTemplateRef<HTMLHeadingElement>('heading');

onMounted(() => {
    if (takeFocus) {
        heading.value?.focus();
    }
});
</script>

<template>
    <AuthLayout :tenant="tenant">
        <div class="flex flex-col gap-[18px]">
            <slot name="mark" />
            <div
                class="space-y-2 [&>p]:text-[14.5px] [&>p]:leading-[1.55] [&>p]:text-muted-ink"
            >
                <h1
                    ref="heading"
                    :tabindex="takeFocus ? -1 : undefined"
                    class="text-[23px] leading-[1.15] font-medium text-balance"
                >
                    {{ title }}
                </h1>
                <slot name="lead" />
            </div>
            <slot />
        </div>
    </AuthLayout>
</template>
