// Nuxt UI's components in Lanyard's shapes. Colours come from the --ui-*
// variables in assets/css/app.css; this file sets sizes, borders and the few
// colours a variant changes. Real 1 px borders replace Nuxt UI's inset rings
// (ring-0 turns a ring off): line on controls and cards, field-line on fields
// and checkboxes. Keyboard focus is app.css's one outline, never a ring.
export default defineAppConfig({
    ui: {
        // Tailwind's own greys for the few neutral-N utilities (the text
        // link's underline); Nuxt UI's neutral variables are Lanyard's.
        colors: { neutral: 'neutral' },
        // So tailwind-merge knows Lanyard's named radii and shadows, and an
        // override like rounded-card replaces a default rounded-lg.
        tv: {
            twMergeConfig: {
                extend: {
                    theme: {
                        radius: ['field', 'card', 'panel'],
                        shadow: ['float', 'lift'],
                    },
                },
            },
        },
        // Quiet, squared buttons: the primary is an ink fill that softens on
        // hover; "outline" is paper inside a line border; "soft" a ground-2
        // fill; "ghost" is bare. An action that can't be undone is an outline
        // button whose confirmation says what happens, never red.
        // 32, 38 and 44 px tall (sm, md, lg), 44 for touch on person-facing
        // pages. Every button squeezes slightly when pressed.
        button: {
            slots: {
                base: 'shrink-0 cursor-pointer justify-center whitespace-nowrap tracking-[-0.01em] select-none transition-[background-color,color,box-shadow,transform] duration-150 ease-out-quint active:scale-[0.97] disabled:pointer-events-none disabled:opacity-55',
            },
            variants: {
                size: {
                    sm: {
                        base: 'h-8 gap-2 px-3 py-0 text-sm has-[>svg]:px-2.5',
                    },
                    md: {
                        base: 'h-9.5 gap-2 px-3.5 py-0 text-[15px] has-[>svg]:px-3',
                        leadingIcon: 'size-4',
                        trailingIcon: 'size-4',
                    },
                    lg: {
                        base: 'h-11 gap-2 px-5 py-0 text-[15px] has-[>svg]:px-4',
                        leadingIcon: 'size-4',
                        trailingIcon: 'size-4',
                    },
                },
            },
            compoundVariants: [
                // An icon alone: a square as tall as the size, no padding.
                {
                    square: true,
                    size: 'sm',
                    class: 'size-8 p-0 has-[>svg]:p-0',
                },
                {
                    square: true,
                    size: 'md',
                    class: 'size-9.5 p-0 has-[>svg]:p-0',
                },
                {
                    square: true,
                    size: 'lg',
                    class: 'size-11 p-0 has-[>svg]:p-0',
                },
                {
                    color: 'primary',
                    variant: 'solid',
                    class: 'hover:bg-soft active:bg-soft',
                },
                {
                    color: 'neutral',
                    variant: 'outline',
                    class: 'border border-line bg-paper text-ink ring-0 hover:bg-ground-2 active:bg-ground-2',
                },
                {
                    color: 'neutral',
                    variant: 'soft',
                    class: 'bg-ground-2 text-ink hover:bg-hairline active:bg-hairline',
                },
                {
                    color: 'neutral',
                    variant: 'ghost',
                    class: 'text-ink hover:bg-ground-2 active:bg-ground-2',
                },
            ],
        },
        // A paper field inside a field-line border at 3:1, 36 px tall (44
        // on person pages, size lg). A refused field gets an ink edge, its
        // second pixel outside the border; UFormField's error ring, drawn
        // inside it, is off.
        input: {
            slots: {
                base: 'min-w-0 border border-field-line bg-paper aria-invalid:border-ink aria-invalid:shadow-[0_0_0_1px_var(--color-ink)]',
            },
            variants: {
                variant: { outline: 'ring-0' },
                size: {
                    md: { base: 'h-9 px-3 py-1 text-base md:text-sm' },
                    lg: { base: 'h-11 px-3 py-1 text-base md:text-sm' },
                },
            },
            compoundVariants: [
                { color: 'error', highlight: true, class: 'ring-0' },
            ],
        },
        // The input's twin for longer text, such as a reason, growing with it.
        textarea: {
            slots: {
                base: 'field-sizing-content min-h-20 min-w-0 border border-field-line bg-paper aria-invalid:border-ink aria-invalid:shadow-[0_0_0_1px_var(--color-ink)]',
            },
            variants: {
                variant: { outline: 'ring-0' },
                size: { md: { base: 'px-3 py-2 text-base md:text-sm' } },
            },
            compoundVariants: [
                { color: 'error', highlight: true, class: 'ring-0' },
            ],
        },
        // A paper box in a field-line border that fills ink when ticked, its
        // label centred beside it.
        checkbox: {
            slots: {
                root: 'items-center',
                base: 'cursor-pointer rounded-[4px] border border-field-line bg-paper ring-0 transition-[background-color,border-color] duration-150 data-[state=checked]:border-ink',
                wrapper: 'ms-2.5',
                label: 'text-[13px] leading-none text-ink/80',
            },
            variants: { size: { md: { container: 'h-4' } } },
        },
        // A label over its field, 6 px apart, and the error 6 px below it. A
        // standing hint (the description) sits 6 px under the label at its
        // size, as a checkbox's does. A link beside the label (the hint, such
        // as "Forgot your password?") takes the page's line height.
        formField: {
            slots: {
                label: 'text-[13px] leading-none text-ink/80',
                description: 'mt-1.5 text-[13px]',
                hint: 'flex leading-normal',
                error: 'mt-1.5',
            },
            variants: {
                orientation: { vertical: { container: 'mt-1.5' } },
            },
        },
        // Tags: small pills that say what they mean in words. A plain tag
        // (neutral outline) has a line border and muted text; an "on" tag
        // (primary soft, the default) the wash and link-blue text.
        badge: {
            slots: {
                base: 'w-fit shrink-0 justify-center overflow-hidden rounded-full border whitespace-nowrap',
            },
            variants: {
                size: {
                    md: { base: 'gap-1 rounded-full px-[9px] py-0.5 text-xs' },
                },
            },
            compoundVariants: [
                {
                    color: 'primary',
                    variant: 'soft',
                    class: 'border-transparent bg-paper bg-[linear-gradient(var(--wash),var(--wash))] text-link',
                },
                {
                    color: 'neutral',
                    variant: 'outline',
                    class: 'border-line bg-transparent text-muted-ink ring-0',
                },
            ],
            defaultVariants: { color: 'primary', variant: 'soft' },
        },
        // One look for every notice: ink words and glyph on paper in a line
        // border, never red or amber.
        alert: {
            slots: {
                root: 'gap-3 rounded-card border border-line bg-paper px-4 py-3 text-sm text-ink',
                title: 'tracking-tight',
                icon: 'size-4 translate-y-0.5',
            },
            compoundVariants: [
                {
                    color: 'neutral',
                    variant: 'outline',
                    class: { root: 'ring-0' },
                },
            ],
            defaultVariants: { color: 'neutral', variant: 'outline' },
        },
        toast: {
            slots: {
                root: 'rounded-card border border-line bg-paper ring-0',
            },
        },
        avatar: {
            slots: {
                root: 'border border-hairline bg-ground-2',
                fallback: 'text-xs font-semibold text-ink',
            },
        },
        dropdownMenu: {
            slots: {
                content: 'rounded-card border border-line bg-paper ring-0',
            },
        },
        // A dialog: paper at the card's radius over a dimmed page, its title,
        // body and actions spaced as one column, the actions stacked full
        // width on a phone and in a row from sm up. The body scrolls, and so
        // clips what it holds: 4 px of padding, taken back by a negative
        // margin, leave room for a field's focus outline.
        modal: {
            slots: {
                overlay: 'bg-ink/30 backdrop-blur-[2px] dark:bg-black/70',
                content: 'gap-4 divide-y-0 bg-paper p-6 text-ink',
                header: 'min-h-0 flex-col items-start gap-1.5 p-0 sm:px-0',
                body: '-m-1 p-1 sm:p-1',
                footer: 'flex-col-reverse items-stretch gap-2 p-0 sm:flex-row sm:items-center sm:justify-end sm:px-0',
                title: 'text-base leading-6 font-medium text-ink',
                description: 'mt-0 text-sm text-muted-ink',
                close: 'absolute top-4 end-4 size-7',
            },
            variants: {
                fullscreen: {
                    false: {
                        content: 'rounded-card border border-line ring-0',
                    },
                },
            },
        },
        // The admin nav on a phone: the ground's colour, 18rem wide.
        slideover: {
            slots: {
                overlay: 'bg-ink/30 backdrop-blur-[2px] dark:bg-black/70',
                content:
                    'divide-y-0 border-r border-hairline bg-ground text-soft shadow-lg ring-0 sm:ring-0',
            },
            compoundVariants: [
                {
                    side: 'left',
                    inset: false,
                    class: { content: 'w-72 max-w-none' },
                },
            ],
        },
    },
});
