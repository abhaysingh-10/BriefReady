import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { analyze, buildBrief, updateBriefFieldValue } from "@/engine/index";
import type { BriefField, BriefFieldKey } from "@/engine/types";
import {
  createSummarySyncController,
  SUMMARY_DEBOUNCE_MS,
  type SummaryStateSnapshot,
} from "../useSummary";

function deferred<T>() {
  let resolve!: (val: T) => void;
  let reject!: (err: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe("useSummary / createSummarySyncController", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("seeds dynamic fallback immediately, preserves it during generation, and updates on AI completion", async () => {
    const req = deferred<string | null>();
    const snapshots: SummaryStateSnapshot[] = [];

    const controller = createSummarySyncController({
      fetchSummary: () => req.promise,
      onStateChange: (s) => snapshots.push(s),
    });

    const res = analyze("Need a 5 page bakery website with contact form. Budget is ₹20,000.");
    const fields = buildBrief(res.findings);

    const seedPromise = controller.seedInitialSummary({
      fields,
      initialFields: fields,
      findings: res.findings,
    });

    // Fallback is immediately visible while generating (not wiped to empty string)
    const duringGen = controller.getState();
    expect(duringGen.summaryStatus).toBe("generating");
    expect(duringGen.summaryText).toContain("5-page");
    expect(duringGen.summaryText).toContain("₹20,000");

    req.resolve("The project involves developing a 5-page bakery website with a contact form on a ₹20,000 budget.");
    await seedPromise;

    const afterGen = controller.getState();
    expect(afterGen.summaryStatus).toBe("ready");
    expect(afterGen.summaryOrigin).toBe("ai");
    expect(afterGen.summaryText).toContain("bakery website");
  });

  it("debounces rapid edits and sends only the latest Brief state", async () => {
    const fetchMock = vi.fn().mockResolvedValue("Updated summary for 12-page website and ₹45,000.");
    const controller = createSummarySyncController({
      fetchSummary: fetchMock,
    });

    const res = analyze("Need a 5 page website with contact form.");
    const initial = buildBrief(res.findings);

    await controller.seedInitialSummary({ fields: initial, initialFields: initial });
    fetchMock.mockClear();

    const editedKeys = new Set<BriefFieldKey>(["scope", "budget"]);
    const edit1 = initial.map((f) =>
      f.key === "scope" ? updateBriefFieldValue(f, "8 pages") : f
    );
    const edit2 = edit1.map((f) =>
      f.key === "scope" ? updateBriefFieldValue(f, "12 pages") : f
    );
    const edit3 = edit2.map((f) =>
      f.key === "budget" ? updateBriefFieldValue(f, "₹45,000") : f
    );

    controller.syncWithBrief({ fields: edit1, initialFields: initial, editedKeys });
    vi.advanceTimersByTime(300);
    controller.syncWithBrief({ fields: edit2, initialFields: initial, editedKeys });
    vi.advanceTimersByTime(300);
    controller.syncWithBrief({ fields: edit3, initialFields: initial, editedKeys });

    // Not fired yet before debounce window completes
    expect(fetchMock).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(SUMMARY_DEBOUNCE_MS);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const sentPayload = fetchMock.mock.calls[0][0];
    const sentScope = sentPayload.fields.find((f: BriefField) => f.key === "scope");
    const sentBudget = sentPayload.fields.find((f: BriefField) => f.key === "budget");
    expect(sentScope.value).toBe("12 pages");
    expect(sentBudget.value).toBe("₹45,000");
    expect(sentBudget.isConfirmed).toBe(true);
  });

  it("does not trigger regeneration on no-op syncs (e.g. tab switching)", async () => {
    const fetchMock = vi.fn().mockResolvedValue("The project involves a 5-page website.");
    const controller = createSummarySyncController({
      fetchSummary: fetchMock,
    });

    const fields = buildBrief(analyze("Need a 5 page website.").findings);
    await controller.seedInitialSummary({ fields, initialFields: fields });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Identical state (or whitespace-only variance) should not trigger another API call
    controller.syncWithBrief({
      fields: fields.map((f) => ({ ...f })),
      initialFields: fields,
    });
    await vi.advanceTimersByTimeAsync(SUMMARY_DEBOUNCE_MS + 100);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("prevents stale / out-of-order API responses from overwriting newer summaries", async () => {
    const req1 = deferred<string | null>();
    const req2 = deferred<string | null>();
    let callCount = 0;

    const controller = createSummarySyncController({
      fetchSummary: () => {
        callCount++;
        return callCount === 1 ? req1.promise : req2.promise;
      },
    });

    const fields1 = buildBrief(analyze("Need a 5 page website.").findings);
    const seed1 = controller.seedInitialSummary({ fields: fields1, initialFields: fields1 });

    // User immediately triggers a newer regeneration with updated fields before req1 finishes
    const fields2 = fields1.map((f) =>
      f.key === "scope" ? updateBriefFieldValue(f, "10 pages") : f
    );
    const regen2 = controller.regenerateNow({ fields: fields2, initialFields: fields1 });

    // Newer request resolves FIRST
    req2.resolve("Newer summary: 10-page website.");
    await regen2;
    expect(controller.getState().summaryText).toBe("Newer summary: 10-page website.");

    // Older stale request resolves LATER (even ignoring AbortSignal)
    req1.resolve("Stale summary: 5-page website.");
    await seed1;

    // Must still keep the newer summary!
    expect(controller.getState().summaryText).toBe("Newer summary: 10-page website.");
  });

  it("preserves manual edits across Brief field changes and supports explicit regeneration", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce("Initial AI summary for website.")
      .mockResolvedValueOnce("Regenerated AI summary with ₹30,000 budget.");

    const controller = createSummarySyncController({
      fetchSummary: fetchMock,
    });

    const initial = buildBrief(analyze("Need a 5 page website.").findings);
    await controller.seedInitialSummary({ fields: initial, initialFields: initial });

    // User manually edits summary
    controller.setManualSummaryText("Custom client-approved overview.");
    expect(controller.getState().summaryOrigin).toBe("manual");
    expect(controller.getState().hasPendingBriefChanges).toBe(false);

    // User edits a Brief field while summary is manually edited
    const updated = initial.map((f) =>
      f.key === "budget" ? updateBriefFieldValue(f, "₹30,000") : f
    );
    controller.syncWithBrief({
      fields: updated,
      initialFields: initial,
      editedKeys: new Set<BriefFieldKey>(["budget"]),
    });

    await vi.advanceTimersByTimeAsync(SUMMARY_DEBOUNCE_MS + 100);

    // Manual text MUST be preserved and AI must NOT overwrite it automatically
    expect(controller.getState().summaryText).toBe("Custom client-approved overview.");
    expect(controller.getState().summaryOrigin).toBe("manual");
    expect(controller.getState().hasPendingBriefChanges).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Explicit regeneration uses latest Brief state
    await controller.regenerateNow({ fields: updated, initialFields: initial });
    expect(controller.getState().summaryText).toBe(
      "Regenerated AI summary with ₹30,000 budget."
    );
    expect(controller.getState().summaryOrigin).toBe("ai");
    expect(controller.getState().hasPendingBriefChanges).toBe(false);
  });

  it("falls back dynamically to latest edited Brief fields when API fails", async () => {
    const fetchMock = vi.fn().mockResolvedValue(null);
    const controller = createSummarySyncController({
      fetchSummary: fetchMock,
    });

    const initial = buildBrief(analyze("Need a website with contact form.").findings);
    await controller.seedInitialSummary({ fields: initial, initialFields: initial });
    expect(controller.getState().summaryStatus).toBe("fallback");
    expect(controller.getState().summaryOrigin).toBe("fallback");

    // Edit budget & scope while offline/API down
    const updated = initial.map((f) => {
      if (f.key === "scope") return updateBriefFieldValue(f, "7 pages");
      if (f.key === "budget") return updateBriefFieldValue(f, "₹35,000");
      return f;
    });

    controller.syncWithBrief({
      fields: updated,
      initialFields: initial,
      editedKeys: new Set<BriefFieldKey>(["scope", "budget"]),
    });
    await vi.advanceTimersByTimeAsync(SUMMARY_DEBOUNCE_MS + 50);

    const state = controller.getState();
    expect(state.summaryStatus).toBe("fallback");
    expect(state.summaryOrigin).toBe("fallback");
    expect(state.summaryText).toContain("7-page");
    expect(state.summaryText).toContain("₹35,000");
  });
});
