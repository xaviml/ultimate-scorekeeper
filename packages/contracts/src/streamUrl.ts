/*
 * A game's streaming link. Apart from the schemas so that the app's form can check it without
 * carrying Zod.
 */
export const STREAM_URL_MAX = 2000;

/**
 * Whether `text` is a whole web address. Only http and https: it is opened by whoever reads
 * the public page, so it must never be something that runs, such as a `javascript:` one.
 */
export const isStreamUrl = (text: string) => /^https?:\/\/[^\s/?#\\]+([/?#]\S*)?$/i.test(text);
