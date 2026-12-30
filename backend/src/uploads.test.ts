import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, it } from "node:test";
import { signSessionToken } from "./auth";
import { isStl, MAX_STL_BYTES, safeStlName } from "./stl-validation";
import { localUploadStore, uploadRoutes } from "./uploads";

const mesh = `solid cube
  facet normal 0 0 1
    outer loop
      vertex 0 0 0
      vertex 1.0e+0 0 0
      vertex 0 1 0
    endloop
  endfacet
endsolid cube
`;

const secret = "local-upload-test";
const token = "Bearer " + signSessionToken("creator", secret);
const original = { SESSION_SECRET: process.env.SESSION_SECRET, UPLOAD_CREATOR_IDS: process.env.UPLOAD_CREATOR_IDS };
before(() => {
  process.env.SESSION_SECRET = secret;
  process.env.UPLOAD_CREATOR_IDS = "creator";
});
after(() => {
  for (const [key, value] of Object.entries(original)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

function form(content: BlobPart, name = "part.stl") {
  const data = new FormData();
  data.append("file", new Blob([content]), name);
  return data;
}

it("accepts both STL encodings, including a binary solid header, and rejects broken structures", () => {
  assert.ok(isStl(Buffer.from(mesh.replaceAll("\n", "\r\n"))));
  for (const invalid of [
    "solid bogus\nendsolid bogus", mesh.replace("vertex 0 0 0", ""),
    mesh.replace("1.0e+0", "1e999"), mesh.replace("endfacet", ""), mesh + "junk",
  ]) assert.equal(isStl(Buffer.from(invalid)), false);
  const binary = Buffer.alloc(134);
  binary.write("solid header");
  binary.writeUInt32LE(1, 80);
  binary.writeFloatLE(1, 108);
  binary.writeFloatLE(1, 124);
  assert.ok(isStl(binary));
  assert.equal(isStl(binary.subarray(0, 133)), false);
  binary.writeFloatLE(NaN, 84);
  assert.equal(isStl(binary), false);
  binary.writeUInt32LE(0, 80);
  assert.equal(isStl(binary), false);
});

it("stores only generated keys and keeps the sanitized name as display metadata", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "lamewire-uploads-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const app = uploadRoutes(localUploadStore(root));
  assert.equal(safeStlName("..\\folder\\my part.STL"), "my-part.stl");
  assert.equal(safeStlName("../../evil.stl"), "evil.stl");
  const response = await app.request("/", {
    method: "POST", headers: { Authorization: token }, body: form(mesh, "../../evil.stl"),
  });
  assert.equal(response.status, 201);
  const result = await response.json();
  assert.equal(result.name, "evil.stl");
  assert.match(result.id, /^[0-9a-f-]{36}$/);
  const key = result.id + ".stl";
  assert.deepEqual(await readdir(root), [key]);
  assert.equal(await readFile(join(root, key), "utf8"), mesh);
  if (process.platform !== "win32") assert.equal((await stat(join(root, key))).mode & 0o077, 0);
});

it("rejects unauthenticated, unauthorized and malformed uploads before storage", async (t) => {
  const store = t.mock.fn(async () => {});
  const app = uploadRoutes(store);
  const post = (body: FormData, authorization = token) =>
    app.request("/", { method: "POST", headers: { Authorization: authorization }, body });
  assert.equal((await post(form(mesh), "")).status, 401);
  assert.equal((await post(form(mesh), "Bearer " + signSessionToken("viewer", secret))).status, 403);
  const duplicate = form(mesh);
  duplicate.append("file", new Blob([mesh]), "other.stl");
  for (const data of [new FormData(), duplicate, form(mesh, "model.txt"), form("ordinary text", "fake.stl")]) {
    assert.equal((await post(data)).status, 400);
  }
  assert.equal(store.mock.callCount(), 0);
});

it("returns 413 for a file one byte over the limit and for an oversized request before storage", async (t) => {
  const store = t.mock.fn(async () => {});
  const app = uploadRoutes(store);
  const response = await app.request("/", {
    method: "POST", headers: { Authorization: token },
    body: form(new ArrayBuffer(MAX_STL_BYTES + 1)),
  });
  assert.equal(response.status, 413);
  assert.match((await response.json()).error, /STL exceeds/);
  const largeRequest = await app.request("/", {
    method: "POST", headers: { Authorization: token, "Content-Length": String(MAX_STL_BYTES + 100_000) },
    body: form(mesh),
  });
  assert.equal(largeRequest.status, 413);
  assert.equal(store.mock.callCount(), 0);
});
