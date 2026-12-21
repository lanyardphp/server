import { mountSuspended } from '@nuxt/test-utils/runtime';
import { flushPromises } from '@vue/test-utils';
import { afterEach, expect, test, vi } from 'vitest';
import { defineComponent, h } from 'vue';
import { UModal } from '#components';
import { useToast } from '#imports';
import App from '~/app.vue';
import { mountInApp } from './in-app';

afterEach(() => {
    vi.useRealTimers();
});

test('a toast is announced: its announcer is a live region nothing hides', async () => {
    // UApp's toaster loads its toast component when the first toast comes.
    await import('@nuxt/ui/components/Toast.vue');
    vi.useFakeTimers({
        toFake: ['requestAnimationFrame', 'cancelAnimationFrame'],
    });

    const Saves = defineComponent({
        setup() {
            useToast().add({ title: 'Saved.' });

            return () => null;
        },
    });
    const page = await mountInApp(() => h(Saves));

    // Reka writes the announcer's text two frames after the toast opens.
    for (const _ of [1, 2, 3]) {
        await flushPromises();
        vi.advanceTimersToNextFrame();
    }
    await flushPromises();

    const announcer = [...document.body.querySelectorAll('[aria-live]')].find(
        (element) => element.textContent?.includes('Saved.'),
    );

    expect(announcer).toBeDefined();
    expect(announcer!.getAttribute('role')).toBe('alert');
    expect(announcer!.getAttribute('aria-live')).toBe('assertive');
    expect(announcer!.closest('[aria-hidden="true"]')).toBeNull();

    page.unmount();
});

/**
 * An open dialog hides the rest of the app from assistive technology (Reka
 * marks everything outside it aria-hidden), and the toaster's announcer
 * renders in the app, so a toast a dialog raises (its change saved, or
 * refused) would go unheard.
 */
test('a toast raised while a dialog is open is announced, and the page behind it stays hidden', async () => {
    await import('@nuxt/ui/components/Toast.vue');
    const app = await mountSuspended(App, {
        route: '/nowhere',
        attachTo: document.body,
    });
    expect(app.text()).toContain('Page not found');
    vi.useFakeTimers({
        toFake: ['requestAnimationFrame', 'cancelAnimationFrame'],
    });

    let toast!: ReturnType<typeof useToast>;
    const Retire = defineComponent({
        setup() {
            toast = useToast();

            return () =>
                h(
                    UModal,
                    { open: true, title: 'Retire Payroll?' },
                    { body: () => 'It stops signing anyone in.' },
                );
        },
    });
    const dialog = await mountSuspended(Retire, {
        route: '/nowhere',
        attachTo: document.body,
    });

    // Reka hides the page two ticks after the dialog opens.
    for (const _ of [1, 2, 3]) {
        await flushPromises();
        vi.advanceTimersToNextFrame();
    }
    const heading = app.find('h1').element;
    expect(heading.closest('[aria-hidden="true"]')).not.toBeNull();

    toast.add({ title: 'Payroll retired.' });
    for (const _ of [1, 2, 3]) {
        await flushPromises();
        vi.advanceTimersToNextFrame();
    }
    await flushPromises();

    const announcer = [...document.body.querySelectorAll('[aria-live]')].find(
        (element) => element.textContent?.includes('Payroll retired.'),
    );

    expect(announcer).toBeDefined();
    expect(announcer!.getAttribute('role')).toBe('alert');
    expect(announcer!.closest('[aria-hidden="true"]')).toBeNull();

    dialog.unmount();
    app.unmount();
});
