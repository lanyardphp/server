import { expect, test } from 'vitest';
import { h } from 'vue';
import { Spinner, StatusMessage } from '#components';
import { mountInApp } from './in-app';

test('the spinner and a status message are announced as status', async () => {
    const page = await mountInApp(() => [
        h(Spinner),
        h(StatusMessage, null, () => "We've emailed you a link."),
    ]);

    const [spinner, message] = page.findAll('[role="status"]');

    expect(spinner!.element.tagName.toLowerCase()).toBe('svg');
    expect(spinner!.attributes('aria-label')).toBe('Loading');
    expect(spinner!.attributes('aria-hidden')).toBeUndefined();
    expect(message!.text()).toBe("We've emailed you a link.");
    expect(message!.get('svg').attributes('aria-hidden')).toBe('true');

    page.unmount();
});
