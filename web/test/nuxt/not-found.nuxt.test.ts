import { mountSuspended } from '@nuxt/test-utils/runtime';
import { expect, test } from 'vitest';
import { NuxtPage } from '#components';

test('a path no page claims shows the not-found page, with a way to the start', async () => {
    const page = await mountSuspended(NuxtPage, { route: '/no/such/page' });

    expect(page.get('h1').text()).toBe('Page not found');
    expect(page.get('a').attributes('href')).toBe('/');
});
