"use client";

import { useSearchParams } from "next/navigation";
import { categories, type CatalogFile } from "@/shared/catalog";
import { Catalog } from "./catalog";

export function CatalogBrowser({ files }: { files: CatalogFile[] }) {
  const params = useSearchParams();
  const query = params.get("q") ?? "";
  const requested = params.get("category");
  // Ignore unknown values typed into the URL.
  const category = categories.find((name) => name === requested) ?? "";

  const needle = query.trim().toLowerCase();
  const results = files.filter(
    (file) =>
      (!category || file.category === category) &&
      (file.title.toLowerCase().includes(needle) ||
        file.creator.toLowerCase().includes(needle)),
  );

  function setFilter(key: "q" | "category", value: string) {
    const next = new URLSearchParams(window.location.search);
    if (value) next.set(key, value);
    else next.delete(key);
    const search = next.toString();
    // replaceState keeps useSearchParams in sync without adding a history entry per keystroke.
    window.history.replaceState(null, "", search ? `?${search}` : window.location.pathname);
  }

  return (
    <>
      <div className="store-filters" role="search">
        <label>
          Search
          <input
            type="search"
            value={query}
            placeholder="Title or creator"
            onChange={(event) => setFilter("q", event.target.value)}
          />
        </label>
        <label>
          Category
          <select value={category} onChange={(event) => setFilter("category", event.target.value)}>
            <option value="">All categories</option>
            {categories.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </label>
      </div>

      <p className="store-count" role="status">
        {results.length === 0 ? "" : `${results.length} of ${files.length} files`}
      </p>

      {results.length > 0 ? (
        <Catalog files={results} />
      ) : (
        <div className="store-empty" role="status">
          <p>*** No files found ***</p>
          <p>Try another search or pick a different category.</p>
        </div>
      )}
    </>
  );
}
