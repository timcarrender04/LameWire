import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { test } from "node:test";
import { categories, getCatalog } from "./catalog.mts";
import seed from "./catalog.json" with { type: "json" };

test("getCatalog returns every seeded model across the fixed categories", () => {
  const items = getCatalog();
  assert.deepEqual(items, seed);
  assert.ok(items.length >= 12);
  assert.equal(new Set(items.map(item => item.id)).size, items.length);
  assert.ok(categories.length >= 5);
  assert.deepEqual(new Set(items.map(item => item.category)), new Set(categories));

  const files = readdirSync(new URL("../models/", import.meta.url))
    .filter(name => name.endsWith(".stl"));
  assert.deepEqual(items.map(item => item.filePath).sort(), files.map(name => "models/" + name).sort());
});

test("each 99-cent item has provenance, a matching file size and a PNG preview", () => {
  for (const item of getCatalog()) {
    assert.ok(item.id && item.title && item.creator && item.license, item.id);
    assert.equal(item.priceCents, 99, item.id);
    assert.equal(new URL(item.sourceUrl).protocol, "https:");
    const model = new URL("../" + item.filePath, import.meta.url);
    assert.ok(item.sizeBytes > 0);
    assert.equal(statSync(model).size, item.sizeBytes, item.id);
    const image = readFileSync(new URL("../app/public" + item.thumbnail, import.meta.url));
    assert.equal(image.subarray(0, 8).toString("hex"), "89504e470d0a1a0a", item.id);
  }
});
