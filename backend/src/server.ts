import { serve } from "@hono/node-server";
import { validateStripeEnvironment } from "./env";

// Validate before importing routes, opening the database, or listening.
validateStripeEnvironment();
const { app } = await import("./app");

const port = Number(process.env.PORT ?? 3001);

serve({ fetch: app.fetch, port }, (info) => {
  console.log(`API listening on http://127.0.0.1:${info.port}`);
});
