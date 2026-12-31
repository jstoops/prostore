jest.mock('@/auth', () => ({
  auth: jest.fn(),
}));

jest.mock('@/lib/auth-guard', () => ({
  isAdmin: jest.fn(),
}));

jest.mock('uploadthing/server', () => ({
  UploadThingError: class UploadThingError extends Error {
    constructor(message: string) {
      super(message);
      this.name = 'UploadThingError';
    }
  },
}));

jest.mock('uploadthing/next', () => ({
  createUploadthing: () => (limits: unknown) => ({
    middleware(fn: () => Promise<unknown>) {
      return {
        onUploadComplete(done: (args: { metadata: { userId?: string } }) => Promise<unknown>) {
          return { limits, middleware: fn, onUploadComplete: done };
        },
      };
    },
  }),
}));

import { auth } from '@/auth';
import { isAdmin } from '@/lib/auth-guard';
import { ourFileRouter } from '@/app/api/uploadthing/core';

const imageUploader = ourFileRouter.imageUploader as unknown as {
  limits: Record<string, unknown>;
  middleware: () => Promise<{ userId?: string }>;
  onUploadComplete: (args: { metadata: { userId?: string } }) => Promise<{ uploadedBy?: string }>;
};

describe('imageUploader', () => {
  it('takes one picture of up to 4 MB, and no SVG', () => {
    const one = { maxFileSize: '4MB', maxFileCount: 1 };
    expect(imageUploader.limits).toEqual({
      'image/jpeg': one,
      'image/png': one,
      'image/webp': one,
      'image/avif': one,
      'image/gif': one,
    });
  });

  it('rejects uploads from anyone but an admin', async () => {
    (auth as jest.Mock).mockResolvedValue({ user: { id: 'user-1' } });
    (isAdmin as jest.Mock).mockResolvedValue(false);
    await expect(imageUploader.middleware()).rejects.toThrow('Unauthorized');
  });

  it('returns the admin and echoes them after upload', async () => {
    (auth as jest.Mock).mockResolvedValue({ user: { id: 'user-1' } });
    (isAdmin as jest.Mock).mockResolvedValue(true);

    await expect(imageUploader.middleware()).resolves.toEqual({ userId: 'user-1' });
    await expect(
      imageUploader.onUploadComplete({ metadata: { userId: 'user-1' } })
    ).resolves.toEqual({ uploadedBy: 'user-1' });
  });
});
