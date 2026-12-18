import { mountSuspended } from '@nuxt/test-utils/runtime';
import { defineComponent, h, type VNodeChild } from 'vue';
import { UApp } from '#components';

/** Mounts what render() draws inside UApp, as app.vue holds every page. */
export function mountInApp(render: () => VNodeChild) {
    return mountSuspended(
        defineComponent({ render: () => h(UApp, null, { default: render }) }),
        { attachTo: document.body },
    );
}
