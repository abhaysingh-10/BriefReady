import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type FormEvent,
} from "react";
import {
  ArrowRight,
  FileText,
  FileUp,
  Loader2,
  MessageCircle,
  Paperclip,
  X,
} from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import {
  DocxFileIcon,
  EmailIcon,
  ImageFileIcon,
  PdfFileIcon,
  SlackIcon,
  WhatsAppIcon,
} from "@/components/SourceIcons";
import { TextGenerateEffect } from "@/components/ui/text-generate-effect";
import {
  ACCEPTED_FILE_EXTENSIONS,
  extractTextFromFile,
  formatExtractionMethodBadge,
  type ExtractionMethod,
  type FileExtractionProgress,
  type SupportedFileKind,
} from "@/lib/extractFileText";
import {
  COUNTER_WARN_RATIO,
  MAX_INPUT_CHARS,
  MIN_INPUT_CHARS,
} from "@/config";
import { useReducedMotion } from "@/lib/useReducedMotion";

export { MAX_INPUT_CHARS, MIN_INPUT_CHARS };

export const EXAMPLE_REQUEST =
  "Hi, we need a modern, clean website for our dental clinic with about 5 pages and a contact form. Maybe an appointment booking option too, no blog needed. Can you launch it by Friday or asap? Budget is around ₹25,000. I'll send all photos and clinic text.";

const HERO_PREFIX = "Turn vague requests into ";
const HERO_HIGHLIGHT_PREFIX = "clear ";
const HERO_WORDS = [
  "briefs",
  "scope",
  "action",
  "plans",
] as const;
const HERO_SUFFIX = ".";
const HERO_LONGEST_WORD = HERO_WORDS.reduce((longest, word) =>
  word.length > longest.length ? word : longest
);
const INITIAL_HIGHLIGHT_FULL = `${HERO_HIGHLIGHT_PREFIX}${HERO_WORDS[0]}`;
const INITIAL_FULL_TEXT = `${HERO_PREFIX}${INITIAL_HIGHLIGHT_FULL}${HERO_SUFFIX}`;

type HeroAnimState =
  | { stage: "intro"; count: number }
  | { stage: "cycling"; wordIndex: number; charCount: number; deleting: boolean };

