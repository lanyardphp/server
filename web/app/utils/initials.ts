/** "TU" for Two-Factor User: the first letters of the first and last names. */
export function initials(name: string): string {
    const names = name.trim().split(/\s+/u).filter(Boolean);
    const firstAndLast = names.length > 1 ? [names[0]!, names.at(-1)!] : names;

    return firstAndLast
        .map((word) => Array.from(word)[0])
        .join('')
        .toUpperCase();
}
