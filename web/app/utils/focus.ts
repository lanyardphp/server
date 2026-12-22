/**
 * A UModal's `content` that gives focus back to `button` as the dialog
 * closes. Reka gives it back to what was focused as the dialog opened, but
 * a dialog opened from a menu once a request answers finds nothing there:
 * the menu's item is gone, and its button may be disabled while busy.
 * Focus that has already moved on, into a dialog that follows, stays.
 */
export function returnFocusTo(button: () => HTMLElement | undefined) {
    return {
        onCloseAutoFocus: (event: Event) => {
            event.preventDefault();
            const focused = document.activeElement;

            if (
                focused === document.body ||
                (event.target as Node).contains(focused)
            ) {
                button()?.focus();
            }
        },
    };
}