function TypingHeroHeadline({ reducedMotion }: { reducedMotion: boolean }) {
  const [anim, setAnim] = useState<HeroAnimState>(() =>
    reducedMotion
      ? { stage: "intro", count: INITIAL_FULL_TEXT.length }
      : { stage: "intro", count: 0 }
  );

  useEffect(() => {
    if (reducedMotion) return;

    let delay = 110;
    let next: HeroAnimState;

    if (anim.stage === "intro") {
      if (anim.count < INITIAL_FULL_TEXT.length) {
        delay = 110;
        next = { stage: "intro", count: anim.count + 1 };
      } else {
        delay = 1600;
        next = {
          stage: "cycling",
          wordIndex: 0,
          charCount: HERO_WORDS[0].length + HERO_SUFFIX.length,
          deleting: true,
        };
      }
    } else {
      const activeWord = HERO_WORDS[anim.wordIndex];
      const fullEndLen = activeWord.length + HERO_SUFFIX.length;

      if (anim.deleting) {
        if (anim.charCount > 0) {
          delay = 65;
          next = {
            stage: "cycling",
            wordIndex: anim.wordIndex,
            charCount: anim.charCount - 1,
            deleting: true,
          };
        } else {
          delay = 260;
          next = {
            stage: "cycling",
            wordIndex: (anim.wordIndex + 1) % HERO_WORDS.length,
            charCount: 1,
            deleting: false,
          };
        }
      } else if (anim.charCount < fullEndLen) {
        delay = 110;
        next = {
          stage: "cycling",
          wordIndex: anim.wordIndex,
          charCount: anim.charCount + 1,
          deleting: false,
        };
      } else {
        delay = 1600;
        next = {
          stage: "cycling",
          wordIndex: anim.wordIndex,
          charCount: anim.charCount,
          deleting: true,
        };
      }
    }

    const timerId = window.setTimeout(() => setAnim(next), delay);
    return () => window.clearTimeout(timerId);
  }, [anim, reducedMotion]);

  let prefixText = HERO_PREFIX;
  let highlightText = INITIAL_HIGHLIGHT_FULL;
  let suffixText = HERO_SUFFIX;

  if (!reducedMotion) {
    if (anim.stage === "intro") {
      prefixText = HERO_PREFIX.slice(0, anim.count);
      highlightText =
        anim.count > HERO_PREFIX.length
          ? INITIAL_HIGHLIGHT_FULL.slice(0, anim.count - HERO_PREFIX.length)
          : "";
      suffixText =
        anim.count > HERO_PREFIX.length + INITIAL_HIGHLIGHT_FULL.length
          ? HERO_SUFFIX
          : "";
    } else {
      const activeWord = HERO_WORDS[anim.wordIndex];
      const visibleWordChars = Math.min(anim.charCount, activeWord.length);
      highlightText = `${HERO_HIGHLIGHT_PREFIX}${activeWord.slice(0, visibleWordChars)}`;
      suffixText = anim.charCount > activeWord.length ? HERO_SUFFIX : "";
    }
  }

  return (
    <h1
      aria-label={INITIAL_FULL_TEXT}
      className="font-display text-4xl sm:text-5xl lg:text-[54px] font-bold tracking-[-0.03em] text-[#221216] leading-[1.08]"
    >
      <span className="grid">
        <span
          className="col-start-1 row-start-1 invisible select-none"
          aria-hidden="true"
        >
          {HERO_PREFIX}
          <span className="underline decoration-[#DDAEAD] decoration-3 sm:decoration-4 underline-offset-4 sm:underline-offset-8">
            {`${HERO_HIGHLIGHT_PREFIX}${HERO_LONGEST_WORD}`}
          </span>
          {HERO_SUFFIX}
        </span>

        <span className="col-start-1 row-start-1" aria-hidden="true">
          {prefixText}
          {highlightText && (
            <span className="text-[#713B4B] underline decoration-[#DDAEAD] decoration-3 sm:decoration-4 underline-offset-4 sm:underline-offset-8">
              {highlightText}
            </span>
          )}
          {suffixText}
          {!reducedMotion && (
            <span className="animate-caret-blink ml-0.5 inline-block h-[0.86em] w-[3px] translate-y-[0.06em] rounded-full bg-[#713B4B] align-baseline" />
          )}
        </span>
      </span>
    </h1>
  );
}

type InputViewProps = {
  text: string;
  onTextChange: (next: string) => void;
  onSubmitReview: () => void;
  hasUnsavedEdits: boolean;
  wasTruncated: boolean;
  onTruncatedChange: (truncated: boolean) => void;
  isAnalyzing: boolean;
  analysisError?: string | null;
  onDismissAnalysisError?: () => void;
};

