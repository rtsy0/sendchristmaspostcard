"use server";

import { redirect } from "next/navigation";
import { webContext } from "@/server/http/web-context";
import { cancelOrder, createCheckout } from "@/server/orders/service";

export async function payFromReview(form: FormData) {
  const ref = String(form.get("ref") ?? "");
  let checkoutUrl: string;
  try {
    ({ checkoutUrl } = await createCheckout(ref, await webContext("checkout")));
  } catch {
    redirect(`/o/${encodeURIComponent(ref)}?checkout=unavailable`);
  }
  redirect(checkoutUrl);
}

export async function cancelFromReview(form: FormData) {
  const ref = String(form.get("ref") ?? "");
  if (form.get("confirm") !== "yes") redirect(`/o/${encodeURIComponent(ref)}?cancel=confirmation`);
  try {
    await cancelOrder(ref, await webContext("checkout"));
  } catch {
    redirect(`/o/${encodeURIComponent(ref)}?cancel=unavailable`);
  }
  redirect(`/o/${encodeURIComponent(ref)}`);
}
