"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { LIMITS } from "@/core/constants";
import { ModeSchema } from "@/core/schemas";
import { testModeAllowed } from "@/core/test-mode";
import { AppError } from "@/server/contracts";
import { webContext } from "@/server/http/web-context";
import { CHECKOUT_RETURN_PATH, checkoutReturnCookie } from "@/server/orders/checkout-return";
import { ensureModeAvailable } from "@/server/payments/stripe";
import { prepareOrder } from "@/server/orders/service";
import { createUpload } from "@/server/uploads/service";

export type CreateState = { error?: string; field?: string };
const addressFields = ["name", "line1", "line2", "city", "postalCode", "state", "country"] as const;

export async function prepareFromForm(_previous: CreateState, form: FormData): Promise<CreateState> {
  function value(name: string) {
    const entry = form.get(name);
    return typeof entry === "string" && entry.trim() ? entry : undefined;
  }
  let ref: string;
  try {
    const parsedMode = ModeSchema.safeParse(value("mode"));
    if (!testModeAllowed(process.env.VERCEL_ENV) && parsedMode.data !== "live") {
      return { error: "Please reload the order form and try again.", field: "mode" };
    }
    if (!parsedMode.success) return { error: "Choose an order mode.", field: "mode" };
    const mode = parsedMode.data;
    ensureModeAvailable(mode);
    const idempotencyKey = value("idempotencyKey");
    const context = await webContext("prepare", idempotencyKey);
    const greetingLang = value("greetingLang");
    let front: Record<string, unknown> = { type: "design", designId: value("designId"), greetingLang };
    if (value("frontType") === "photo") {
      let uploadId = value("photoUploadId");
      if (!uploadId) {
        const photo = form.get("photo");
        if (!(photo instanceof File) || !photo.size) return { error: "Choose a photo for the front.", field: "photo" };
        if (photo.size > LIMITS.maxUploadBytes) return { error: "The photo exceeds the size limit.", field: "photo" };
        const uploadContext = await webContext("upload");
        const uploaded = await createUpload({ mode, source: { type: "base64", data: Buffer.from(await photo.arrayBuffer()).toString("base64") } }, uploadContext);
        uploadId = uploaded.uploadId;
      }
      // A plain photo unless a frame template is chosen. The caption is opt-in: the design greeting select is ignored here.
      const frameDesignId = value("frameDesignId");
      const caption = value("photoGreeting") ? value("photoGreetingLang") : undefined;
      front = {
        type: "photo", uploadId, fit: frameDesignId ? "frame" : value("photoFit") === "full" ? "full" : "cover",
        ...(frameDesignId && { frameDesignId }), ...(caption && { greetingLang: caption }),
      };
    }
    const recipients = Array.from({ length: LIMITS.maxRecipients }, (_, index) => {
      const address = Object.fromEntries(addressFields.map((field) => [field, value(`recipient.${index}.${field}`)]));
      return { address, message: value(`recipient.${index}.message`) };
    }).filter(({ address, message }, index) => index === 0 || message || Object.values(address).some(Boolean));
    const prepared = await prepareOrder({
      mode, buyerEmail: value("buyerEmail"),
      card: { front, orientation: value("orientation"), message: value("message"), from: value("from"), font: value("font") },
      recipients,
    }, context);
    ref = prepared.order.ref;
    (await cookies()).set(checkoutReturnCookie(ref), "1", {
      httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production",
      path: CHECKOUT_RETURN_PATH, maxAge: LIMITS.unpaidOrderTtlHours * 3600,
    });
  } catch (error) {
    if (error instanceof AppError) return { error: error.message, field: error.opts.field };
    return { error: "We couldn't prepare your postcards right now. Please try again." };
  }
  redirect(`/o/${ref}`);
}
