import { flushPromises } from '@vue/test-utils';
import { expect, test } from 'vitest';
import { h, type VNodeChild } from 'vue';
import {
    AdminLayout,
    AuthLayout,
    PersonLayout,
    SettingsLayout,
    TenantMark,
} from '#components';
import { until } from '~/utils/time';
import { mountInApp } from './in-app';

const user = {
    name: 'Two-Factor User',
    email: '2fa@keyring.test',
    adminConsole: false,
};
const inAnHour = new Date(Date.now() + 3_600_000).toISOString();

const nav = [
    { title: 'Console', items: [{ title: 'Overview', href: '/admin' }] },
    {
        title: 'Apps',
        items: [
            { title: 'Apps', href: '/admin/apps', count: 2 },
            { title: 'Agents', href: '/admin/agents' },
        ],
    },
];

const admin = (page: () => VNodeChild) =>
    h(
        AdminLayout,
        {
            nav,
            roles: [
                {
                    role: 'Owner',
                    scope: null,
                    activeUntil: inAnHour,
                    active: true,
                },
                {
                    role: 'App admin',
                    scope: 'Payroll',
                    activeUntil: null,
                    active: false,
                },
                // Standing (lanyard.admin.standing_roles): active, with no end.
                {
                    role: 'Access admin',
                    scope: 'Staff',
                    activeUntil: null,
                    active: true,
                },
            ],
            breakGlass: [{ name: 'Two-Factor User', activeUntil: inAnHour }],
            user,
        },
        page,
    );

const layouts: [string, () => VNodeChild][] = [
    [
        'auth, titled by the layout',
        () =>
            h(
                AuthLayout,
                {
                    tenant: 'Lanyard',
                    title: 'Forgot password',
                    description: 'Enter your email to receive a reset link',
                },
                () => h('form'),
            ),
    ],
    [
        'auth with the ridge, titled by the page',
        () =>
            h(AuthLayout, { tenant: 'Lanyard', ridge: true }, () =>
                h('h1', 'Sign in'),
            ),
    ],
    [
        'person',
        () =>
            h(PersonLayout, { tenant: 'Lanyard', user }, () =>
                h('h1', 'Your apps'),
            ),
    ],
    [
        'settings',
        () =>
            h(PersonLayout, { tenant: 'Lanyard', user }, () =>
                h(SettingsLayout, null, () =>
                    h('h1', { class: 'sr-only' }, 'Profile settings'),
                ),
            ),
    ],
    ['admin', () => admin(() => h('h1', 'Apps'))],
];

test.each(layouts)(
    'the %s layout leaves the page one h1',
    async (_, render) => {
        const page = await mountInApp(render);

        expect(page.findAll('h1')).toHaveLength(1);

        page.unmount();
    },
);

test('only the sign-in page stands on the ridge field', async () => {
    const page = await mountInApp(() => [
        h(AuthLayout, { tenant: 'Lanyard', ridge: true }, () =>
            h('h1', 'Sign in'),
        ),
        h(AuthLayout, { tenant: 'Lanyard', title: 'Forgot password' }),
    ]);

    const ridges = page.findAll('[data-slot="ridge-field"]');

    expect(ridges).toHaveLength(1);
    expect(ridges[0]!.attributes('aria-hidden')).toBe('true');
    expect(ridges[0]!.findAll('path')).toHaveLength(10);
    expect(page.text()).toContain('Runs on Lanyard');

    page.unmount();
});

test('the person header and the settings tabs say which page is open', async () => {
    const page = await mountInApp(
        () =>
            h(PersonLayout, { tenant: 'Lanyard', user }, () =>
                h(SettingsLayout, null, () => h('h1', 'Security settings')),
            ),
        '/settings/security',
    );

    const current = (label: string) =>
        page
            .get(`nav[aria-label="${label}"]`)
            .findAll('a')
            .map((link) => [link.text(), link.attributes('aria-current')]);

    expect(current('Account')).toEqual([
        ['Your apps', undefined],
        ['Security', 'page'],
        ['Agents', undefined],
    ]);
    expect(current('Settings')).toEqual([
        ['Profile', undefined],
        ['Security', 'page'],
        ['Appearance', undefined],
    ]);
    expect(page.get('h2').text()).toBe('Settings');

    page.unmount();
});

test('the person header says nothing is open on a page it doesn’t list', async () => {
    const page = await mountInApp(
        () =>
            h(PersonLayout, { tenant: 'Lanyard', user }, () =>
                h('h1', 'Welcome'),
            ),
        '/dashboard/elsewhere',
    );

    expect(page.findAll('[aria-current]')).toHaveLength(0);

    page.unmount();
});

test('the person header names the menu by the person, not their initials', async () => {
    const page = await mountInApp(() =>
        h(PersonLayout, { tenant: 'Lanyard', user }, () => h('h1', 'Agents')),
    );

    const menu = page.get('header button[aria-haspopup="menu"]');

    expect(menu.text()).toContain('Two-Factor User');
    expect(menu.get('[aria-hidden="true"]').text()).toBe('TU');

    page.unmount();
});

