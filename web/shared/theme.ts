/**
 * The theme before first paint, inline in every page's head: the
 * appearance cookie (light or dark) or, for anything else, the system's.
 * The cookie isn't __Host- (a sibling subdomain can set it), so its value
 * is only compared, never written into the page. scripts/csp.ts allows
 * this script by its hash.
 */
export const themeScript = `(()=>{const m=document.cookie.match(/(?:^|; )appearance=(light|dark)(?:;|$)/);document.documentElement.classList.toggle('dark',m?m[1]==='dark':matchMedia('(prefers-color-scheme: dark)').matches)})()`;
