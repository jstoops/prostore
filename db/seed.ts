import { PrismaClient } from '@prisma/client';
import { randomBytes } from 'crypto';
import { hashSync } from 'bcrypt-ts-edge';
import sampleData from './sample-data';

async function main() {
  const prisma = new PrismaClient();
  await prisma.product.deleteMany();
  await prisma.account.deleteMany();
  await prisma.session.deleteMany();
  await prisma.verificationToken.deleteMany();
  await prisma.user.deleteMany();

  await prisma.product.createMany({ data: sampleData.products });

  // New passwords each time, since this file is public
  for (const user of sampleData.users) {
    const password = randomBytes(15).toString('base64url');
    await prisma.user.create({
      data: { ...user, password: hashSync(password, 10) },
    });
    console.log(`${user.role}: ${user.email}, password ${password}`);
  }

  console.log('Database seeded successfully!');
}

main();
