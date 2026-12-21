import { flushPromises } from '@vue/test-utils';
import { afterEach, expect, test, vi } from 'vitest';
import { h, nextTick, ref } from 'vue';
import { CodeInput, CopyButton, PasswordInput, UModal } from '#components';
import { mountInApp } from './in-app';

afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
});

test('the password toggle says what it does and stays out of the Tab order', async () => {
    const page = await mountInApp(() =>
        h(PasswordInput, { id: 'password', autocomplete: 'current-password' }),
    );

    const toggle = page.get('button');

    expect(page.get('input').attributes()).toMatchObject({
        id: 'password',
        type: 'password',
        autocomplete: 'current-password',
    });
    expect(toggle.attributes()).toMatchObject({
        'aria-label': 'Show password',
        tabindex: '-1',
        type: 'button',
    });

    await toggle.trigger('click');

    expect(page.get('input').attributes('type')).toBe('text');
    expect(toggle.attributes('aria-label')).toBe('Hide password');

    page.unmount();
});

test('the code input is one labelled field that keeps only digits, up to its length', async () => {
    const code = ref('');
    const page = await mountInApp(() => [
        h('label', { for: 'code' }, 'Code from your authenticator app'),
        h(CodeInput, {
            id: 'code',
            length: 6,
            invalid: true,
            modelValue: code.value,
            'onUpdate:modelValue': (value: string) => (code.value = value),
        }),
    ]);

    const input = page.get('input');

    expect(page.findAll('input')).toHaveLength(1);
    expect(input.attributes()).toMatchObject({
        id: 'code',
        autocomplete: 'one-time-code',
        inputmode: 'numeric',
        'aria-invalid': 'true',
    });

    await input.setValue('123-456 7');

    expect(code.value).toBe('123456');
    expect(page.get('[aria-hidden="true"]').text().replace(/\s/g, '')).toBe(
        '123456',
    );

    page.unmount();
});

/**
 * The autofocus attribute counts once a page, so a single-page app can't
 * rely on it: switching to another factor puts a new code input in the
 * same page.
 */
test('a code input with autofocus takes focus whenever it appears, not only the first time in a page', async () => {
    const factor = ref('totp');
    const page = await mountInApp(() => [
        h('button', { type: 'button' }, 'Try another way'),
        h(CodeInput, {
            key: factor.value,
            id: 'code',
            length: 6,
            autofocus: true,
        }),
    ]);

    expect(document.activeElement).toBe(page.get('input').element);

    (page.get('button').element as HTMLButtonElement).focus();
    factor.value = 'email';
    await nextTick();

    expect(document.activeElement).toBe(page.get('input').element);

    page.unmount();
});

test('a code input with autofocus in a dialog takes focus, not the dialog’s close button', async () => {
    const page = await mountInApp(() =>
        h(
            UModal,
            { open: true, title: 'Add email codes' },
            {
                body: () =>
                    h(CodeInput, {
                        id: 'enroll-code',
                        length: 6,
                        autofocus: true,
                    }),
            },
        ),
    );
    await flushPromises();

    expect(document.activeElement?.id).toBe('enroll-code');

    page.unmount();
});

test('the copy button says it copied, for a moment, or asks to select when the browser refuses', async () => {
    vi.useFakeTimers();
    const writeText = vi
        .fn()
        .mockResolvedValueOnce(undefined)
        .mockRejectedValueOnce(new Error('denied'));
    vi.spyOn(navigator, 'clipboard', 'get').mockReturnValue({
        writeText,
    } as unknown as Clipboard);

    const page = await mountInApp(() =>
        h(CopyButton, { value: 'client-id', label: 'client ID' }),
    );
    const button = page.get('button');

    expect(button.text()).toBe('Copy client ID');
    expect(button.attributes('aria-live')).toBe('polite');

    await button.trigger('click');
    await flushPromises();

    expect(button.text()).toBe('Copied client ID');
    expect(writeText).toHaveBeenCalledWith('client-id');

    await vi.advanceTimersByTimeAsync(1500);
    expect(button.text()).toBe('Copy client ID');

    await button.trigger('click');
    await flushPromises();

    expect(button.text()).toBe('Select to copy client ID');

    page.unmount();
});
