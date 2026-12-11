/** The little of Node that language.spec.ts reads the app's files with; vitest runs specs in Node. */
declare module 'node:fs' {
  export function readdirSync(path: string, options: { recursive: true }): string[];
  export function readFileSync(path: string, encoding: 'utf-8'): string;
}
