/**
 * Private blob storage (Vercel Blob, private store, token PRIVATE_READ_WRITE_TOKEN).
 * Keys are internal pathnames `{mode}/{kind}/{32 hex}.{ext}`; there are no public URLs.
 * Serve content through our own routes (e.g. /api/v1/uploads/{id}/preview).
 */
import { budgetSignal } from "@/server/http/deadline";
import { randomBytes } from "node:crypto";
import { del, get, put } from "@vercel/blob";
import type { Mode } from "@/core/constants";
import type { BlobStore } from "@/server/contracts";

const KEY_RE = /^(test|live)(\/[A-Za-z0-9_-]+)+\.[a-z0-9]{1,8}$/;

export function assertValidKey(key: string): void {
  if (!KEY_RE.test(key)) throw new Error("Invalid blob key");
}

/** `{mode}/{kind}/{128-bit random hex}.{ext}` */
export function newBlobKey(mode: Mode, kind: string, ext: string): string {
  const key = `${mode}/${kind}/${randomBytes(16).toString("hex")}.${ext}`;
  assertValidKey(key);
  return key;
}

function token(): string {
  const t = process.env.PRIVATE_READ_WRITE_TOKEN;
  if (!t) throw new Error("PRIVATE_READ_WRITE_TOKEN is not configured");
  return t;
}

async function readAll(stream: ReadableStream<Uint8Array>): Promise<Buffer> {
  const chunks: Buffer[] = [];
  const reader = stream.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(Buffer.from(value));
  }
  return Buffer.concat(chunks);
}

export const blobStore: BlobStore = {
  async putPrivate(key, data, contentType) {
    assertValidKey(key);
    const res = await put(key, data, {
      access: "private",
      token: token(),
      abortSignal: budgetSignal(),
      contentType,
      addRandomSuffix: false,
      allowOverwrite: true, // keys are server-generated & random; lets a timed-out put be retried
    });
    return { key: res.pathname };
  },

  async getPrivate(key) {
    assertValidKey(key);
    const res = await get(key, { access: "private", token: token(), useCache: false, abortSignal: budgetSignal() });
    if (!res || res.statusCode !== 200) return null;
    return { data: await readAll(res.stream), contentType: res.blob.contentType };
  },

  async deletePrivate(keys) {
    if (keys.length === 0) return;
    keys.forEach(assertValidKey);
    await del(keys, { token: token(), abortSignal: budgetSignal() });
  },
};

/** In-memory BlobStore for tests and local development. */
export function createMemoryBlobStore(): BlobStore & { size(): number } {
  const m = new Map<string, { data: Buffer; contentType: string }>();
  return {
    async putPrivate(key, data, contentType) {
      assertValidKey(key);
      m.set(key, { data: Buffer.from(data), contentType });
      return { key };
    },
    async getPrivate(key) {
      assertValidKey(key);
      const v = m.get(key);
      return v ? { data: Buffer.from(v.data), contentType: v.contentType } : null;
    },
    async deletePrivate(keys) {
      keys.forEach((k) => m.delete(k));
    },
    size: () => m.size,
  };
}
