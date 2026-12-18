// `?raw` imports (Vite): the file's contents as a string. No tsconfig covers scripts/, so the editor
// doesn't load vite/client, which declares these; the gallery's files reference this instead.
declare module '*?raw' {
  const content: string
  export default content
}
