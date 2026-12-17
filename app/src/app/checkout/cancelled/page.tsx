import Link from "next/link";

export default function CancelledPage() {
  return (
    <main className="store">
      <h1>Checkout cancelled</h1>
      <p>You were not charged. The file is still locked.</p>
      <Link className="store-back" href="/">
        Back to the catalog
      </Link>
    </main>
  );
}
