import { formatDirectConflictNote } from "@/engine/generators";
import {
  isContradictionFinding,
  isPresentFinding,
  type BriefField,
  type Finding,
} from "@/engine/types";

const ADDITIONAL_CONFLICT_NOTE_RE = /^Additional conflicting figure stated/i;

function stripClientWrotePrefix(hint: string): string {
  const match = /^Client wrote\s+"([\s\S]+)"$/i.exec(hint.trim());
  return match ? match[1].trim() : hint.trim();
}

/**
 * Collects all non-confirmed notes (conflict, unclear, and check) for a brief field
 * in a simplified, direct format. Returns null when the field was manually edited.
 */
export function getFieldUnclearNote(
  field: BriefField,
  findings: readonly Finding[],
  isEdited: boolean
): string | null {
  if (isEdited) return null;

  const directNotes: string[] = [];
  const unclearPhrases: string[] = [];
  const seen = new Set<string>();

  const addDirect = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      directNotes.push(trimmed);
    }
  };

  const addUnclearPhrase = (phrase: string) => {
    const trimmed = phrase.trim();
    if (!trimmed) return;
    const key = trimmed.toLowerCase();
    if (!seen.has(`unclear:${key}`)) {
      seen.add(`unclear:${key}`);
      unclearPhrases.push(trimmed);
    }
  };

  if (field.conflictNote) {
    addDirect(field.conflictNote);
  }
  for (const hint of field.unclearHints ?? []) {
    addUnclearPhrase(stripClientWrotePrefix(hint));
  }

  for (const f of findings) {
    if (f.category !== field.key) continue;
    if (isContradictionFinding(f)) {
      if (!field.conflictNote) {
        addDirect(formatDirectConflictNote(f));
      }
    } else if (f.label === "check") {
      addDirect(f.reason);
    } else if (isPresentFinding(f) && f.label === "unclear") {
      // Skip downgraded 3rd+ conflict entries already listed inside field.conflictNote
      if (field.conflictNote && ADDITIONAL_CONFLICT_NOTE_RE.test(f.note)) {
        continue;
      }
      addUnclearPhrase(f.quote);
    }
  }

  if (unclearPhrases.length > 0) {
    addDirect(`Unclear: ${unclearPhrases.join(", ")}`);
  }

  return directNotes.length > 0 ? directNotes.join("; ") : null;
}
