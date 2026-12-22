import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const modelsDir = fileURLToPath(new URL("../../models/", import.meta.url));

/** Read a seeded STL. `filePath` is a catalog path like `models/pen-cup.stl`. */
export function readCatalogStl(filePath: string): Buffer {
  const name = path.basename(filePath);
  if (filePath !== `models/${name}` || !name.endsWith(".stl")) {
    throw new Error("Unknown model");
  }
  return readFileSync(path.join(modelsDir, name));
}
