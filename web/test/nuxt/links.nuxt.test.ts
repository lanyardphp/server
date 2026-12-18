import { expect, test } from 'vitest';
import { h } from 'vue';
import { LinkChip, LinkChips, LinkTab, LinkTabs } from '#components';
import { mountInApp } from './in-app';

test('chips and tabs say with aria-current which one is open, whatever the route', async () => {
    const page = await mountInApp(() => [
        h(LinkChips, { 'aria-label': 'Filter apps' }, () => [
            h(LinkChip, { to: '/', current: false, count: 2 }, () => 'All'),
            h(
                LinkChip,
                { to: '/?filter=confidential', current: true, count: 1 },
                () => 'Confidential',
            ),
        ]),
        h(LinkTabs, { 'aria-label': 'Payroll' }, () => [
            h(LinkTab, { to: '/', current: true }, () => 'Overview'),
            h(
                LinkTab,
                { to: '/?tab=settings', current: false },
                () => 'Settings',
            ),
        ]),
    ]);

    const current = page
        .findAll('a')
        .map((link) => [
            link.attributes('href'),
            link.attributes('aria-current') ?? null,
        ]);

    expect(current).toEqual([
        ['/', null],
        ['/?filter=confidential', 'page'],
        ['/', 'page'],
        ['/?tab=settings', null],
    ]);
    expect(
        page.findAll('nav').map((nav) => nav.attributes('aria-label')),
    ).toEqual(['Filter apps', 'Payroll']);

    page.unmount();
});
