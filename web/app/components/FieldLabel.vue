<!--
    A field's label where Field (UFormField) doesn't hold the field, such as
    a native select or a field in a row of its own, looking as Field's does
    (app.config.ts' formField label, in Nuxt UI's medium weight). Its `for`
    names the field.
-->
<template>
    <label class="text-[13px] leading-none font-medium text-ink/80 select-none">
        <slot />
    </label>
</template>
