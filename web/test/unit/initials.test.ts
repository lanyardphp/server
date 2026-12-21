import { expect, test } from 'vitest';
import { initials } from '../../app/utils/initials';

test.each([
    ['Two-Factor User', 'TU'],
    ['Mary Ann Smith', 'MS'],
    ['  ada   lovelace ', 'AL'],
    ['Plato', 'P'],
    ['', ''],
    ['😀 Smile', '😀S'],
])('the initials of “%s” are “%s”', (name, expected) => {
    expect(initials(name)).toBe(expected);
});
