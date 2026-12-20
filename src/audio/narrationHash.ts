// A short fingerprint of a paragraph's text (32-bit FNV-1a, as 8 hex digits), shared by the recording
// script (scripts/narration.mjs, which imports this file directly) and the game: a recording is used
// only while its paragraph still reads the same. No imports, so Node can load it as it is.

/** The fingerprint of a text. */
export function textHash(text: string): string {
  let hash = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return (hash >>> 0).toString(16).padStart(8, '0')
}
