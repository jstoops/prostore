-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "cancelledAt" TIMESTAMP(6),
ADD COLUMN     "stockTaken" BOOLEAN NOT NULL DEFAULT false;

-- Until now, an order took its items out of stock when it was paid
UPDATE "Order" SET "stockTaken" = true WHERE "isPaid";
