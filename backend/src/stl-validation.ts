export const MAX_STL_BYTES = 50_000_000;

// Binary STL has an arbitrary 80-byte header, a little-endian triangle count,
// and 50 bytes per triangle. Even a header beginning with "solid" can be binary.
function isBinaryStl(bytes: Uint8Array): boolean {
  if (bytes.length < 134) return false;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const count = view.getUint32(80, true);
  if (84 + 50 * count !== bytes.length) return false;
  for (let start = 84; start < bytes.length; start += 50) {
    // Normal and three vertices, followed by two attribute bytes.
    for (let offset = start; offset < start + 48; offset += 4) {
      if (!Number.isFinite(view.getFloat32(offset, true))) return false;
    }
  }
  return true;
}

const number = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;

function isAsciiStl(bytes: Uint8Array): boolean {
  // Consume one bounded line at a time instead of allocating an array for
  // every token in a large mesh.
  let offset = 0;
  function line(): string | undefined {
    while (offset < bytes.length) {
      const start = offset;
      while (offset < bytes.length && bytes[offset] !== 10 && bytes[offset] !== 13) {
        const byte = bytes[offset++];
        if (offset - start > 4096 || (byte !== 9 && (byte < 32 || byte > 126))) {
          return "\0";
        }
      }
      const value = Buffer.from(bytes.buffer, bytes.byteOffset + start, offset - start)
        .toString("ascii").trim();
      offset++;
      if (value) return value;
    }
  }

  function vector(value: string, prefix: string): boolean {
    const words = value.split(/\s+/);
    if (words.length !== (prefix === "vertex" ? 4 : 5)) return false;
    if (words.slice(0, -3).join(" ").toLowerCase() !== prefix) return false;
    return words.slice(-3).every((word) => number.test(word) && Number.isFinite(Number(word)));
  }

  if (!/^solid(?:\s|$)/i.test(line() ?? "")) return false;
  let triangles = 0;
  for (let next = line(); next !== undefined; next = line()) {
    if (/^endsolid(?:\s|$)/i.test(next)) return triangles > 0 && line() === undefined;
    if (!vector(next, "facet normal") || !/^outer\s+loop$/i.test(line() ?? "")) return false;
    for (let vertex = 0; vertex < 3; vertex++) {
      if (!vector(line() ?? "", "vertex")) return false;
    }
    if (line()?.toLowerCase() !== "endloop" || line()?.toLowerCase() !== "endfacet") return false;
    triangles++;
  }
  return false;
}

export function isStl(bytes: Uint8Array): boolean {
  return bytes.length <= MAX_STL_BYTES && (isBinaryStl(bytes) || isAsciiStl(bytes));
}

export function safeStlName(input: string): string | null {
  const leaf = input.split(/[\\/]/).pop() ?? "";
  if (!/\.stl$/i.test(leaf)) return null;
  const stem = leaf.slice(0, -4).replace(/[^a-zA-Z0-9_-]+/g, "-")
    .slice(0, 100).replace(/^-+|-+$/g, "");
  return stem ? stem + ".stl" : null;
}
