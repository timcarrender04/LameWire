import type { Metadata } from "next";
import "./globals.css";
import { Shell } from "./shell";

export const metadata: Metadata = {
  title: "LameWire",
  description: "Plugged in. Barely trying.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body>
        {/* HeroUI v3 is configured by @heroui/styles in globals.css. v3 has no provider component. */}
        <Shell>{children}</Shell>
      </body>
    </html>
  );
}
