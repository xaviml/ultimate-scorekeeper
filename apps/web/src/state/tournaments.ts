/**
 * Whether this build shows tournament mode, which is unfinished: `VITE_TOURNAMENTS=true`
 * when the app is built. Without it nothing leads to its pages, nor do their addresses.
 */
export const tournamentsEnabled = () => import.meta.env.VITE_TOURNAMENTS === 'true';
