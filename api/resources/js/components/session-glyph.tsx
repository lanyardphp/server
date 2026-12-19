import { cn } from '@/lib/utils';

/**
 * Signed in: the seal filled Signal Blue, a deep ring inside its edge and
 * the mark in white and pale blue (the Launcher mockup's 72 px glyph).
 */
export function SignedIn({ className }: { className?: string }) {
    return (
        <svg
            role="img"
            aria-label="Signed in"
            viewBox="-90 -90 180 180"
            className={cn('size-18', className)}
        >
            <circle r="80" className="fill-signal" />
            <circle
                r="66"
                fill="none"
                strokeWidth="8"
                className="stroke-deep"
            />
            <g
                transform="translate(-51 -53) scale(1.6)"
                fill="none"
                strokeWidth="3.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="stroke-white"
            >
                <path d="M28 44V31A4 4 0 0 1 36 31V40" />
                <path
                    d="M22 52V31A10 10 0 0 1 42 31V48"
                    className="stroke-pale"
                />
                <path d="M16 57L16 47.07M16 38.14L16 31A16 16 0 0 1 48 31L48 54" />
                <path d="M10 58L10 31A22 22 0 0 1 43.17 12.04M49.52 17.69A22 22 0 0 1 54 31L54 57" />
            </g>
        </svg>
    );
}
