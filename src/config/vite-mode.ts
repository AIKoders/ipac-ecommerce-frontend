/**
 * The Vite mode Astro will run a command in, so the config can load the same
 * .env files Vite will. Pure (takes argv) so it is testable without Astro.
 */
export function viteMode(argv: readonly string[]): string {
  // `sync` always runs in production and `check` runs sync, ignoring --mode.
  if (argv.includes('sync') || argv.includes('check')) return 'production';
  const at = argv.indexOf('--mode');
  const explicit = at >= 0 ? argv[at + 1] : argv.find((arg) => arg.startsWith('--mode='))?.slice('--mode='.length);
  if (explicit) return explicit;
  return argv.includes('build') ? 'production' : 'development';
}