export function InputView({
  text,
  onTextChange,
  onSubmitReview,
  hasUnsavedEdits,
  wasTruncated,
  onTruncatedChange,
  isAnalyzing,
  analysisError,
  onDismissAnalysisError,
}: InputViewProps) {
  const [inputMode, setInputMode] = useState<"paste" | "upload">("paste");
  const [validationError, setValidationError] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [isExtractingFile, setIsExtractingFile] = useState(false);
  const [extractionProgress, setExtractionProgress] =
    useState<FileExtractionProgress | null>(null);
  const [attachedFileMeta, setAttachedFileMeta] = useState<{
    fileName: string;
    method: ExtractionMethod;
    pageCount?: number;
    ocrPageCount?: number;
  } | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [confirmOverwrite, setConfirmOverwrite] = useState(false);
  const reviewButtonRef = useRef<HTMLButtonElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pendingExpectedKindRef = useRef<SupportedFileKind | undefined>(undefined);
  const extractionAbortRef = useRef<AbortController | null>(null);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    return () => {
      extractionAbortRef.current?.abort();
    };
  }, []);

  const handleChange = (e: ChangeEvent<HTMLTextAreaElement>) => {
    const raw = e.target.value;
    setValidationError(null);
    setFileError(null);
    setConfirmOverwrite(false);

    if (raw.length > MAX_INPUT_CHARS) {
      onTextChange(raw.slice(0, MAX_INPUT_CHARS));
      onTruncatedChange(true);
    } else {
      onTextChange(raw);
      onTruncatedChange(false);
    }
  };

  const handleFileProcess = async (
    file: File,
    expectedKind?: SupportedFileKind
  ) => {
    extractionAbortRef.current?.abort();
    const controller = new AbortController();
    extractionAbortRef.current = controller;

    setValidationError(null);
    setFileError(null);
    setConfirmOverwrite(false);
    onDismissAnalysisError?.();
    setIsExtractingFile(true);
    setExtractionProgress({
      stage: "reading-text",
      message: `Preparing ${file.name}…`,
    });

    try {
      const result = await extractTextFromFile(file, {
        signal: controller.signal,
        expectedKind,
        onProgress: (progress) => {
          if (!controller.signal.aborted) {
            setExtractionProgress(progress);
          }
        },
      });

      if (controller.signal.aborted) return;

      if (result.text.length > MAX_INPUT_CHARS) {
        onTextChange(result.text.slice(0, MAX_INPUT_CHARS));
        onTruncatedChange(true);
      } else {
        onTextChange(result.text);
        onTruncatedChange(false);
      }

      setAttachedFileMeta({
        fileName: result.fileName,
        method: result.method,
        pageCount: result.pageCount,
        ocrPageCount: result.ocrPageCount,
      });
      setInputMode("paste");

      window.setTimeout(() => reviewButtonRef.current?.focus(), 0);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      setFileError(
        err instanceof Error
          ? err.message
          : `Could not extract text from "${file.name}". Please try another file or paste the text directly.`
      );
    } finally {
      if (extractionAbortRef.current === controller) {
        extractionAbortRef.current = null;
        setIsExtractingFile(false);
        setExtractionProgress(null);
      }
    }
  };

  const handleFileInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const expectedKind = pendingExpectedKindRef.current;
    pendingExpectedKindRef.current = undefined;
    e.target.value = "";
    if (file) {
      void handleFileProcess(file, expectedKind);
    }
  };

  const handleCancelExtraction = () => {
    extractionAbortRef.current?.abort();
    extractionAbortRef.current = null;
    setIsExtractingFile(false);
    setExtractionProgress(null);
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isAnalyzing && !isExtractingFile) {
      setIsDraggingFile(true);
    }
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const nextTarget = e.relatedTarget as Node | null;
    if (!nextTarget || !e.currentTarget.contains(nextTarget)) {
      setIsDraggingFile(false);
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingFile(false);
    if (isAnalyzing || isExtractingFile) return;

    const file = e.dataTransfer.files?.[0];
    if (file) {
      void handleFileProcess(file);
    }
  };

  const openFilePicker = (expectedKind?: SupportedFileKind) => {
    const input = fileInputRef.current;
    if (!input) return;

    pendingExpectedKindRef.current = expectedKind;
    switch (expectedKind) {
      case "pdf":
        input.accept = ".pdf,application/pdf";
        break;
      case "docx":
        input.accept =
          ".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document";
        break;
      case "image":
        input.accept = ".png,.jpg,.jpeg,.webp,.bmp,image/*";
        break;
      default:
        input.accept = ACCEPTED_FILE_EXTENSIONS;
        break;
    }
    input.click();
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (isExtractingFile) return;
    const trimmedLen = text.trim().length;
    if (trimmedLen < MIN_INPUT_CHARS) {
      setValidationError(
        `Please paste or upload a longer client request (at least ${MIN_INPUT_CHARS} characters) so there is enough context to review.`
      );
      return;
    }

    if (hasUnsavedEdits && !confirmOverwrite) {
      setConfirmOverwrite(true);
      return;
    }

    setConfirmOverwrite(false);
    onSubmitReview();
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FFFFFF] text-[#221216] overflow-x-clip">
      <header className="sticky top-0 z-30 border-b border-[#DDAEAD]/60 bg-[#FFFFFF]/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-2.5 px-4 py-4 sm:px-6 lg:px-8">
          <a
            href="#analyzer"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({
                top: 0,
                behavior: reducedMotion ? "auto" : "smooth",
              });
            }}
            className="shrink-0 inline-flex items-center gap-2.5 font-display text-xl font-bold tracking-tight text-[#713B4B] select-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#713B4B] rounded"
          >
            <BrandLogo />
            <span>BriefReady</span>
          </a>

          <nav
            aria-label="Primary navigation"
            className="flex flex-wrap items-center gap-x-5 gap-y-1.5 sm:gap-6"
          >
            <a
              href="#how-it-works"
              className="whitespace-nowrap text-xs font-semibold text-[#5A3E46] hover:text-[#713B4B] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#713B4B] rounded py-1"
            >
              How it works
            </a>
            <a
              href="#labels"
              className="whitespace-nowrap text-xs font-semibold text-[#5A3E46] hover:text-[#713B4B] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#713B4B] rounded py-1"
            >
              Classification
            </a>
            <a
              href="#guard"
              className="whitespace-nowrap text-xs font-semibold text-[#5A3E46] hover:text-[#713B4B] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#713B4B] rounded py-1"
            >
              Evidence Guard
            </a>
          </nav>
        </div>
      </header>

      <main className="flex-1">
        <section id="analyzer" className="scroll-mt-24 sm:scroll-mt-20 mx-auto max-w-5xl px-4 pt-8 pb-8 sm:px-6 sm:pt-12 sm:pb-10 lg:px-8">
          <div className="space-y-3">
            <TypingHeroHeadline reducedMotion={reducedMotion} />

            <TextGenerateEffect
              words="BriefReady instantly isolates confirmed facts, highlights vague wording, and drafts clear follow-up questions."
              className="max-w-3xl text-sm sm:text-base leading-relaxed text-[#5A3E46] pt-0.5"
            />
          </div>

          <form
            onSubmit={handleSubmit}
            className="animate-box-blink mt-7 rounded-2xl border border-[#DDAEAD]/80 bg-white p-5 sm:p-6 space-y-4"
          >
            <input
              ref={fileInputRef}
              type="file"
              accept={ACCEPTED_FILE_EXTENSIONS}
              onChange={handleFileInputChange}
              className="sr-only"
              aria-label="Upload PDF, Word (.docx), text file, or image for OCR"
            />

            {/* Top bar: mode toggle + char counter */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex items-center rounded-xl border border-[#DDAEAD]/55 bg-[#F7EEE5] p-1 gap-1">
                <button
                  type="button"
                  aria-pressed={inputMode === "paste"}
                  disabled={isAnalyzing || isExtractingFile}
                  onClick={() => setInputMode("paste")}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#713B4B] ${
                    inputMode === "paste"
                      ? "bg-white font-semibold text-[#221216] shadow-xs"
                      : "font-medium text-[#5A3E46] hover:text-[#221216]"
                  }`}
                >
                  <MessageCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Paste message</span>
                </button>

                <button
                  type="button"
                  aria-pressed={inputMode === "upload"}
                  disabled={isAnalyzing || isExtractingFile}
                  onClick={() => setInputMode("upload")}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#713B4B] ${
                    inputMode === "upload"
                      ? "bg-white font-semibold text-[#221216] shadow-xs"
                      : "font-medium text-[#5A3E46] hover:text-[#221216]"
                  }`}
                >
                  <Paperclip className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Upload document / PDF</span>
                </button>
              </div>

              <div className="flex items-center gap-3">
                {text.length > 0 && (
                  <button
                    type="button"
                    disabled={isAnalyzing || isExtractingFile}
                    onClick={() => {
                      onTextChange("");
                      onTruncatedChange(false);
                      setAttachedFileMeta(null);
                      setValidationError(null);
                      setFileError(null);
                      setConfirmOverwrite(false);
                    }}
                    className="text-xs font-semibold text-[#713B4B] hover:underline cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#713B4B] rounded px-1"
                  >
                    Clear
                  </button>
                )}

                <span
                  className={`font-mono text-xs font-medium ${
                    text.length >= MAX_INPUT_CHARS
                      ? "text-[#B4232C]"
                      : text.length >= MAX_INPUT_CHARS * COUNTER_WARN_RATIO
                        ? "text-warning"
                        : "text-[#713B4B]"
                  }`}
                >
                  {text.length.toLocaleString()} / {MAX_INPUT_CHARS.toLocaleString()}
                  {text.length >= MAX_INPUT_CHARS * COUNTER_WARN_RATIO &&
                  text.length < MAX_INPUT_CHARS
                    ? " (Approaching limit)"
                    : ""}
                </span>
              </div>
            </div>

            {/* Body: Paste textarea or Upload dropzone (both accept drag & drop) */}
            <div
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              className={`rounded-xl transition-colors ${
                isDraggingFile
                  ? "ring-2 ring-[#713B4B] bg-[#F7EEE5]/50"
                  : ""
              }`}
            >
              {inputMode === "paste" ? (
                <div className="space-y-2">
                  <label htmlFor="client-request-input" className="sr-only">
                    Client message
                  </label>
                  <textarea
                    id="client-request-input"
                    value={text}
                    onChange={handleChange}
                    disabled={isExtractingFile}
                    rows={8}
                    placeholder="Paste messy client messages, emails, or chat threads here..."
                    className="min-h-[215px] w-full resize-y rounded-xl border border-[#DDAEAD]/75 bg-white px-4 py-3.5 text-sm leading-relaxed text-[#221216] placeholder:text-[#8E7078] focus:border-[#713B4B] focus:outline-none focus:ring-2 focus:ring-[#713B4B]/15 disabled:opacity-60 transition-colors"
                  />

                  {attachedFileMeta && !isExtractingFile && (
                    <div className="flex items-center justify-between gap-2">
                      <div className="inline-flex items-center gap-1.5 rounded-full border border-[#DDAEAD] bg-[#F7EEE5] px-2.5 py-0.5 text-[11px] font-medium text-[#221216] max-w-full">
                        <FileText
                          className="h-3 w-3 shrink-0 text-[#713B4B]"
                          aria-hidden="true"
                        />
                        <span
                          className="truncate max-w-[200px]"
                          title={attachedFileMeta.fileName}
                        >
                          {attachedFileMeta.fileName}
                        </span>
                        <span className="rounded bg-white/90 px-1.5 py-0.2 font-mono text-[10px] font-semibold text-[#713B4B]">
                          {formatExtractionMethodBadge(attachedFileMeta.method)}
                        </span>
                        <button
                          type="button"
                          onClick={() => setAttachedFileMeta(null)}
                          aria-label={`Dismiss ${attachedFileMeta.fileName} label`}
                          className="rounded-full p-0.5 text-[#5A3E46] hover:text-[#221216] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#713B4B]"
                        >
                          <X className="h-3 w-3" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="min-h-[215px] flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-[#DDAEAD] bg-[#F7EEE5]/25 px-6 py-8 text-center space-y-3">
                  <div className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-[#F7EEE5] text-[#713B4B]">
                    <FileUp className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-[#221216]">
                      {isDraggingFile
                        ? "Drop file to extract text"
                        : "Drop a PDF, Word (.docx), text file, or screenshot here"}
                    </p>
                    <p className="text-xs text-[#5A3E46]">
                      Extracts text locally in your browser (includes OCR for scanned PDFs &amp; images, up to 20 MB)
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={isAnalyzing || isExtractingFile}
                    onClick={() => openFilePicker()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#A65F70] bg-white px-4 py-2 text-xs font-semibold text-[#713B4B] hover:bg-[#F7EEE5] disabled:opacity-50 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#713B4B]"
                  >
                    <Paperclip className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Choose file</span>
                  </button>
                </div>
              )}
            </div>

            {isExtractingFile && extractionProgress && (
              <div
                role="status"
                aria-live="polite"
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#DDAEAD] bg-[#F7EEE5] px-4 py-2.5 text-xs font-medium text-[#713B4B]"
              >
                <span className="inline-flex items-center gap-2">
                  <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" aria-hidden="true" />
                  <span>{extractionProgress.message}</span>
                </span>
                <button
                  type="button"
                  onClick={handleCancelExtraction}
                  className="rounded-lg border border-[#DDAEAD] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#5A3E46] hover:text-[#221216] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#713B4B]"
                >
                  Cancel
                </button>
              </div>
            )}

            {fileError && (
              <p
                role="alert"
                className="rounded-xl border border-[#B4232C]/60 bg-[#FDE8E8] px-4 py-2.5 text-xs font-medium text-[#B4232C]"
              >
                {fileError}
              </p>
            )}

            {wasTruncated && (
              <p
                role="status"
                className="rounded-xl border border-[#E0BE90] bg-[#FBF0E1] px-4 py-2.5 text-xs font-medium text-[#6B4214]"
              >
                Your input exceeded {MAX_INPUT_CHARS.toLocaleString()} characters and was trimmed to fit the limit.
              </p>
            )}

            {validationError && (
              <p
                role="alert"
                className="rounded-xl border border-[#A65F70] bg-[#F7EEE5] px-4 py-2.5 text-xs font-medium text-[#713B4B]"
              >
                {validationError}
              </p>
            )}

            {analysisError && (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#B4232C]/60 bg-[#FDE8E8] px-4 py-2.5 text-xs font-medium text-[#B4232C]"
              >
                <span>{analysisError}</span>
                <button
                  type="button"
                  onClick={() => onSubmitReview()}
                  className="rounded-lg bg-[#713B4B] px-3 py-1 font-semibold text-white hover:bg-[#5B2D3B] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#713B4B]"
                >
                  Try again
                </button>
              </div>
            )}

            {confirmOverwrite && (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E0BE90] bg-[#FBF0E1] px-4 py-2.5 text-xs text-[#6B4214]"
              >
                <span className="font-semibold">Re-running will replace your edits.</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmOverwrite(false)}
                    className="rounded-lg border border-[#DDAEAD] bg-white px-3 py-1 font-medium text-[#5A3E46] hover:text-[#221216] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#713B4B]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmOverwrite(false);
                      onSubmitReview();
                    }}
                    className="rounded-lg bg-[#713B4B] px-3 py-1 font-semibold text-[#FAF8F6] hover:bg-[#5B2D3B] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#713B4B]"
                  >
                    Confirm re-run
                  </button>
                </div>
              </div>
            )}

            {/* Bottom bar: external message sources & filtered file pickers + Analyze Message CTA */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-1">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-medium text-[#5A3E46]">
                <a
                  href="https://web.whatsapp.com/"
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setInputMode("paste")}
                  className="inline-flex items-center gap-1.5 hover:text-[#221216] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#713B4B] rounded px-1 py-0.5"
                >
                  <WhatsAppIcon />
                  <span>WhatsApp</span>
                </a>
                <a
                  href="https://app.slack.com/client"
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setInputMode("paste")}
                  className="inline-flex items-center gap-1.5 hover:text-[#221216] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#713B4B] rounded px-1 py-0.5"
                >
                  <SlackIcon />
                  <span>Slack</span>
                </a>
                <a
                  href="mailto:"
                  onClick={() => setInputMode("paste")}
                  className="inline-flex items-center gap-1.5 hover:text-[#221216] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#713B4B] rounded px-1 py-0.5"
                >
                  <EmailIcon />
                  <span>Email</span>
                </a>
                <button
                  type="button"
                  disabled={isAnalyzing || isExtractingFile}
                  onClick={() => openFilePicker("pdf")}
                  className="inline-flex items-center gap-1.5 hover:text-[#DC2626] disabled:opacity-50 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#713B4B] rounded px-1 py-0.5"
                >
                  <PdfFileIcon />
                  <span>PDF</span>
                </button>
                <button
                  type="button"
                  disabled={isAnalyzing || isExtractingFile}
                  onClick={() => openFilePicker("docx")}
                  className="inline-flex items-center gap-1.5 hover:text-[#2563EB] disabled:opacity-50 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#713B4B] rounded px-1 py-0.5"
                >
                  <DocxFileIcon />
                  <span>Docx</span>
                </button>
                <button
                  type="button"
                  disabled={isAnalyzing || isExtractingFile}
                  onClick={() => openFilePicker("image")}
                  className="inline-flex items-center gap-1.5 hover:text-[#059669] disabled:opacity-50 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#713B4B] rounded px-1 py-0.5"
                >
                  <ImageFileIcon />
                  <span>Image</span>
                </button>
              </div>

              <button
                ref={reviewButtonRef}
                type="submit"
                disabled={isAnalyzing || isExtractingFile}
                aria-busy={isAnalyzing || isExtractingFile}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-[#713B4B] hover:bg-[#5B2D3B] disabled:opacity-60 disabled:cursor-wait text-white px-6 py-2.5 text-sm font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#713B4B] focus-visible:ring-offset-2 focus-visible:ring-offset-white"
              >
                <span>{isAnalyzing ? "Analyzing…" : "Analyze Message"}</span>
                {!isAnalyzing && (
                  <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                )}
              </button>
            </div>
          </form>
        </section>

        {/* Substantive Product Breakdown */}
        <section id="how-it-works" className="scroll-mt-24 sm:scroll-mt-20 mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
          <div className="border-t border-[#DDAEAD]/80 pt-8">
            <div className="flex flex-wrap items-baseline justify-between gap-2 mb-6">
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#221216]">
                How BriefReady reviews a request
              </h2>
              <span className="font-mono text-xs font-medium text-[#713B4B]">
                Consistent, rule-based review
              </span>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div className="rounded-xl border border-[#DDAEAD] bg-white p-5 space-y-2">
                <p className="font-mono text-xs font-semibold text-[#A65F70]">Step 01</p>
                <h3 className="font-display text-lg font-bold text-[#221216]">
                  Reads the original message
                </h3>
                <p className="text-xs text-[#5A3E46] leading-relaxed">
                  Breaks down raw emails, WhatsApp threads, and Slack notes without rewriting or altering what your client wrote. Every extracted detail stays tied to its exact source quote.
                </p>
              </div>

              <div className="rounded-xl border border-[#DDAEAD] bg-white p-5 space-y-2">
                <p className="font-mono text-xs font-semibold text-[#A65F70]">Step 02</p>
                <h3 className="font-display text-lg font-bold text-[#221216]">
                  Separates facts from guesses
                </h3>
                <p className="text-xs text-[#5A3E46] leading-relaxed">
                  Flags hedged phrases such as about or maybe, vague adjectives, and relative deadlines like by Friday as Unclear. Explicit exclusions such as no blog are recorded clearly.
                </p>
              </div>

              <div className="rounded-xl border border-[#DDAEAD] bg-white p-5 space-y-2">
                <p className="font-mono text-xs font-semibold text-[#A65F70]">Step 03</p>
                <h3 className="font-display text-lg font-bold text-[#221216]">
                  Builds your brief and follow-ups
                </h3>
                <p className="text-xs text-[#5A3E46] leading-relaxed">
                  Only confirmed statements enter the 12-field draft brief. Unresolved items remain To be confirmed and generate one polite, priority-ranked client question per topic.
                </p>
              </div>
            </div>
          </div>
        </section>

        <section id="labels" className="scroll-mt-24 sm:scroll-mt-20 mx-auto max-w-6xl px-4 pb-8 sm:px-6 sm:pb-10 lg:px-8">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="rounded-xl border border-[#A7CBB2] bg-white p-5 border-l-4 border-l-[#3B6B4A] space-y-1.5">
              <p className="text-sm font-bold text-[#1D472B]">Confirmed</p>
              <p className="text-xs text-[#221216] leading-relaxed">
                Explicitly stated by the client with concrete numbers, dates, deliverables, or exclusions, backed by an exact quote.
              </p>
            </div>

            <div className="rounded-xl border border-[#E0BE90] bg-white p-5 border-l-4 border-l-[#A86D28] space-y-1.5">
              <p className="text-sm font-bold text-[#6B4214]">Unclear</p>
              <p className="text-xs text-[#221216] leading-relaxed">
                Subjective adjectives, budget ranges, hedged phrases, or relative timeframes whose exact meaning must be verified.
              </p>
            </div>

            <div className="rounded-xl border border-[#DDAEAD] bg-white p-5 border-l-4 border-l-[#713B4B] space-y-1.5">
              <p className="text-sm font-bold text-[#713B4B]">Missing</p>
              <p className="text-xs text-[#221216] leading-relaxed">
                Required project decisions absent from the message, surfaced immediately as To be confirmed so nothing slips into a silent assumption.
              </p>
            </div>
          </div>
        </section>

        <section id="guard" className="scroll-mt-24 sm:scroll-mt-20 mx-auto max-w-6xl px-4 pb-10 sm:px-6 sm:pb-12 lg:px-8">
          <div className="rounded-2xl bg-[#713B4B] text-white p-6 sm:p-8 grid gap-6 md:grid-cols-12 md:items-center">
            <div className="md:col-span-7 space-y-2.5">
              <p className="font-mono text-xs uppercase tracking-wider text-[#DDAEAD]">
                Zero-Assumption Guarantee
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">
                Every confirmed detail is backed by an exact client quote.
              </h2>
              <p className="text-sm text-[#F7EEE5] leading-relaxed">
                Before anything enters your draft brief, the Evidence Guard verifies that the statement matches the client&apos;s original message word for word. Anything implied, guessed, or unverified is withheld so you never commit to unstated scope.
              </p>
            </div>

            <div className="md:col-span-5 rounded-xl bg-[#5B2D3B] border border-[#A65F70]/50 p-5 space-y-3.5">
              <div>
                <p className="text-xs font-semibold text-white">Verbatim source proof</p>
                <p className="text-xs text-[#F7EEE5]/85 mt-0.5">
                  Confirmed items trace directly to the client&apos;s exact words.
                </p>
              </div>
              <div className="border-t border-[#A65F70]/35 pt-3">
                <p className="text-xs font-semibold text-white">No hidden assumptions</p>
                <p className="text-xs text-[#F7EEE5]/85 mt-0.5">
                  Ambiguous or missing terms stay To be confirmed until approved.
                </p>
              </div>
              <div className="border-t border-[#A65F70]/35 pt-3">
                <p className="text-xs font-semibold text-white">Private by design</p>
                <p className="text-xs text-[#F7EEE5]/85 mt-0.5">
                  All checks run locally in your browser with nothing stored or sent.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
