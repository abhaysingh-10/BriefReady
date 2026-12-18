import { useCallback, useEffect, useRef, useState } from "react";
import { generateSummaryWithFallback } from "@/engine/aiClient";
import {
  buildBriefFallbackSummary,
  buildStructuredBriefFields,
  computeBriefSignature,
  computeRemovedBriefItems,
  type StructuredSummaryPayload,
} from "@/engine/briefSummary";
import type { BriefField, BriefFieldKey, Finding } from "@/engine/types";

export type SummaryStatus = "idle" | "generating" | "ready" | "fallback";
export type SummaryOrigin = "ai" | "fallback" | "manual";

export type SummarySyncContext = {
  fields: BriefField[];
  initialFields?: BriefField[];
  editedKeys?: ReadonlySet<BriefFieldKey>;
  findings?: Finding[];
  supportingContext?: string;
};

export type SummaryStateSnapshot = {
  summaryText: string;
  summaryStatus: SummaryStatus;
  summaryOrigin: SummaryOrigin;
  hasPendingBriefChanges: boolean;
};

export const SUMMARY_DEBOUNCE_MS = 700;

export function buildPayloadFromContext(context: SummarySyncContext): {
  payload: StructuredSummaryPayload;
  signature: string;
  fallbackText: string;
} {
  const structuredFields = buildStructuredBriefFields(context.fields, {
    findings: context.findings,
    editedKeys: context.editedKeys,
  });
  const removedItems = computeRemovedBriefItems(
    context.initialFields ?? [],
    context.fields
  );
  const payload: StructuredSummaryPayload = {
    fields: structuredFields,
    ...(context.supportingContext?.trim()
      ? { supportingContext: context.supportingContext.trim() }
      : {}),
    removedItems,
  };
  const signature = computeBriefSignature(structuredFields);
  const fallbackText = buildBriefFallbackSummary(structuredFields);
  return { payload, signature, fallbackText };
}

type SummaryFetchFn = (
  payload: StructuredSummaryPayload,
  signal?: AbortSignal
) => Promise<string | null>;

/**
 * Framework-agnostic state controller for BriefReady's dynamic Project Summary.
 * Guarantees:
 * - Current Brief fields are always the primary source of truth.
 * - Rapid edits are debounced and always send the latest Brief snapshot.
 * - Obsolete requests are aborted and version-checked so stale responses never overwrite newer ones.
 * - Previous valid summary remains visible during regeneration.
 * - Manual edits are never silently overwritten when Brief fields change.
 */
