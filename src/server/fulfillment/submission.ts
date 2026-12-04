import type { Mode } from "@/core/constants";
import type { FulfilmentOrder, FulfilmentProvider, ProviderItemStatus } from "@/server/contracts";

type SubmissionReference = { mode: Mode; ref: string; index: number; dispatchedAt: Date; now: Date };

export interface OrderFulfilmentProvider extends FulfilmentProvider {
  /** Adapters with this capability call beforeDispatch immediately before creating a mailpiece. */
  tracksDispatch?: true;
  submit(order: FulfilmentOrder, beforeDispatch?: (index: number) => Promise<void>): Promise<ProviderItemStatus[]>;
  /** Null means confirmed absent. Undefined means the result is inconclusive. */
  lookupSubmission?(reference: SubmissionReference): Promise<ProviderItemStatus | null | undefined>;
}

export interface TrackedFulfilmentProvider extends OrderFulfilmentProvider {
  tracksDispatch: true;
  lookupSubmission(reference: SubmissionReference): Promise<ProviderItemStatus | null | undefined>;
}
