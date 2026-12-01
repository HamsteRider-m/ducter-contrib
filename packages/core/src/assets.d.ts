// The web client's files, imported `with { type: "file" }` in web.ts: each is a path on disk
// (or inside the compiled binary).
declare module "*.png" {
  const path: string;
  export default path;
}
declare module "*.css" {
  const path: string;
  export default path;
}
declare module "*.webp" {
  const path: string;
  export default path;
}
declare module "*.woff2" {
  const path: string;
  export default path;
}
declare module "*.woff" {
  const path: string;
  export default path;
}
declare module "*.webmanifest" {
  const path: string;
  export default path;
}
declare module "*/static/app.js" {
  const path: string;
  export default path;
}
declare module "*/static/sw.js" {
  const path: string;
  export default path;
}
declare module "*/static/pdf.js" {
  const path: string;
  export default path;
}
declare module "*/static/pdf.worker.js" {
  const path: string;
  export default path;
}
declare module "*/static/mermaid.js" {
  const path: string;
  export default path;
}
// D344: the CHANGELOG, imported `with { type: "text" }` in updated-line.ts: its text.
declare module "*.md" {
  const text: string;
  export default text;
}

declare module "*.ico" {
  const path: string;
  export default path;
}
