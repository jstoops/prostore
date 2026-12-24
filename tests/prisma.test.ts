import { PrismaNeon } from '@prisma/adapter-neon';
import { neonConfig } from '@neondatabase/serverless';
import ws from 'ws';

jest.mock('@prisma/adapter-neon', () => ({ PrismaNeon: jest.fn() }));
jest.mock('@prisma/client', () => ({
  PrismaClient: jest.fn(() => ({ $extends: jest.fn(() => ({})) })),
}));

describe('Prisma client', () => {
  it('connects through Neon with the address in DATABASE_URL', async () => {
    const original = process.env.DATABASE_URL;
    process.env.DATABASE_URL = 'postgresql://user:pass@db.example/shop';

    try {
      await import('@/db/prisma');
    } finally {
      if (original === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = original;
    }

    // The adapter takes the settings, not a Pool, and would ignore a Pool's
    // address without an error
    expect(PrismaNeon).toHaveBeenCalledWith({
      connectionString: 'postgresql://user:pass@db.example/shop',
    });
    expect(neonConfig.webSocketConstructor).toBe(ws);
  });
});
