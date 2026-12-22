// The text of the <style> Nuxt UI's colours plugin adds to every page in the
// browser (@nuxt/ui's runtime/plugins/colors.js): its palette variables, made
// from app.config's colours. No built page holds it, so the CSP script gets
// it by running that plugin here, on the files the browser's bundle is built
// from: the app config (.nuxt/app.config.mjs) and the palette
// (.nuxt/ui-colors.ts). A colour or Nuxt UI change moves its hash with it.
import { registerHooks } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

interface Head {
    style: [{ innerHTML: { value: string } }];
}

let appConfig: unknown;
let head: Head | undefined;

// What the plugin and the app config import from Nuxt (#imports,
// #app/config), answered here as a browser that isn't hydrating a
// server-rendered page: the plugin hands its style to useHead.
export const defineNuxtPlugin = <Plugin>(plugin: Plugin): Plugin => plugin;
export const useAppConfig = (): unknown => appConfig;
export const useNuxtApp = () => ({ isHydrating: false, payload: {} });
export const injectHead = () => ({});
export const useHead = (input: Head): void => {
    head = input;
};
export const _replaceAppConfig = (): void => {};

export async function nuxtUiColorsStyle(webDir: string): Promise<string> {
    const build = pathToFileURL(join(webDir, '.nuxt/'));
    const aliases = new Map([
        ['#imports', import.meta.url],
        ['#app/config', import.meta.url],
        ['#build/ui-colors', new URL('ui-colors.ts', build).href],
    ]);

    registerHooks({
        resolve: (specifier, context, nextResolve) => {
            const url = aliases.get(specifier);

            return url === undefined
                ? nextResolve(specifier, context)
                : { url, shortCircuit: true };
        },
    });
    // app.config.ts calls Nuxt's auto-imported defineAppConfig.
    Object.assign(globalThis, { defineAppConfig: (config: unknown) => config });

    appConfig = (await import(new URL('app.config.mjs', build).href)).default;
    const { default: plugin } = await import(
        pathToFileURL(
            join(
                webDir,
                'node_modules/@nuxt/ui/dist/runtime/plugins/colors.js',
            ),
        ).href
    );
    await plugin();

    if (head === undefined) {
        throw new Error('Nuxt UI’s colours plugin added no style.');
    }

    return head.style[0].innerHTML.value;
}
