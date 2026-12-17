export function stlFor(name: string): Buffer {
  const label = name.replace(/[^A-Za-z0-9]+/g, " ").trim() || "lamewire";
  return Buffer.from(
    `solid ${label}
  facet normal 0 0 1
    outer loop
      vertex 0 0 0
      vertex 20 0 0
      vertex 0 20 0
    endloop
  endfacet
endsolid ${label}
`,
    "utf8",
  );
}
