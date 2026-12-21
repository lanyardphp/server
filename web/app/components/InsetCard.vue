<!-- A panel: a flat ground-2 card with a line border that holds its title
and actions (InsetCardHeader), with the content on paper set inside it
(InsetCardBody or InsetCardList). -->
<template>
    <section
        class="flex flex-col gap-1 rounded-panel border border-line bg-ground-2 p-1"
    >
        <slot />
    </section>
</template>
