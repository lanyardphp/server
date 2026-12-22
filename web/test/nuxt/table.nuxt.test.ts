import { expect, test } from 'vitest';
import { h } from 'vue';
import { DataTable } from '#components';
import { mountInApp } from './in-app';

/**
 * Text kept for screen readers (sr-only: "End session<span> on Chrome on
 * macOS</span>") is absolutely positioned, so it is clipped by its nearest
 * positioned ancestor. Unless that is the region, a wide table's end
 * column pushes it past the region's edge and the whole page scrolls
 * sideways on a phone.
 */
test('a table scrolls sideways inside its region, along with the text only screen readers get', async () => {
    const page = await mountInApp(() =>
        h(DataTable, { label: 'Sessions' }, () =>
            h('tr', [
                h('td', [
                    'End session',
                    h('span', { class: 'sr-only' }, ' on Chrome on macOS'),
                ]),
            ]),
        ),
    );

    const region = page.get('[role="region"]');

    expect(region.attributes('aria-label')).toBe('Sessions');
    expect(region.classes()).toEqual(
        expect.arrayContaining(['relative', 'overflow-x-auto']),
    );

    page.unmount();
});
