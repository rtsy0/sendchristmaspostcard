import { AppError } from "@/server/contracts";
import { getCheckoutLink } from "@/server/orders/service";

const headers = {
  "Cache-Control": "no-store",
  "Content-Type": "text/html; charset=utf-8",
  "Referrer-Policy": "no-referrer",
  "X-Robots-Tag": "noindex, nofollow",
};

function unavailable(status: number) {
  return new Response(`<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Checkout link unavailable</title>
<main>
  <h1>Checkout link unavailable</h1>
  <p>If you still need to pay, ask the person or agent who prepared the postcard for a new link.</p>
</main>
</html>`, { status, headers });
}

export async function GET(_request: Request, { params }: RouteContext<"/checkout/[token]">) {
  const { token } = await params;
  try {
    const checkout = await getCheckoutLink(token);
    if (checkout.kind === "redirect") return new Response(null, { status: 303, headers: { ...headers, Location: checkout.url } });
    return unavailable(checkout.kind === "missing" ? 404 : 410);
  } catch (error) {
    if (error instanceof AppError) return unavailable(error.code === "live_mode_unavailable" ? 410 : 503);
    throw error;
  }
}
