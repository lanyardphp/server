import { expect, test } from 'vitest';
import { h, type Component } from 'vue';
import { Field, UInput } from '#components';
import { mountInApp } from './in-app';

// UInput is generic, which h() can't infer.
const Input = UInput as Component;

test('a refused field is invalid and described by its error, in ink words after a glyph', async () => {
    const page = await mountInApp(() =>
        h(
            Field,
            {
                label: 'Reason',
                description: 'Say what you need it for.',
                error: 'Give a reason.',
            },
            () => h(Input, { name: 'reason' }),
        ),
    );

    const input = page.get('input');
    const describedBy = input.attributes('aria-describedby')!.split(' ');
    const error = page.get('[data-slot="error"]');

    expect(input.attributes('aria-invalid')).toBe('true');
    expect(describedBy).toHaveLength(2);
    expect(describedBy).toContain(error.attributes('id'));
    expect(describedBy).toContain(
        page.get('[data-slot="description"]').attributes('id'),
    );
    expect(error.text()).toBe('Give a reason.');
    expect(error.get('svg').attributes('aria-hidden')).toBe('true');
    expect(page.get('label').attributes('for')).toBe(input.attributes('id'));

    page.unmount();
});

test('a field with no error renders no error wrapper', async () => {
    const page = await mountInApp(() =>
        h(Field, { label: 'Reason' }, () => h(Input, { name: 'reason' })),
    );

    const input = page.get('input');

    expect(page.find('[data-slot="error"]').exists()).toBe(false);
    expect(input.attributes('aria-invalid')).toBe('false');
    expect(input.attributes('aria-describedby')).toBeUndefined();
    expect(page.get('label').attributes('for')).toBe(input.attributes('id'));

    page.unmount();
});

test('a standing hint is set at its label’s 13 px, 6 px under it, never larger than the label it qualifies', async () => {
    const page = await mountInApp(() =>
        h(
            Field,
            {
                label: 'Password',
                description: 'At least 15 characters.',
            },
            () => h(Input, { name: 'password' }),
        ),
    );

    const description = page.get('[data-slot="description"]').classes();

    expect(page.get('label').classes()).toContain('text-[13px]');
    expect(description).toContain('text-[13px]');
    expect(description).toContain('mt-1.5');

    page.unmount();
});
