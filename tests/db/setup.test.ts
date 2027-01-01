import { execFileSync } from 'child_process';
import { testDatabaseUrl } from './address';

describe('the test database', () => {
  it.each([
    'postgresql://shop:secret@localhost:5432/shop_test',
    'postgresql://shop:secret@127.0.0.1/shop_test?schema=public',
    'postgresql://shop:secret@[::1]:5432/shop_test',
  ])('may be %s', (address) => {
    expect(testDatabaseUrl(address)).toBe(address);
  });

  it.each([
    ['nothing', ''],
    ['no address', 'shop_test'],
    ['a hosted database', 'postgresql://shop:secret@db.example.com/shop_test'],
    [
      'a name that starts like this computer',
      'postgresql://shop:secret@localhost.example.com/shop_test',
    ],
    [
      'a host after the question mark',
      'postgresql://shop:secret@localhost/shop_test?host=db.example.com',
    ],
    [
      'a database that is not for tests',
      'postgresql://shop:secret@localhost:5432/shop',
    ],
  ])('may not be %s, and its password is not shown', (_what, address) => {
    let message = '';
    try {
      testDatabaseUrl(address);
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).toMatch(/test/i);
    expect(message).not.toContain('secret');
  });

  // Fails when schema.prisma was changed without a migration
  it('has everything in schema.prisma after the migrations', () => {
    execFileSync(
      'npx',
      [
        'prisma',
        'migrate',
        'diff',
        '--exit-code',
        '--from-url',
        testDatabaseUrl(),
        '--to-schema-datamodel',
        'prisma/schema.prisma',
      ],
      { stdio: 'pipe' }
    );
  });
});
