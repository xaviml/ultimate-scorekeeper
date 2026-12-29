// Bundles the server and the migration runner, dependencies included, so the
// Docker image needs neither node_modules nor a TypeScript loader. The output
// keeps the folders of src/, because migrate.ts finds migrations/ from its own.
import { build } from 'esbuild';

// The demo data is only for the pull request previews, whose image is built with
// DEMO_DATA=true. Production's and a self-hosted one do not have it at all.
const demo = process.env.DEMO_DATA === 'true' ? ['src/demo/seed.ts'] : [];

await build({
  entryPoints: ['src/index.ts', 'src/db/migrate.ts', ...demo],
  // Said, so that it does not move with the entry points.
  outbase: 'src',
  outdir: 'dist',
  bundle: true,
  platform: 'node',
  target: 'node26',
  format: 'esm',
  // pg is CommonJS, and an ES module has no `require` of its own.
  banner: {
    js: "import { createRequire } from 'node:module';\nconst require = createRequire(import.meta.url);",
  },
});
