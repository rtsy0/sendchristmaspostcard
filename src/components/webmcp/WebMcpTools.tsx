"use client";

import { useEffect } from "react";
import { z } from "zod";
import { listedToolNames, parseToolInput, TOOL_SPECS } from "@/agent/tool-specs";
import { publicError } from "@/core/input-errors";

type ModelContext = {
  registerTool(tool: {
    name: string;
    description: string;
    inputSchema: object;
    annotations: object;
    execute(input: unknown, context?: { signal?: AbortSignal }): Promise<unknown>;
  }, options?: { signal: AbortSignal }): unknown;
  unregisterTool?(name: string): void;
};

/** pay_with_mpp is MCP and REST only: a browser tool call cannot carry the Payment credential it needs. */
const WEB_TOOL_NAMES = listedToolNames(false);

export function WebMcpTools() {
  useEffect(() => {
    const model = (document as Document & { modelContext?: ModelContext }).modelContext
      ?? (navigator as Navigator & { modelContext?: ModelContext }).modelContext;
    if (!model) return;
    const registration = new AbortController();
    const registered: string[] = [];
    for (const name of WEB_TOOL_NAMES) {
      const spec = TOOL_SPECS[name];
      try {
        const pending = model.registerTool({
          name,
          description: spec.description,
          inputSchema: z.toJSONSchema(spec.inputSchema, { io: "input" }),
          annotations: {
            ...spec.annotations,
            consequentialHint: name === "prepare_postcard" || name === "cancel_order",
            untrustedContentHint: name === "get_order_status",
          },
          async execute(input, context) {
            let payload;
            try {
              payload = { ...parseToolInput(name, input) };
            } catch (error) {
              const { details: structuredContent } = publicError(error);
              return { isError: true, structuredContent, content: [{ type: "text", text: JSON.stringify(structuredContent) }] };
            }
            const ref = typeof payload.ref === "string" ? payload.ref : "";
            const key = typeof payload.idempotencyKey === "string" ? payload.idempotencyKey : undefined;
            delete payload.ref;
            delete payload.idempotencyKey;
            const response = await fetch(spec.path.replace("{ref}", encodeURIComponent(ref)), {
              method: spec.method,
              signal: context?.signal,
              headers: spec.method === "POST" ? { "Content-Type": "application/json", "Idempotency-Key": key ?? crypto.randomUUID() } : undefined,
              body: spec.method === "POST" ? JSON.stringify(payload) : undefined,
            });
            const structuredContent = await response.json();
            return { structuredContent, content: [{ type: "text", text: JSON.stringify(structuredContent) }], isError: !response.ok };
          },
        }, { signal: registration.signal });
        registered.push(name);
        void Promise.resolve(pending).catch(() => undefined);
      } catch {
        // WebMCP is an optional browser surface.
      }
    }
    return () => {
      registration.abort();
      for (const name of registered) model.unregisterTool?.(name);
    };
  }, []);
  return null;
}
