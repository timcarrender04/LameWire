import fs from "node:fs/promises";
import path from "node:path";

export type OrderStatus = "pending" | "paid" | "failed";

export type Order = {
  id: string;
  requestKey: string;
  fileId: string;
  amount: number;
  currency: "usd";
  status: OrderStatus;
  stripeSessionId: string | null;
  sessionUrl: string | null;
  idempotencyKey: string;
  createdAt: string;
  params: {
    success_url: string;
    cancel_url: string;
    product_name: string;
  };
};

type Store = {
  orders: Order[];
  processedEventIds: string[];
};

let queue: Promise<void> = Promise.resolve();

export function ordersFilePath(): string {
  return process.env.ORDERS_PATH ?? path.join(process.cwd(), "data", "orders.json");
}

async function readStore(): Promise<Store> {
  try {
    const raw = await fs.readFile(ordersFilePath(), "utf8");
    const parsed = JSON.parse(raw) as Partial<Store>;
    return {
      orders: parsed.orders ?? [],
      processedEventIds: parsed.processedEventIds ?? [],
    };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return { orders: [], processedEventIds: [] };
    }
    throw error;
  }
}

async function writeStore(store: Store): Promise<void> {
  const file = ordersFilePath();
  await fs.mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(store, null, 2));
  await fs.rename(tmp, file);
}

export function withOrders<T>(fn: (store: Store) => Promise<T> | T): Promise<T> {
  const run = queue.then(async () => {
    const store = await readStore();
    const result = await fn(store);
    await writeStore(store);
    return result;
  });
  queue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

export async function findOrderByRequestKey(requestKey: string): Promise<Order | undefined> {
  return withOrders((store) => store.orders.find((order) => order.requestKey === requestKey));
}

export async function findOrder(id: string): Promise<Order | undefined> {
  return withOrders((store) => store.orders.find((order) => order.id === id));
}
