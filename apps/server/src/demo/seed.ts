import { connect } from '../db/connect';
import { seedDemo } from './seedDemo';

// Run by deploy/previews/deploy.sh, after the migrations, and by nothing else.
if (process.env.DEMO_DATA !== 'preview')
  throw new Error('The demo data is only for the pull request previews: see docs/hosting.md.');

const db = connect();

try {
  console.log(`Demo data is at /t/${await seedDemo(db)}`);
} finally {
  await db.$client.end();
}
