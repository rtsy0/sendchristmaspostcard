"use server";

import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { adminDecide, adminRecover, submitOrder } from "@/server/orders/service";
import { isAdmin } from "@/server/security/admin";

export async function applyAdminDecision(form: FormData) {
  if (!isAdmin(await headers())) notFound();
  const ref = String(form.get("ref") ?? "");
  const decision = form.get("decision");
  const index = String(form.get("index") ?? "");
  try {
    if (decision === "approve" || decision === "reject") await adminDecide(ref, decision);
    else if ((decision === "retry" || decision === "refund") && /^\d{1,2}$/.test(index)) {
      await adminRecover(ref, Number(index), decision, form.get("confirmed-unsent") === "yes");
    } else if (decision === "retry" && !index) await submitOrder(ref);
    else return;
  } catch {
    redirect("/admin?error=action");
  }
  redirect("/admin");
}
