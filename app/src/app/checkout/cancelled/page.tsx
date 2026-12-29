import { redirect } from "next/navigation";

export default function CancelledPage() {
  // Existing Stripe sessions can still carry the previous cancel URL.
  redirect("/queue?cancelled=true");
}
