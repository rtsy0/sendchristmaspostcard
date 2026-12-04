import { randomUUID } from "node:crypto";
import { headers } from "next/headers";
import { connection } from "next/server";
import { Container } from "@/components/Container";
import { PageHeader } from "@/components/PageHeader";
import { FEATURED_DESIGN_ID } from "@/content/designs";
import { LANGS, type Currency } from "@/core/constants";
import { COUNTRY_NAMES, assertShippable } from "@/core/countries";
import { LangSchema } from "@/core/schemas";
import { designs } from "@/designs/registry";
import { nativeLanguageName } from "@/lib/display";
import { pageMetadata } from "@/lib/site";
import { CreateForm } from "./CreateForm";

export const metadata = pageMetadata({ title: "Create a Christmas postcard", description: "Choose a design or upload a photo, then review the card before checkout.", path: "/create" });
export const instant = false;

const countries = Object.entries(COUNTRY_NAMES).filter(([id]) => {
  try { assertShippable(id); return true; } catch { return false; }
}).map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name, "en"));
const options = designs.map(({ id, name, description, kind }) => ({ id, name, description, kind }));
const territories: Record<string, Currency> = { US: "USD", GB: "GBP", PL: "PLN", CH: "CHF", CZ: "CZK", DK: "DKK", SE: "SEK" };
const languages = LANGS.map((id) => ({ id, name: nativeLanguageName(id) }));

export default async function CreatePage({ searchParams }: PageProps<"/create">) {
  await connection();
  const [query, request] = await Promise.all([searchParams, headers()]);
  const language = LangSchema.safeParse(query.lang);
  const design = options.find(({ id, kind }) => id === query.design && kind === "design")?.id ?? FEATURED_DESIGN_ID;
  const territory = request.get("x-vercel-ip-country") ?? request.get("accept-language")?.split(",")[0].split(";")[0].split("-")[1] ?? "";
  const liveEnabled = process.env.LIVE_MODE_ENABLED === "true" && Boolean(process.env.STRIPE_LIVE_SECRET_KEY && process.env.PRINTONE_LIVE_API_KEY);
  return (
    <>
      <PageHeader title="Create a Christmas postcard" lead="Choose the front, write your message, and add your recipients. You can review both sides before checkout." />
      <Container width="wide">
        <CreateForm designs={options.filter(({ kind }) => kind === "design")} frames={options.filter(({ kind }) => kind === "frame")}
          countries={countries} languages={languages} design={design} language={language.success ? language.data : "en"}
          currency={territories[territory.toUpperCase()] ?? "EUR"} liveEnabled={liveEnabled} idempotencyKey={randomUUID()} />
      </Container>
    </>
  );
}
