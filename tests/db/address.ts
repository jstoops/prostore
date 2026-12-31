const LOCAL = ['localhost', '127.0.0.1', '[::1]'];

// The tests empty every table, so they never run on a database that isn't on
// this computer, or whose name doesn't say that it's for tests.
// Messages leave out the address, which may have a password
export function testDatabaseUrl(address = process.env.TEST_DATABASE_URL) {
  if (!address) {
    throw new Error(
      'Set TEST_DATABASE_URL to a local database, such as postgresql://user:password@localhost:5432/shop_test'
    );
  }

  let url: URL;
  try {
    url = new URL(address);
  } catch {
    throw new Error('TEST_DATABASE_URL is not an address');
  }

  // Prisma also takes the host from ?host=
  if (!LOCAL.includes(url.hostname) || url.searchParams.has('host')) {
    throw new Error('TEST_DATABASE_URL must be a database on this computer');
  }
  if (!url.pathname.endsWith('_test')) {
    throw new Error('The name of the test database must end with _test');
  }

  return address;
}
