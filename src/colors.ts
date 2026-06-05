// Tiny zero-dependency ANSI color helpers. Honors NO_COLOR, non-TTY output,
// and an explicit `--no-color` flag (via setColor).

let useColor = Boolean(process.stdout.isTTY) && !process.env["NO_COLOR"];

/** Force colors on or off (e.g. from a `--no-color` flag). */
export function setColor(on: boolean): void {
  useColor = on;
}

function wrap(open: number, close: number): (s: string) => string {
  return (s: string) => (useColor ? `\x1b[${open}m${s}\x1b[${close}m` : s);
}

export const bold = wrap(1, 22);
export const dim = wrap(2, 22);
export const red = wrap(31, 39);
export const green = wrap(32, 39);
export const yellow = wrap(33, 39);
export const blue = wrap(34, 39);
export const magenta = wrap(35, 39);
export const cyan = wrap(36, 39);
export const gray = wrap(90, 39);