export function createSummarySyncController(options?: {
  debounceMs?: number;
  fetchSummary?: SummaryFetchFn;
  onStateChange?: (snapshot: SummaryStateSnapshot) => void;
}) {
  const debounceMs = options?.debounceMs ?? SUMMARY_DEBOUNCE_MS;
  const fetchSummary = options?.fetchSummary ?? generateSummaryWithFallback;

  let state: SummaryStateSnapshot = {
    summaryText: "",
    summaryStatus: "idle",
    summaryOrigin: "fallback",
    hasPendingBriefChanges: false,
  };

  let requestVersion = 0;
  let abortController: AbortController | null = null;
  let debounceTimer: ReturnType<typeof setTimeout> | null = null;
  let lastSyncedSignature: string | null = null;
  let latestContext: SummarySyncContext | null = null;

  const emit = () => {
    options?.onStateChange?.({ ...state });
  };

  const cancelPending = () => {
    if (debounceTimer !== null) {
      clearTimeout(debounceTimer);
      debounceTimer = null;
    }
    if (abortController) {
      abortController.abort();
      abortController = null;
    }
  };

  const executeGeneration = async (context: SummarySyncContext) => {
    cancelPending();
    const version = ++requestVersion;
    const controller = new AbortController();
    abortController = controller;

    const { payload, signature, fallbackText } = buildPayloadFromContext(context);
    lastSyncedSignature = signature;

    // Preserve previous valid summary text while generating
    state = {
      ...state,
      summaryStatus: "generating",
      hasPendingBriefChanges: false,
    };
    emit();

    const aiResult = await fetchSummary(payload, controller.signal);

    // Ignore stale or aborted responses (including if user started manual editing)
    if (
      controller.signal.aborted ||
      version !== requestVersion ||
      state.summaryOrigin === "manual"
    ) {
      return;
    }

    // Recompute fallback from the very latest context if available
    const currentFallback = latestContext
      ? buildPayloadFromContext(latestContext).fallbackText
      : fallbackText;

    if (aiResult !== null) {
      state = {
        summaryText: aiResult,
        summaryStatus: "ready",
        summaryOrigin: "ai",
        hasPendingBriefChanges: false,
      };
    } else {
      state = {
        summaryText: currentFallback,
        summaryStatus: "fallback",
        summaryOrigin: "fallback",
        hasPendingBriefChanges: false,
      };
    }
    emit();
  };

  return {
    getState: (): SummaryStateSnapshot => ({ ...state }),

    seedInitialSummary: async (context: SummarySyncContext) => {
      cancelPending();
      requestVersion++;
      latestContext = context;

      const { signature, fallbackText } = buildPayloadFromContext(context);
      lastSyncedSignature = signature;

      state = {
        summaryText: fallbackText,
        summaryStatus: "generating",
        summaryOrigin: "fallback",
        hasPendingBriefChanges: false,
      };
      emit();

      await executeGeneration(context);
    },

    syncWithBrief: (context: SummarySyncContext) => {
      latestContext = context;
      const { signature, fallbackText } = buildPayloadFromContext(context);

      // Avoid regenerating on tab switches or no-op updates
      if (signature === lastSyncedSignature) {
        return;
      }
      lastSyncedSignature = signature;

      // Never silently overwrite manual edits
      if (state.summaryOrigin === "manual") {
        state = {
          ...state,
          hasPendingBriefChanges: true,
        };
        emit();
        return;
      }

      if (debounceTimer !== null) {
        clearTimeout(debounceTimer);
      }

      // If currently in fallback mode without an active AI summary, update fallback smoothly while debouncing
      if (state.summaryStatus === "fallback" && state.summaryOrigin === "fallback") {
        state = {
          ...state,
          summaryText: fallbackText,
        };
        emit();
      }

      debounceTimer = setTimeout(() => {
        debounceTimer = null;
        if (latestContext) {
          void executeGeneration(latestContext);
        }
      }, debounceMs);
    },

    setManualSummaryText: (nextText: string) => {
      cancelPending();
      requestVersion++;
      state = {
        ...state,
        summaryText: nextText,
        summaryStatus: "ready",
        summaryOrigin: "manual",
        hasPendingBriefChanges: false,
      };
      emit();
    },

    regenerateNow: async (context?: SummarySyncContext) => {
      const target = context ?? latestContext;
      if (!target) return;
      latestContext = target;
      // Temporarily switch origin out of manual so executeGeneration can update state
      if (state.summaryOrigin === "manual") {
        state = {
          ...state,
          summaryOrigin: "fallback",
          hasPendingBriefChanges: false,
        };
      }
      await executeGeneration(target);
    },

    reset: () => {
      cancelPending();
      requestVersion++;
      lastSyncedSignature = null;
      latestContext = null;
      state = {
        summaryText: "",
        summaryStatus: "idle",
        summaryOrigin: "fallback",
        hasPendingBriefChanges: false,
      };
      emit();
    },

    dispose: () => {
      cancelPending();
      requestVersion++;
    },
  };
}

type UseSummaryResult = {
  summaryText: string;
  summaryStatus: SummaryStatus;
  summaryOrigin: SummaryOrigin;
  hasPendingBriefChanges: boolean;
  seedInitialSummary: (context: SummarySyncContext) => void;
  syncWithBrief: (context: SummarySyncContext) => void;
  setManualSummaryText: (text: string) => void;
  regenerateNow: (context?: SummarySyncContext) => void;
  resetSummary: () => void;
};

/**
 * React hook managing the dynamic, Brief-field-driven Project Summary.
 */
export function useSummary(): UseSummaryResult {
  const [snapshot, setSnapshot] = useState<SummaryStateSnapshot>({
    summaryText: "",
    summaryStatus: "idle",
    summaryOrigin: "fallback",
    hasPendingBriefChanges: false,
  });

  const controllerRef = useRef<ReturnType<typeof createSummarySyncController> | null>(
    null
  );

  if (!controllerRef.current) {
    controllerRef.current = createSummarySyncController({
      onStateChange: (next) => setSnapshot(next),
    });
  }

  useEffect(() => {
    const controller = controllerRef.current;
    return () => {
      controller?.dispose();
    };
  }, []);

  const seedInitialSummary = useCallback((context: SummarySyncContext) => {
    void controllerRef.current?.seedInitialSummary(context);
  }, []);

  const syncWithBrief = useCallback((context: SummarySyncContext) => {
    controllerRef.current?.syncWithBrief(context);
  }, []);

  const setManualSummaryText = useCallback((text: string) => {
    controllerRef.current?.setManualSummaryText(text);
  }, []);

  const regenerateNow = useCallback((context?: SummarySyncContext) => {
    void controllerRef.current?.regenerateNow(context);
  }, []);

  const resetSummary = useCallback(() => {
    controllerRef.current?.reset();
  }, []);

  return {
    summaryText: snapshot.summaryText,
    summaryStatus: snapshot.summaryStatus,
    summaryOrigin: snapshot.summaryOrigin,
    hasPendingBriefChanges: snapshot.hasPendingBriefChanges,
    seedInitialSummary,
    syncWithBrief,
    setManualSummaryText,
    regenerateNow,
    resetSummary,
  };
}
