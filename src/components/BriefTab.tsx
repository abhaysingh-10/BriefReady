import { useLayoutEffect, useRef, useState } from "react";
import { AlertCircle } from "lucide-react";
import type {
  BriefField,
  BriefFieldKey,
  Finding,
} from "@/engine/types";
import { getFieldUnclearNote } from "@/lib/briefNotes";
import { cn } from "@/lib/utils";

type AutoResizeFieldProps = {
  id: string;
  value: string;
  title?: string;
  placeholder: string;
  hidden: boolean;
  className: string;
  onFocus: () => void;
  onChange: (value: string) => void;
  onBlur: () => void;
};

function AutoResizeField({
  id,
  value,
  title,
  placeholder,
  hidden,
  className,
  onFocus,
  onChange,
  onBlur,
}: AutoResizeFieldProps) {
  const ref = useRef<HTMLTextAreaElement | null>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || hidden) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [value, hidden]);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || hidden || typeof ResizeObserver === "undefined") return;
    let lastWidth = el.clientWidth;
    const ro = new ResizeObserver(() => {
      const nextWidth = el.clientWidth;
      if (nextWidth === lastWidth) return;
      lastWidth = nextWidth;
      el.style.height = "auto";
      el.style.height = `${el.scrollHeight}px`;
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [hidden]);

  return (
    <textarea
      ref={ref}
      id={id}
      rows={1}
      value={value}
      title={title}
      placeholder={placeholder}
      onFocus={onFocus}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter" && !e.shiftKey) {
          e.preventDefault();
          e.currentTarget.blur();
        }
      }}
      onBlur={onBlur}
      className={cn(
        "block resize-none overflow-hidden whitespace-pre-wrap break-words leading-snug",
        className,
        hidden && "sr-only"
      )}
    />
  );
}

type BriefTabProps = {
  fields: BriefField[];
  findings?: Finding[];
  editedKeys?: ReadonlySet<BriefFieldKey>;
  onUpdateField: (key: BriefField["key"], nextValue: string) => void;
};

export function BriefTab({
  fields,
  findings = [],
  editedKeys,
  onUpdateField,
}: BriefTabProps) {
  const [focusedKey, setFocusedKey] = useState<BriefFieldKey | null>(null);

  return (
    <div className="space-y-4">
      <p className="text-xs text-[#5A3E46]">
        Built only from Confirmed statements. Unresolved fields stay{" "}
        <span className="font-mono font-medium text-[#713B4B] bg-[#F7EEE5] border border-[#DDAEAD] px-1.5 py-0.5 rounded">
          To be confirmed
        </span>{" "}
        until verified.
      </p>

      <div className="divide-y divide-[#DDAEAD]/55 rounded-xl border border-[#DDAEAD] bg-white">
        {fields.map((field) => {
          const isPlaceholder =
            field.value.trim().toLowerCase() === "to be confirmed";
          const isUnresolved = isPlaceholder || field.value.trim() === "";
          const inputValue = isPlaceholder ? "" : field.value;
          const isFocused = focusedKey === field.key;
          const isEdited = Boolean(editedKeys?.has(field.key));
          const unclearNote = getFieldUnclearNote(field, findings, isEdited);
          const showYellowInBox = Boolean(unclearNote && !isFocused);
          const hideEditor = isUnresolved && !isFocused;

          return (
            <div
              key={field.key}
              className="grid gap-1.5 px-4 py-3 sm:grid-cols-[150px_1fr] sm:items-start sm:gap-4"
            >
              <label
                htmlFor={`brief-field-${field.key}`}
                className="pt-2 text-xs font-semibold text-[#5A3E46]"
              >
                {field.label}
              </label>

              <div className="min-w-0">
                <label
                  htmlFor={`brief-field-${field.key}`}
                  className={cn(
                    "relative flex flex-col gap-1.5 rounded-lg border border-[#DDAEAD]/70 bg-[#F7EEE5]/35 px-3 py-2 transition-colors cursor-text",
                    "hover:border-[#A65F70] focus-within:border-[#713B4B] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#713B4B]/20"
                  )}
                >
                  {hideEditor && (
                    <div className="flex min-w-0 items-start gap-2 text-sm italic leading-snug">
                      {showYellowInBox && (
                        <AlertCircle
                          className="mt-0.5 h-4 w-4 shrink-0 text-[#EAB308]"
                          aria-hidden="true"
                        />
                      )}
                      <span
                        className={cn(
                          "min-w-0 flex-1 whitespace-normal break-words",
                          showYellowInBox ? "text-[#6B4214]" : "text-[#713B4B]"
                        )}
                      >
                        {showYellowInBox ? unclearNote : "To be confirmed"}
                      </span>
                    </div>
                  )}

                  <AutoResizeField
                    id={`brief-field-${field.key}`}
                    value={inputValue}
                    title={showYellowInBox ? unclearNote ?? undefined : undefined}
                    placeholder={isFocused ? "" : "To be confirmed"}
                    hidden={hideEditor}
                    onFocus={() => setFocusedKey(field.key)}
                    onChange={(val) => onUpdateField(field.key, val)}
                    onBlur={() => {
                      setFocusedKey((prev) =>
                        prev === field.key ? null : prev
                      );
                      if (field.value.trim() === "") {
                        onUpdateField(field.key, "To be confirmed");
                      }
                    }}
                    className={cn(
                      "min-w-0 w-full bg-transparent text-sm focus:outline-none",
                      "placeholder:italic placeholder:font-normal placeholder:text-[#713B4B] focus:placeholder:text-transparent",
                      isUnresolved
                        ? "text-[#713B4B] italic"
                        : "text-[#221216] font-semibold"
                    )}
                  />

                  {!isUnresolved && showYellowInBox && (
                    <span
                      title={unclearNote ?? undefined}
                      className="flex min-w-0 items-start gap-1.5 text-xs font-medium italic leading-snug text-[#6B4214]"
                    >
                      <AlertCircle
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#EAB308]"
                        aria-hidden="true"
                      />
                      <span className="min-w-0 flex-1 whitespace-normal break-words">
                        {unclearNote}
                      </span>
                    </span>
                  )}
                </label>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
