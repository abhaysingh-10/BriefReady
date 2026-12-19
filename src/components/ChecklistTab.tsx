import { useRef, useState, type FormEvent } from "react";
import { formatChecklistForCopy } from "@/engine/generators";
import type { ChecklistItem } from "@/engine/types";
import { cn } from "@/lib/utils";
import { CopyButton } from "./CopyButton";

function isChecklistPlaceholderText(text: string): boolean {
  return /^to be confirmed(?:\s|$|-->|:)/i.test(text.trim());
}

type ChecklistTabProps = {
  items: ChecklistItem[];
  onToggleItem: (id: string) => void;
  onUpdateItemText: (id: string, text: string) => void;
  onAddItem: (text: string) => void;
  onDeleteItem: (id: string) => void;
};

export function ChecklistTab({
  items,
  onToggleItem,
  onUpdateItemText,
  onAddItem,
  onDeleteItem,
}: ChecklistTabProps) {
  const [newItemText, setNewItemText] = useState("");
  const [focusedItemId, setFocusedItemId] = useState<string | null>(null);
  const defaultPlaceholderByIdRef = useRef<Map<string, string>>(new Map());

  const handleAdd = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = newItemText.trim();
    if (!trimmed) return;
    onAddItem(trimmed);
    setNewItemText("");
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-[#5A3E46]">
          Confirmed details are auto-ticked; untick, edit, add, or remove any item.
        </p>
        <CopyButton
          label="Copy checklist"
          disabled={items.length === 0}
          getText={() => formatChecklistForCopy(items)}
        />
      </div>

      <div className="divide-y divide-[#DDAEAD]/55 rounded-xl border border-[#DDAEAD] bg-white">
        {items.length === 0 ? (
          <p className="px-4 py-8 text-center text-xs text-[#5A3E46]">
            No checklist items yet. Add one below.
          </p>
        ) : (
          items.map((item) => {
            const isPlaceholder = isChecklistPlaceholderText(item.text);
            const isFocused = focusedItemId === item.id;
            const inputValue = isPlaceholder ? "" : item.text;
            const placeholderText = isFocused
              ? ""
              : isPlaceholder
                ? item.text
                : "Enter checklist item...";

            return (
              <div key={item.id} className="flex items-center gap-3 px-4 py-2.5">
                <input
                  type="checkbox"
                  id={`chk-${item.id}`}
                  checked={item.checked}
                  onChange={() => onToggleItem(item.id)}
                  aria-label={
                    item.isConfirmed
                      ? `Toggle confirmed item "${item.text}"`
                      : `Mark "${item.text}" complete`
                  }
                  className="h-4 w-4 shrink-0 rounded border-[#A65F70] accent-[#713B4B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#713B4B]"
                />

                <input
                  type="text"
                  value={inputValue}
                  placeholder={placeholderText}
                  aria-label="Checklist item text"
                  onFocus={() => {
                    setFocusedItemId(item.id);
                    if (isPlaceholder) {
                      defaultPlaceholderByIdRef.current.set(item.id, item.text);
                    }
                  }}
                  onChange={(e) => onUpdateItemText(item.id, e.target.value)}
                  onBlur={() => {
                    setFocusedItemId((prev) => (prev === item.id ? null : prev));
                    if (item.text.trim() === "") {
                      const cached = defaultPlaceholderByIdRef.current.get(item.id);
                      if (cached) {
                        onUpdateItemText(item.id, cached);
                      }
                    }
                  }}
                  className={cn(
                    "flex-1 min-w-0 rounded-lg border border-[#E3B459]/75 bg-[#FFF8E6] px-2.5 py-1.5 text-sm transition-colors",
                    "placeholder:opacity-100 focus:placeholder:text-transparent",
                    "hover:bg-[#FFF1D2] hover:border-[#C99238] focus:bg-white focus:border-[#713B4B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#713B4B]/20",
                    item.checked
                      ? "placeholder:line-through placeholder:text-[#8E7078]"
                      : "placeholder:text-[#5A3E46]",
                    item.isConfirmed
                      ? item.checked
                        ? "text-[#221216] font-semibold"
                        : "text-[#5A3E46]"
                      : item.checked
                        ? "line-through text-[#8E7078]"
                        : "text-[#221216]"
                  )}
                />

                {item.isConfirmed && (
                  <span className="hidden sm:inline-flex shrink-0 rounded border border-[#A7CBB2] bg-[#E6F1E9] px-1.5 py-0.5 text-[10px] font-semibold text-[#1D472B]">
                    Confirmed
                  </span>
                )}

                <button
                  type="button"
                  onClick={() => onDeleteItem(item.id)}
                  aria-label={`Remove "${item.text}"`}
                  className="rounded px-2 py-1 text-xs font-semibold text-[#713B4B] hover:bg-[#F7EEE5] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#713B4B]"
                >
                  Remove
                </button>
              </div>
            );
          })
        )}
      </div>

      <form onSubmit={handleAdd} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
        <label htmlFor="add-checklist-item" className="sr-only">
          Add checklist item
        </label>
        <input
          id="add-checklist-item"
          type="text"
          value={newItemText}
          onChange={(e) => setNewItemText(e.target.value)}
          placeholder="Add a deliverable or follow-up item..."
          className="flex-1 min-w-0 rounded-lg border border-[#DDAEAD] bg-white px-3.5 py-2.5 text-sm text-[#221216] placeholder:text-[#8E7078] focus:border-[#713B4B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#713B4B]/20"
        />
        <button
          type="submit"
          disabled={!newItemText.trim()}
          className="w-full sm:w-auto rounded-lg bg-[#713B4B] px-5 py-2.5 text-xs font-semibold text-[#FAF8F6] hover:bg-[#5B2D3B] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#713B4B]"
        >
          Add
        </button>
      </form>
    </div>
  );
}
