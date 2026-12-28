import { mountSuspended } from '@nuxt/test-utils/runtime';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { h } from 'vue';
import { NuxtPage } from '#components';
import type { Session } from '~/types/api';
import { mountInApp } from './in-app';

const guest: Session = {
    user: null,
    name: 'Northwind',
    now: '2026-12-22T12:00:00+00:00',
    status: null,
    statusMessage: null,
    replaceRecoveryCodes: false,
    demoLocation: null,
    demo: false,
};

beforeEach(() => {
    useState('session').value = null;
    vi.stubGlobal(
        'fetch',
        vi.fn(
            async () =>
                new Response(JSON.stringify(guest), {
                    status: 200,
                    headers: { 'Content-Type': 'application/json' },
                }),
        ),
    );
});

afterEach(() => {
    vi.unstubAllGlobals();
    document.body.innerHTML = '';
});

test('a path no page claims shows the not-found page, with a way to the start', async () => {
    const page = await mountSuspended(NuxtPage, { route: '/no/such/page' });

    expect(page.get('h1').text()).toBe('Page not found');
    expect(page.get('a').attributes('href')).toBe('/');
});

test('the not-found page stands in the sign-in pages’ layout, under the tenant’s name, with the theme switch', async () => {
    const page = await mountInApp(() => h(NuxtPage), '/no/such/page');

    expect(page.findAll('h1')).toHaveLength(1);
    expect(page.get('header').text()).toContain('Northwind');
    expect(page.find('[role=group][aria-label=Theme]').exists()).toBe(true);
    expect(page.get('footer').text()).toContain('Runs on Lanyard');
    expect(page.get('main a[href="/"]').text()).toBe('Go to the start page');

    page.unmount();
});
