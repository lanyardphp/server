import { describe, expect, test } from 'vitest';
import { moveTo, type Here } from '../../app/utils/move';

const here: Here = {
    origin: 'https://lanyard.test',
    isAppPage: (path) =>
        [
            '/login',
            '/login/challenge',
            '/confirm',
            '/dashboard',
            '/email/verify/7/abc',
        ].includes(path),
    isEmailedLinkPage: (path) => path.startsWith('/email/verify/'),
    onEmailedLinkPage: false,
};

/**
 * What a browser reads as another site, or as no page at all: a Keyring
 * redirect, url.intended or an added method's `continue` never takes it
 * there, and neither does an interaction decision when it isn't http(s).
 */
const elsewhere = [
    '//evil.test',
    '/\\evil.test',
    '/\t/evil.test',
    '/\n/evil.test',
    'https://evil.test/',
    'https://lanyard.test.evil.test/',
    'javascript:alert(1)',
    'JaVaScRiPt:alert(1)',
    'data:text/html,hi',
];

describe('a URL from Keyring, url.intended or an added method’s continue', () => {
    test.each(elsewhere)('“%s” goes to the start page', (url) => {
        expect(moveTo(url, here)).toEqual({ push: '/' });
    });

    test('a Keyring route is the app’s page at the same path without /api, query and hash kept', () => {
        expect(
            moveTo('/api/login/challenge?authenticator=7#code', here),
        ).toEqual({
            push: '/login/challenge?authenticator=7#code',
        });
        expect(moveTo('https://lanyard.test/api/confirm', here)).toEqual({
            push: '/confirm',
        });
        expect(moveTo('/dashboard?verified=1', here)).toEqual({
            push: '/dashboard?verified=1',
        });
    });

    test('“/api//evil.test” stays on this site', () => {
        expect(moveTo('/api//evil.test', here)).toEqual({ load: '/evil.test' });
        expect(moveTo('/api/\\evil.test', here)).toEqual({
            load: '/evil.test',
        });
    });

    test('a path that only starts like /api is left as it is', () => {
        expect(moveTo('/apiary', here)).toEqual({ load: '/apiary' });
    });

    test('a path the app has no page for, such as an authorize request, loads in full from Laravel', () => {
        expect(moveTo('/oauth/authorize?client_id=a&state=s', here)).toEqual({
            load: '/oauth/authorize?client_id=a&state=s',
        });
        expect(moveTo('/invitations/abc', here)).toEqual({
            load: '/invitations/abc',
        });
    });

    test('leaving a page an emailed link opened is a full load, even to one of the app’s pages', () => {
        expect(
            moveTo('/api/login', { ...here, onEmailedLinkPage: true }),
        ).toEqual({ load: '/login' });
    });

    test('entering a page an emailed link opens is a full load, so its document sends no Referer', () => {
        expect(
            moveTo('/email/verify/7/abc?expires=1&signature=s', here),
        ).toEqual({ load: '/email/verify/7/abc?expires=1&signature=s' });
    });
});

describe('an interaction decision’s redirect, built by the server', () => {
    test('may go to the client’s site, as the logout redirect does', () => {
        expect(
            moveTo('https://rp.test/signed-out?state=bye', here, {
                offOrigin: true,
            }),
        ).toEqual({
            load: 'https://rp.test/signed-out?state=bye',
        });
    });

    test.each(['javascript:alert(1)', 'data:text/html,hi'])(
        'still never to “%s”',
        (url) => {
            expect(moveTo(url, here, { offOrigin: true })).toEqual({
                push: '/',
            });
        },
    );

    test('on this origin is followed as any other', () => {
        expect(moveTo('/api/login', here, { offOrigin: true })).toEqual({
            push: '/login',
        });
    });
});
