<script setup lang="ts">
/** A checkbox with its label and a hint below it, sent as "1" when ticked. */
const { name, label } = defineProps<{ name: string; label: string }>();

const checked = defineModel<boolean>({ default: false });
</script>

<template>
    <div class="flex items-start gap-3">
        <UCheckbox
            :id="name"
            v-model="checked"
            :name="name"
            value="1"
            class="mt-0.5"
            :aria-describedby="`${name}-hint`"
        />
        <div class="grid gap-1.5">
            <label
                :for="name"
                class="text-[13px] leading-none font-medium text-ink/80 select-none"
            >
                {{ label }}
            </label>
            <p :id="`${name}-hint`" class="text-[13px] text-muted-ink">
                <slot />
            </p>
        </div>
    </div>
</template>
