import { flushPromises } from '@vue/test-utils';
import { afterEach, expect, test, vi } from 'vitest';
import { defineComponent, h } from 'vue';
import { useToast } from '#imports';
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
