/** Terminal control sequences: operating system commands, control sequences and short escapes (ECMA-48). */
const CONTROL_SEQUENCES =
  /(?:\u001b\]|\u009d)[^\u0007\u001b\u009c]*(?:\u0007|\u001b\\|\u009c)|(?:\u001b\[|\u009b)[0-?]*[ -/]*[@-~]|\u001b[ -/]*[0-~]/g;

/** `util.stripVTControlCharacters` of Node.js, which a browser does not have. */
export function stripControlSequences(text: string): string {
  return text.replace(CONTROL_SEQUENCES, '');
}
