import { testDatabaseUrl } from './address';

// Before anything connects, and without reading .env, so that DATABASE_URL is
// never the shop's own database
process.env.DATABASE_URL = testDatabaseUrl();
process.env.DATABASE_DRIVER = 'postgres';
process.env.TZ = 'UTC';
