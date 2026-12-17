import { config } from "dotenv";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import postgres from "@prisma/orm-postgres/runtime";
import { contractFromJson } from "@prisma/orm-postgres/static";
import type { Contract } from "./contract.d.ts";
import contractJson from "./contract.json" with { type: "json" };

config({
  path: resolve(dirname(fileURLToPath(import.meta.url)), "../../.env"),
});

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
