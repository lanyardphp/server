import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

/**
 * What every built page shows until the first page renders
 * (app/spa-loading-template.html). The policy allows inline styles and
 * scripts by the hash of their elements (scripts/csp.ts), which no
 * attribute has, so a style or an event handler in an attribute would be
 * refused.
 */
const template = readFileSync(
    new URL('../../app/spa-loading-template.html', import.meta.url),
    'utf8',
);

test('the loading mark holds no style or event handler in an attribute, which the policy would refuse', () => {
    expect(template).not.toMatch(/<[^>]*\s(style|on[a-z]+)\s*=/i);
});

test('the loading mark is announced as loading', () => {
    expect(template).toMatch(
        /<svg\b[^>]*\srole="status"[^>]*\saria-label="Loading"/,
    );
});
