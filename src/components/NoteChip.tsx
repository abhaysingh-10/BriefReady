import { Info } from "lucide-react";
import { NOTE_TEXTS } from "@/engine/index";
import type { NoteId } from "@/engine/types";

type NoteChipProps = {
  noteId: NoteId;
};

export function NoteChip({ noteId }: NoteChipProps) {
  return (
    <span className="inline-flex items-start gap-1.5 rounded-md border border-[#DDAEAD]/75 bg-[#F7EEE5]/70 px-2.5 py-1 text-xs text-[#221216]">
      <Info
        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#713B4B]"
        aria-hidden="true"
      />
      <span>{NOTE_TEXTS[noteId]}</span>
    </span>
  );
}
