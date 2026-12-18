/*
 * Eval helper: detects when a translation is just an exact echo of the
 * source message, ignoring case and whitespace differences.
 */

function normalizeEcho(text: string): string {
    return text.trim().replace(/\s+/g, " ").toLowerCase();
}

export function echoesSource(message: string, translation: string): boolean {
    return normalizeEcho(message) === normalizeEcho(translation);
}
