import { Suspense } from "react";
import Image from "next/image";
import { catalog } from "@/shared/catalog";
import banner from "./public/lamewire-banner.png";
import { CatalogBrowser } from "./catalog-browser";

export default function HomePage() {
  return (
    <main className="store">
      <Image
        src={banner}
        alt="LameWire. Plugged in. Barely trying."
        priority
        sizes="(max-width: 768px) 100vw, 420px"
        className="store-banner"
      />
      <p className="store-kicker">Shared files</p>
      <h1>Catalog</h1>
      <p className="store-lead">STL prints. A buck each. Pay once, then download the file.</p>
      <Suspense fallback={<p className="store-count">Loading files…</p>}>
        <CatalogBrowser files={catalog} />
      </Suspense>
    </main>
  );
}
