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
