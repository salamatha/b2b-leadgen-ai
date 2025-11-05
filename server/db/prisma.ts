// server/db/prisma.ts
import { PrismaClient } from "@prisma/client";

// Avoid multiple Prisma instances in dev (HMR)
declare global {
  // eslint-disable-next-line no-var
  var __PRISMA__: PrismaClient | undefined;
}

const prisma = globalThis.__PRISMA__ ?? new PrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalThis.__PRISMA__ = prisma;
}

export default prisma;