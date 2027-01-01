const BEL = 0x07;
const ESC = 0x1b;
/** One-character forms of `ESC [`, `ESC ]` and `ESC \`. */
const CSI = 0x9b;
const OSC = 0x9d;
const ST = 0x9c;

/** What `util.stripVTControlCharacters` of Node.js does, which a browser does not have. */
export function stripControlSequences(text: string): string {
  let plain = '';
  let at = 0;
  while (at < text.length) {
    const end = sequenceEnd(text, at);
    if (end === undefined) plain += text[at++];
    else at = end;
  }
  return plain;
}

/** The end of the control sequence (ECMA-48) that starts at `at`, if one does. */
function sequenceEnd(text: string, at: number): number | undefined {
  const code = text.charCodeAt(at);
  if (code === CSI) return finalByte(text, at + 1, 0x30, 0x40);
  if (code === OSC) return commandEnd(text, at + 1);
  if (code !== ESC) return undefined;
  if (text[at + 1] === '[') return finalByte(text, at + 2, 0x30, 0x40) ?? at + 2;
  if (text[at + 1] === ']') return commandEnd(text, at + 2) ?? at + 2;
  return finalByte(text, at + 1, 0x30, 0x30);
}

/** Skips parameters (`firstParameter` up to `firstFinal`) and intermediates, then needs a final byte. */
function finalByte(text: string, from: number, firstParameter: number, firstFinal: number): number | undefined {
  let at = skip(text, from, firstParameter, firstFinal);
  at = skip(text, at, 0x20, 0x30);
  const final = text.charCodeAt(at);
  return final >= firstFinal && final < 0x7f ? at + 1 : undefined;
}

/** The end of an operating system command: text up to BEL or ST. */
function commandEnd(text: string, from: number): number | undefined {
  let at = from;
  while (at < text.length && !isControl(text.charCodeAt(at))) at++;
  const code = text.charCodeAt(at);
  if (code === BEL || code === ST) return at + 1;
  return code === ESC && text[at + 1] === '\\' ? at + 2 : undefined;
}

function skip(text: string, from: number, low: number, high: number): number {
  let at = from;
  while (text.charCodeAt(at) >= low && text.charCodeAt(at) < high) at++;
  return at;
}

function isControl(code: number): boolean {
  return code < 0x20 || (code >= 0x80 && code < 0xa0);
}
