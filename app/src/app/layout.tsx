import type { Metadata } from "next";
import "./globals.css";
import { Shell } from "./shell";
import { DownloadQueueProvider } from "@/context/DownloadQueueContext";
import { FavoritesProvider } from "@/context/FavoritesContext";

export const metadata: Metadata = {
  title: "LameWire",
  description: "Plugged in. Barely trying.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body>
        {/* HeroUI v3 is configured by @heroui/styles in globals.css. v3 has no provider component. */}
        <DownloadQueueProvider>
          <FavoritesProvider>
            <Shell>{children}</Shell>
          </FavoritesProvider>
        </DownloadQueueProvider>
      </body>
    </html>
  );
}
