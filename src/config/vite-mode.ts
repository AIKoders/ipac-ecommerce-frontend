/**
 * The Vite mode Astro will run a command in, so the config can load the same
 * .env files Vite will. Pure (takes argv) so it is testable without Astro.
 */
export function viteMode(argv: readonly string[]): string {
  const at = argv.indexOf('--mode');
  const explicit = at >= 0 ? argv[at + 1] : argv.find((arg) => arg.startsWith('--mode='))?.slice('--mode='.length);
  if (explicit) return explicit;
  // `astro sync` runs in production mode too, like `build`.
  return argv.includes('build') || argv.includes('sync') ? 'production' : 'development';
}
