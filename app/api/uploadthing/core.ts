import { createUploadthing, type FileRouter } from 'uploadthing/next';
import { UploadThingError } from 'uploadthing/server';
import { auth } from '@/auth';
import { isAdmin } from '@/lib/auth-guard';
import { UPLOAD_TYPES } from '@/lib/images';

const f = createUploadthing();

type UploadLimit = { maxFileSize: '4MB'; maxFileCount: 1 };

export const ourFileRouter = {
  imageUploader: f(
    Object.fromEntries(
      UPLOAD_TYPES.map((type) => [
        type,
        { maxFileSize: '4MB' as const, maxFileCount: 1 },
      ])
    ) as Record<(typeof UPLOAD_TYPES)[number], UploadLimit>
  )
    .middleware(async () => {
      if (!(await isAdmin())) throw new UploadThingError('Unauthorized');
      const session = await auth();
      return { userId: session?.user?.id };
    })
    .onUploadComplete(async ({ metadata }) => {
      return { uploadedBy: metadata.userId };
    }),
} satisfies FileRouter;

export type OurFileRouter = typeof ourFileRouter;
