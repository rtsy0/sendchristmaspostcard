import { servePrintFile } from "@/server/fulfillment/print-files";
import { blobStore } from "@/server/storage/blob";

export const maxDuration = 60;

/** A card's print file for the print partner, behind a signed, expiring URL. See src/server/fulfillment/print-files.ts. */
export async function GET(_request: Request, { params }: RouteContext<"/api/fulfilment/files/[token]/[file]">) {
  const { token, file } = await params;
  return servePrintFile(token, file, {
    secret: process.env.PRINT_FILE_URL_SECRET,
    readBlob: async (key) => (await blobStore.getPrivate(key))?.data ?? null,
  });
}
