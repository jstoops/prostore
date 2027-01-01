import { NextRequest, NextResponse } from 'next/server';
import { createHash, timingSafeEqual } from 'crypto';
import { cancelUnpaidOrders } from '@/lib/unpaid-orders';

export const maxDuration = 60;

const hash = (text: string) => createHash('sha256').update(text).digest();

// Vercel calls this on the schedule in vercel.json, with CRON_SECRET
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) console.error('CRON_SECRET is not set: no orders are cancelled');

  const sent = req.headers.get('authorization') ?? '';
  if (!secret || !timingSafeEqual(hash(sent), hash(`Bearer ${secret}`))) {
    return NextResponse.json({ message: 'Not authorized' }, { status: 401 });
  }

  const result = await cancelUnpaidOrders();
  console.log('Unpaid orders:', result);

  return NextResponse.json(result);
}
