import { execFileSync } from 'child_process';
import { testDatabaseUrl } from './address';

// Brings the test database up to date with prisma/migrations, as a release does
export default function globalSetup() {
  execFileSync('npx', ['prisma', 'migrate', 'deploy'], {
    env: { ...process.env, DATABASE_URL: testDatabaseUrl() },
    stdio: ['ignore', 'ignore', 'inherit'],
  });
}
