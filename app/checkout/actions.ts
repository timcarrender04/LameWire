"use server";

import { redirect } from "next/navigation";
import { createCheckout } from "@/lib/checkout";
import { requestOrigin } from "@/lib/origin";
import { getStripe } from "@/lib/stripe";

export async function startCheckout(formData: FormData) {
  const fileId = String(formData.get("fileId") ?? "");
  const requestKey = String(formData.get("requestKey") ?? "");
  let url: string;
  try {
    const origin = await requestOrigin();
    url = (
      await createCheckout({
        fileId,
        requestKey,
        origin,
        stripe: getStripe(),
      })
    ).url;
  } catch (error) {
    console.error(
      "Checkout failed:",
      error instanceof Error ? error.message : "unknown error",
    );
    redirect("/?error=checkout");
  }
  redirect(url);
}
