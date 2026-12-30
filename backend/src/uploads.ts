import { randomUUID } from "node:crypto";
import { mkdir, open, unlink } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { cors } from "hono/cors";
import { verifySessionToken } from "./auth";
import { isStl, MAX_STL_BYTES, safeStlName } from "./stl-validation";

type StoreUpload = (key: string, bytes: Uint8Array) => Promise<void>;
const privateDir = fileURLToPath(new URL("../.private-uploads/", import.meta.url));

export function localUploadStore(directory: string): StoreUpload {
  return async (key, bytes) => {
    await mkdir(directory, { recursive: true, mode: 0o700 });
    const path = join(directory, key);
    const file = await open(path, "wx", 0o600);
    try {
      try {
        await file.writeFile(bytes);
      } finally {
        await file.close();
      }
    } catch (error) {
      await unlink(path);
      throw error;
    }
  };
}

// Keep the storage boundary small so #30 can replace the private local store.
export function uploadRoutes(store: StoreUpload = localUploadStore(privateDir)) {
  const routes = new Hono();
  routes.use("*", cors({
    origin: process.env.FRONTEND_ORIGIN ?? "http://localhost:3000",
    allowMethods: ["POST", "OPTIONS"],
    allowHeaders: ["Authorization", "Content-Type"],
  }));
  routes.post("/", async (c, next) => {
    const userId = verifySessionToken(c.req.header("Authorization"));
    if (!userId) return c.json({ error: "Sign in required" }, 401);
    const creators = process.env.UPLOAD_CREATOR_IDS?.split(",").map((id) => id.trim());
    if (!creators?.includes(userId)) return c.json({ error: "Creator access required" }, 403);
    await next();
  }, bodyLimit({
    // Allow bounded multipart framing and fields in addition to the file.
    maxSize: MAX_STL_BYTES + 65_536,
    onError: (c) => c.json({ error: "Upload exceeds the 50 MB limit" }, 413),
  }), async (c) => {
    if (!/^multipart\/form-data\s*;/i.test(c.req.header("Content-Type") ?? "")) {
      return c.json({ error: "Expected multipart form data" }, 415);
    }
    const form = await c.req.formData().catch(() => null);
    const files = form?.getAll("file") ?? [];
    const file = files[0];
    if (files.length !== 1 || !file || typeof file === "string") {
      return c.json({ error: "Provide one STL file in the file field" }, 400);
    }
    if (file.size > MAX_STL_BYTES) return c.json({ error: "STL exceeds 50 MB" }, 413);
    const name = safeStlName(file.name);
    if (!name) return c.json({ error: "Expected an .stl filename" }, 400);
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (!isStl(bytes)) return c.json({ error: "Invalid STL structure" }, 400);

    const id = randomUUID();
    try {
      await store(id + ".stl", bytes);
    } catch {
      return c.json({ error: "Could not store upload" }, 500);
    }
    return c.json({ id, name, size: file.size }, 201);
  });
  return routes;
}
