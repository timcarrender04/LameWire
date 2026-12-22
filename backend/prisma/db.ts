import "../src/env";
import postgres from "@prisma/orm-postgres/runtime";
import { contractFromJson } from "@prisma/orm-postgres/static";
import type { Contract } from "./contract.d.ts";
import contractJson from "./contract.json" with { type: "json" };

export const contract = contractFromJson<Contract>(contractJson);

function openDb() {
  return postgres({
    contract,
    url: process.env["DATABASE_URL"]!,
  });
}

type Database = ReturnType<typeof openDb>;

const globalForDb = globalThis as typeof globalThis & { lamewireDb?: Database };

export const db: Database = globalForDb.lamewireDb ?? openDb();

if (process.env.NODE_ENV !== "production") {
  globalForDb.lamewireDb = db;
}
