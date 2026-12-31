// Bundles the load test, which k6 cannot read as it is: it plays the games with
// core's rules, and k6 does not resolve the workspace's packages.
import { build } from 'esbuild';

await build({
  entryPoints: ['src/loadTest/script.ts'],
  outfile: 'dist/load-test.js',
  bundle: true,
  target: 'es2022',
  format: 'esm',
  external: ['k6', 'k6/*'],
});
