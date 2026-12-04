"use server";

import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { adminDecide, submitOrder } from "@/server/orders/service";
import { isAdmin } from "@/server/security/admin";

export async function applyAdminDecision(form: FormData) {
  if (!isAdmin(await headers())) notFound();
  const ref = String(form.get("ref") ?? "");
  const decision = form.get("decision");
  try {
    if (decision === "approve" || decision === "reject") await adminDecide(ref, decision);
    else if (decision === "retry") await submitOrder(ref);
    else return;
  } catch {
    redirect("/admin?error=action");
  }
  redirect("/admin");
}
