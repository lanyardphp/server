/** A time as the console says when something ends: "11:15", in the viewer's time zone. */
export function until(at: string): string {
    return new Date(at).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
    });
}

/** "10:02" today, else "2 Oct": when something happened, in the viewer's zone. */
export function when(at: string): string {
    const date = new Date(at);

    return date.toDateString() === new Date().toDateString()
        ? until(at)
        : date.toLocaleDateString([], { day: 'numeric', month: 'short' });
}

/** A date and time, "27 Nov, 10:02", in the viewer's zone. */
export function dateTime(at: string): string {
    return new Date(at).toLocaleString([], {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
    });
}

/** How long some access lasts: "until 27 Nov, 10:02", or "no end". */
export function lasts(until: string | null): string {
    return until ? `until ${dateTime(until)}` : 'no end';
}

/** Today in the viewer's zone, as a date input writes it ("2026-12-10"). */
export function today(): string {
    const now = new Date();

    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

/** The end of the day a date input names, in the viewer's zone, as a moment; nothing for none. */
export function endOfDay(date: string): string | null {
    if (date === '') {
        return null;
    }

    const [year, month, day] = date.split('-').map(Number);

    return new Date(year!, month! - 1, day, 23, 59, 59).toISOString();
}
