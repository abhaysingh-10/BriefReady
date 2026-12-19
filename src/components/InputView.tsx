import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type FormEvent,
} from "react";
import { FileText, FileUp, Loader2, X } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { TextGenerateEffect } from "@/components/ui/text-generate-effect";
import {
  ACCEPTED_FILE_EXTENSIONS,
  extractTextFromFile,
  formatExtractionMethodBadge,
  type ExtractionMethod,
  type FileExtractionProgress,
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

const PRESET_EXAMPLES: { title: string; summary: string; text: string }[] = [
  {
    title: "Contradiction example",
    summary: "Conflicting page counts, correction wording, and login vs. no login",
    text: "I need a 5 page website with a contact form, no login. Actually make it 12 pages, and users must be able to log in. Budget is ₹45,000, deadline 2027-01-20.",
  },
  {
    title: "Misread-number example",
    summary: "Magnitude word budget ('5 hundred' & '2 lakh') without partial-digit guesses",
    text: "I need 5 pages for a clinic site. The budget is 5 hundred, or we can check 2 lakh options later. Need it by Friday.",
  },
  {
    title: "Multi-feature example",
    summary: "Multiple features, role-labelled deposit/total budgets, and clear deadline",
    text: "I need a contact form. Photo gallery would be great. Also a blog section. 5 pages, by 20 January. Need a deposit of ₹10,000 and total budget of ₹50,000.",
  },
];

const CHECKED_CATEGORIES = [
  "Deliverable",
  "Size and scope",
  "Features",
  "Deadline",
  "Budget",
  "Content owner",
  "Design direction",
  "Technology",
  "Hosting and domain",
  "Revisions",
  "Definition of done",
  "Exclusions",
];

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

  const handleFileProcess = async (file: File) => {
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
    e.target.value = "";
    if (file) {
      void handleFileProcess(file);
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

  const applyPreset = (presetText: string) => {
    extractionAbortRef.current?.abort();
    setIsExtractingFile(false);
    setExtractionProgress(null);
    setAttachedFileMeta(null);
    setValidationError(null);
    setFileError(null);
    setConfirmOverwrite(false);
    onDismissAnalysisError?.();
    onTruncatedChange(false);
    onTextChange(presetText);
    // Move keyboard focus to Review button without auto-running (R3-7)
    window.setTimeout(() => reviewButtonRef.current?.focus(), 0);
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
        <section id="analyzer" className="scroll-mt-24 sm:scroll-mt-20 mx-auto max-w-6xl px-4 pt-6 pb-8 sm:px-6 sm:pt-10 sm:pb-10 lg:px-8">
          <div className="max-w-4xl space-y-3">
            <p className="font-mono text-xs font-semibold uppercase tracking-wider text-[#713B4B]">
              Client Brief Verification
            </p>
            <h1 className="font-display text-4xl sm:text-5xl lg:text-[64px] font-bold tracking-[-0.03em] text-[#221216] leading-[1.08] sm:leading-[1.05]">
              Turn vague requests into{" "}
              <span className="text-[#713B4B] underline decoration-[#DDAEAD] decoration-3 sm:decoration-4 underline-offset-4 sm:underline-offset-8">
                clear briefs
              </span>
              .
            </h1>

            <TextGenerateEffect
              words="Paste raw WhatsApp, email, or Slack messages — or upload a PDF, Word (.docx), text file, or screenshot. BriefReady isolates what the client explicitly confirmed, highlights vague wording, lists missing scope decisions, and drafts clear follow-up questions."
              className="max-w-3xl text-sm sm:text-base leading-relaxed text-[#5A3E46] pt-1"
            />
          </div>

          <div className="mt-7 grid grid-cols-1 gap-6 lg:grid-cols-12 items-stretch">
            {/* Primary Input Card */}
            <form
              onSubmit={handleSubmit}
              className="lg:col-span-7 min-w-0 rounded-2xl border border-[#DDAEAD] bg-white p-4 sm:p-6 flex flex-col justify-between space-y-4"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <label
                    htmlFor="client-request-input"
                    className="text-sm font-semibold text-[#221216]"
                  >
                    Client message
                  </label>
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

                <div
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onDrop={handleDrop}
                  className={`rounded-xl border transition-colors ${
                    isDraggingFile
                      ? "border-[#713B4B] bg-[#F7EEE5]/60 ring-2 ring-[#713B4B]/20"
                      : "border-[#DDAEAD] bg-[#F7EEE5]/35 focus-within:border-[#713B4B] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#713B4B]/20"
                  }`}
                >
                  <textarea
                    id="client-request-input"
                    value={text}
                    onChange={handleChange}
                    disabled={isExtractingFile}
                    rows={7}
                    placeholder="Paste an email, WhatsApp, or Slack message here — or drop a PDF, .docx, .txt, or screenshot below..."
                    className="w-full resize-y bg-transparent px-4 pt-3.5 pb-2 text-sm leading-relaxed text-[#221216] placeholder:text-[#8E7078] focus:outline-none disabled:opacity-60"
                  />

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#DDAEAD]/60 bg-white/75 px-3 py-2 rounded-b-xl">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept={ACCEPTED_FILE_EXTENSIONS}
                      onChange={handleFileInputChange}
                      className="sr-only"
                      aria-label="Upload PDF, Word (.docx), text file, or image for OCR"
                    />

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={isAnalyzing || isExtractingFile}
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDAEAD] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#713B4B] hover:bg-[#F7EEE5] hover:border-[#713B4B] disabled:opacity-50 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#713B4B]"
                      >
                        <FileUp className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>Add file (PDF, DOCX, TXT, Image)</span>
                      </button>
                      <span className="text-[11px] text-[#6E5159] hidden sm:inline">
                        {isDraggingFile
                          ? "Drop file to extract text"
                          : "or drag & drop · OCR included"}
                      </span>
                    </div>

                    {attachedFileMeta && !isExtractingFile && (
                      <div className="inline-flex items-center gap-1.5 rounded-full border border-[#DDAEAD] bg-[#F7EEE5] px-2.5 py-0.5 text-[11px] font-medium text-[#221216] max-w-full">
                        <FileText
                          className="h-3 w-3 shrink-0 text-[#713B4B]"
                          aria-hidden="true"
                        />
                        <span className="truncate max-w-[150px]" title={attachedFileMeta.fileName}>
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
                    )}
                  </div>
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
              </div>

              <div className="space-y-3 pt-1">
                <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-3">
                  <button
                    ref={reviewButtonRef}
                    type="submit"
                    disabled={isAnalyzing || isExtractingFile}
                    aria-busy={isAnalyzing || isExtractingFile}
                    className="w-full sm:w-auto rounded-lg bg-[#713B4B] hover:bg-[#5B2D3B] disabled:opacity-60 disabled:cursor-wait text-white px-7 py-3 text-sm font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#713B4B] focus-visible:ring-offset-2 focus-visible:ring-offset-white"
                  >
                    {isAnalyzing ? "Reviewing…" : "Review"}
                  </button>

                  <button
                    type="button"
                    disabled={isAnalyzing || isExtractingFile}
                    onClick={() => applyPreset(EXAMPLE_REQUEST)}
                    className="w-full sm:w-auto rounded-lg border border-[#A65F70] bg-white hover:bg-[#F7EEE5] disabled:opacity-50 text-[#713B4B] px-5 py-3 text-sm font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#713B4B] focus-visible:ring-offset-2 focus-visible:ring-offset-white"
                  >
                    Try an example
                  </button>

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
                      className="self-start sm:self-auto sm:ml-auto text-xs font-semibold text-[#713B4B] hover:underline px-2 py-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#713B4B] rounded"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>
            </form>

            {/* Quick Presets & Scope Coverage Panel */}
            <aside className="lg:col-span-5 min-w-0 rounded-2xl border border-[#DDAEAD] bg-[#F7EEE5] p-4 sm:p-6 flex flex-col justify-between space-y-5">
              <div className="space-y-3">
                <h2 className="font-display text-lg font-bold text-[#713B4B]">
                  Sample client requests
                </h2>
                <div className="space-y-2">
                  {PRESET_EXAMPLES.map((preset) => (
                    <button
                      key={preset.title}
                      type="button"
                      disabled={isAnalyzing || isExtractingFile}
                      onClick={() => applyPreset(preset.text)}
                      className="w-full text-left rounded-xl border border-[#DDAEAD] bg-white/90 hover:bg-white hover:border-[#713B4B] disabled:opacity-60 px-3.5 py-2.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#713B4B]"
                    >
                      <p className="text-xs font-semibold text-[#221216]">
                        {preset.title}
                      </p>
                      <p className="text-[11px] text-[#5A3E46] mt-0.5">
                        {preset.summary}
                      </p>
                    </button>
                  ))}
                </div>
              </div>

              <div className="border-t border-[#DDAEAD] pt-4 space-y-2.5">
                <h3 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#713B4B]">
                  12 Brief Decisions Checked
                </h3>
                <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs text-[#221216]">
                  {CHECKED_CATEGORIES.map((cat) => (
                    <span key={cat} className="truncate font-medium">
                      {cat}
                    </span>
                  ))}
                </div>
              </div>
            </aside>
          </div>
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
