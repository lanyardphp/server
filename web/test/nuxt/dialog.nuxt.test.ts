import { flushPromises } from '@vue/test-utils';
import { expect, test } from 'vitest';
import { h, type Component } from 'vue';
import { UButton, UInput, UModal } from '#components';
import { returnFocusTo } from '~/utils/focus';
import { mountInApp } from './in-app';

// UInput is generic, which h() can't infer.
const Input = UInput as Component;

async function openDialog() {
    const page = await mountInApp(() =>
        h(
            UModal,
            { open: true, title: 'Add an authenticator app' },
            {
                body: () => h(Input, { name: 'password', class: 'w-full' }),
                footer: () => [
                    h(UButton, { label: 'Cancel', variant: 'outline' }),
                    h(UButton, { label: 'Continue' }),
                ],
            },
        ),
    );
    await flushPromises();

    const slot = (name: string) => [
        ...document.body.querySelector(`[data-slot="${name}"]`)!.classList,
    ];

    return { page, slot };
}

/**
 * The body scrolls, so it clips what is drawn outside it, and app.css's
 * focus outline is drawn 4 px (2 px wide, 2 px out) outside a field that
 * fills the body. The body makes room for it and takes it back, at every
 * width, so nothing moves.
 */
test('a dialog’s body leaves room for the focus outline of a field that fills it', async () => {
    const { page, slot } = await openDialog();

    expect(slot('body')).toEqual(
        expect.arrayContaining(['overflow-y-auto', '-m-1', 'p-1', 'sm:p-1']),
    );

    page.unmount();
});

test('a dialog’s actions fill its width, stacked, on a phone and sit in a row at its end from sm up', async () => {
    const { page, slot } = await openDialog();

    expect(slot('footer')).toEqual(
        expect.arrayContaining([
            'flex-col-reverse',
            'items-stretch',
            'sm:flex-row',
            'sm:items-center',
            'sm:justify-end',
        ]),
    );
    expect(slot('footer')).not.toContain('items-center');

    page.unmount();
});

test('a dialog gives focus back to its button as it closes, unless focus has moved on to what follows it', () => {
    document.body.innerHTML =
        '<button id="add"></button><div id="dialog"><input id="code"></div><button id="next"></button>';
    const element = (id: string) => document.getElementById(id)!;
    const { onCloseAutoFocus } = returnFocusTo(() => element('add'));
    element('dialog').addEventListener('close', onCloseAutoFocus);
    const closeWith = (focused: string) => {
        element(focused).focus();
        element('dialog').dispatchEvent(
            new Event('close', { cancelable: true }),
        );
    };

    closeWith('code');
    expect(document.activeElement?.id).toBe('add');

    closeWith('next');
    expect(document.activeElement?.id).toBe('next');

    document.body.innerHTML = '';
});
