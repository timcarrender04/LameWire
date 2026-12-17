import Image from "next/image";
import banner from "./public/lamewire-banner.png";

export default function HomePage() {
  return (
    <main className="coming-soon">
      <Image
        src={banner}
        alt="LameWire. Plugged in. Barely trying."
        priority
        sizes="(max-width: 768px) 100vw, 720px"
        className="coming-soon-banner"
      />
      <p className="coming-soon-label">Coming soon</p>
    </main>
  );
}