test.each([
    [true, ['Settings', 'Admin console', 'Log out']],
    [false, ['Settings', 'Log out']],
])(
    'the account menu offers the admin console only to someone who may take an admin role (%s)',
    async (adminConsole, items) => {
        const page = await mountInApp(() =>
            h(
                PersonLayout,
                { tenant: 'Lanyard', user: { ...user, adminConsole } },
                () => h('h1', 'Your apps'),
            ),
        );

        await page
            .get('header button[aria-haspopup="menu"]')
            .trigger('keydown', { key: 'Enter' });
        await flushPromises();
        const shown = [
            ...document.querySelectorAll<HTMLElement>('[role="menuitem"]'),
        ];

        expect(shown.map((item) => item.textContent?.trim())).toEqual(items);
        // /admin sends someone with no role active on to activate one.
        expect(
            shown
                .find((item) => item.textContent?.trim() === 'Admin console')
                ?.getAttribute('href'),
        ).toBe(adminConsole ? '/admin' : undefined);

        page.unmount();
    },
);

test('the admin nav marks the deepest link the page is under, once', async () => {
    const page = await mountInApp(
        () => admin(() => h('h1', 'Add app')),
        '/admin/apps/new',
    );

    const current = page
        .get('nav[aria-label="Admin"]')
        .findAll('[aria-current]');

    expect(current.map((link) => link.text())).toEqual(['Apps 2']);
    expect(current[0]!.attributes('aria-current')).toBe('page');

    page.unmount();
});

test('the admin header shows each role active now with its end, a standing one by its name alone, and break-glass above the page', async () => {
    const page = await mountInApp(() => admin(() => h('h1', 'Overview')));

    const header = page.get('header');
    const alert = page.get('main [role="alert"]');

    expect(header.text()).toContain(`Owner · until ${until(inAnHour)}`);
    // Leading nowhere, a standing one tells a screen reader what it is itself.
    expect(header.text()).toContain('Access admin for Staff, your admin role');
    expect(header.text()).not.toContain('Access admin for Staff ·');
    expect(header.text()).not.toContain('App admin');
    expect(alert.text()).toBe(
        `Break-glass owner access for Two-Factor User, until ${until(inAnHour)}`,
    );

    page.unmount();
});

test('each role active in the admin header leads to where it ends, a page the nav leaves unmarked', async () => {
    const page = await mountInApp(
        () => admin(() => h('h1', 'Activate an admin role')),
        '/admin/activate',
    );

    const links = page.get('header').findAll('a[href="/admin/activate"]');

    expect(links.map((link) => link.attributes('aria-label'))).toEqual([
        `Owner · until ${until(inAnHour)}, your admin roles`,
    ]);
    expect(links[0]!.text()).toBe(`Owner · until ${until(inAnHour)}`);
    expect(links[0]!.attributes('aria-current')).toBe('page');
    expect(
        page.get('nav[aria-label="Admin"]').findAll('[aria-current]'),
    ).toHaveLength(0);

    page.unmount();
});

test('the admin nav marks Overview on the console’s first page', async () => {
    const page = await mountInApp(
        () => admin(() => h('h1', 'Overview')),
        '/admin',
    );

    expect(
        page
            .get('nav[aria-label="Admin"]')
            .findAll('[aria-current="page"]')
            .map((link) => link.text()),
    ).toEqual(['Overview']);

    page.unmount();
});

test('below md the admin nav opens as a sheet from “Toggle sidebar”, which a link closes', async () => {
    const page = await mountInApp(
        () => admin(() => h('h1', 'Apps')),
        '/admin/apps',
    );

    const toggle = page.get('button[aria-label="Toggle sidebar"]');

    expect(toggle.attributes('aria-expanded')).toBe('false');

    await toggle.trigger('click');
    await flushPromises();

    const sheet = document.querySelector('[role="dialog"]')!;
    const link = sheet.querySelector<HTMLAnchorElement>(
        'nav[aria-label="Admin"] a[aria-current="page"]',
    )!;

    expect(toggle.attributes('aria-expanded')).toBe('true');
    expect(link.textContent).toContain('Apps');

    link.click();
    await flushPromises();

    expect(toggle.attributes('aria-expanded')).toBe('false');

    page.unmount();
});

test('an admin frame with no nav to show has no sidebar, nor a sheet to open below md', async () => {
    const page = await mountInApp(() =>
        h(AdminLayout, { nav: [], roles: [], breakGlass: [], user }, () =>
            h('h1', 'You can’t open this page'),
        ),
    );

    expect(page.find('button[aria-label="Toggle sidebar"]').exists()).toBe(
        false,
    );
    expect(document.querySelector('nav[aria-label="Admin"]')).toBeNull();
    expect(page.get('main').text()).toBe('You can’t open this page');

    page.unmount();
});

test('the tenant’s initial stays a square tile when a long name has to wrap beside it', async () => {
    const page = await mountInApp(() =>
        h(TenantMark, { name: 'Gemeente Westerkwartier Medewerkersportaal' }),
    );

    const tile = page.get('span[aria-hidden="true"]');

    expect(tile.text()).toBe('G');
    expect(tile.classes()).toEqual(
        expect.arrayContaining(['size-8', 'shrink-0']),
    );

    page.unmount();
});
