<script setup lang="ts">
/**
 * A numeric one-time code, drawn as one box per digit in two groups with a
 * dash between them (123–456, 1234–5678).
 *
 * Under the boxes is one ordinary input, so a label's `for` names it, the
 * browser can autofill it (autocomplete="one-time-code") and forms and
 * tests fill it like any other field. Typing moves along by itself,
 * backspace steps back, and whatever arrives (typed, pasted or autofilled,
 * "123 456" or "123-456") is cut down to its digits. Other attributes
 * (aria-describedby) go to the input.
 */
defineOptions({ inheritAttrs: false });

const {
    id,
    length,
    invalid = false,
    autofocus = false,
    disabled = false,
} = defineProps<{
    id: string;
    length: number;
    invalid?: boolean;
    autofocus?: boolean;
    disabled?: boolean;
}>();

const code = defineModel<string>({ default: '' });
const focused = ref(false);
const input = useTemplateRef<HTMLInputElement>('input');

// Not the autofocus attribute: a browser honours that once a page, and a
// dialog moves focus to its close button unless focus is already inside.
onMounted(() => {
    if (autofocus) {
        input.value?.focus();
    }
});

const firstGroup = computed(() => Math.ceil(length / 2));
// The box the next digit goes in, or the last one once they're all in.
const current = computed(() => Math.min(code.value.length, length - 1));
const groups = computed(() => [
    Array.from({ length: firstGroup.value }, (_, index) => index),
    Array.from(
        { length: length - firstGroup.value },
        (_, index) => firstGroup.value + index,
    ),
]);

function keepDigits(event: Event) {
    const input = event.target as HTMLInputElement;
    code.value = input.value.replace(/\D/g, '').slice(0, length);
    input.value = code.value;
}

// Digits only ever go on the end, so keep the caret there.
function caretToEnd(event: Event) {
    const input = event.target as HTMLInputElement;
    const end = input.value.length;

    if (input.selectionStart !== end || input.selectionEnd !== end) {
        input.setSelectionRange(end, end);
    }
}
</script>

<template>
    <div class="relative w-full" :class="{ 'opacity-50': disabled }">
        <div
            aria-hidden="true"
            class="flex w-full items-center justify-center gap-2"
        >
            <template v-for="(group, place) in groups" :key="place">
                <span
                    v-if="place === 1"
                    class="h-0.5 w-2.5 shrink-0 rounded-full bg-field-line sm:w-3"
                />
                <div
                    class="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-2"
                    :class="place === 0 ? 'justify-end' : 'justify-start'"
                >
                    <div
                        v-for="index in group"
                        :key="index"
                        data-slot="code-box"
                        :data-active="
                            (focused && index === current) || undefined
                        "
                        class="relative flex aspect-[5/6] max-w-12 min-w-0 flex-1 items-center justify-center rounded-lg border border-field-line bg-paper text-xl font-medium tabular-nums transition-[box-shadow] duration-150 data-active:ring-2 data-active:ring-signal sm:text-2xl"
                        :class="{ 'ring-1 ring-ink': invalid }"
                    >
                        {{ code[index] }}
                        <span
                            v-if="
                                focused &&
                                index === current &&
                                code.length < length
                            "
                            class="pointer-events-none absolute inset-0 flex items-center justify-center"
                        >
                            <span
                                class="h-6 w-0.5 animate-caret-blink rounded-full bg-signal"
                            />
                        </span>
                    </div>
                </div>
            </template>
        </div>

        <!-- Over the boxes, but unseen: its text, caret and selection are
        transparent. 16px keeps iOS from zooming in. The active box shows
        focus, so the input draws no outline of its own; app.css's
        :focus-visible rule is unlayered, so no utility can turn it off. -->
        <input
            v-bind="$attrs"
            :id="id"
            ref="input"
            type="text"
            inputmode="numeric"
            autocomplete="one-time-code"
            autocapitalize="none"
            spellcheck="false"
            required
            :disabled="disabled"
            :aria-invalid="invalid || undefined"
            :value="code"
            class="absolute inset-0 size-full cursor-text bg-transparent text-base text-transparent caret-transparent selection:bg-transparent disabled:cursor-not-allowed"
            style="outline: none"
            @input="keepDigits"
            @select="caretToEnd"
            @focus="focused = true"
            @blur="focused = false"
        />
    </div>
</template>
