import { PrismaClient } from '@prisma/client';
import { PrismaNeon } from '@prisma/adapter-neon';

jest.mock('@prisma/adapter-neon', () => ({ PrismaNeon: jest.fn() }));
jest.mock('@prisma/client', () => ({
  PrismaClient: jest.fn(() => ({ $extends: jest.fn(() => ({})) })),
}));

describe('Prisma client', () => {
  const original = process.env;

  beforeEach(() => {
    process.env = {
      ...original,
      DATABASE_URL: 'postgresql://user:pass@db.example/shop',
    };
    delete process.env.DATABASE_DRIVER;
  });

  afterEach(() => {
    process.env = original;
  });

  it('connects through Neon with the address in DATABASE_URL', async () => {
    await jest.isolateModulesAsync(async () => {
      await import('@/db/prisma');

      const { neonConfig } = await import('@neondatabase/serverless');
      expect(neonConfig.webSocketConstructor).toBe(
        (await import('ws')).default
      );
    });

    // The adapter takes the settings, not a Pool, and would ignore a Pool's
    // address without an error
    expect(PrismaNeon).toHaveBeenCalledWith({
      connectionString: 'postgresql://user:pass@db.example/shop',
    });
    expect(PrismaClient).toHaveBeenCalledWith({ adapter: expect.anything() });
  });

  it('connects to a normal PostgreSQL when asked to', async () => {
    process.env.DATABASE_DRIVER = 'postgres';
    await jest.isolateModulesAsync(async () => {
      await import('@/db/prisma');
    });

    expect(PrismaNeon).not.toHaveBeenCalled();
    expect(PrismaClient).toHaveBeenCalledWith();
  });
});
