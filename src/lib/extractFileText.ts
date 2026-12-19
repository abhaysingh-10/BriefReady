import {
  MAX_INPUT_CHARS,
  MAX_PDF_OCR_PAGES,
  MAX_UPLOAD_FILE_BYTES,
} from "@/config";

export type SupportedFileKind = "pdf" | "docx" | "text" | "image";

export type DetectedFileKind =
  | SupportedFileKind
  | "unsupported-doc"
  | "unsupported";

export type ExtractionMethod = "text" | "docx" | "pdf-text" | "pdf-ocr" | "ocr";

export type FileExtractionProgress = {
  stage: "reading-text" | "reading-docx" | "reading-pdf" | "running-ocr";
  message: string;
  progress?: number;
};

export type FileExtractionResult = {
  text: string;
  method: ExtractionMethod;
  fileName: string;
  pageCount?: number;
  ocrPageCount?: number;
};

export type ExtractFileOptions = {
  signal?: AbortSignal;
  onProgress?: (progress: FileExtractionProgress) => void;
  expectedKind?: SupportedFileKind;
};

export const ACCEPTED_FILE_EXTENSIONS =
  ".pdf,.docx,.txt,.md,.csv,.log,.png,.jpg,.jpeg,.webp,.bmp";

const MIN_PDF_PAGE_TEXT_CHARS = 20;
const PDF_OCR_TARGET_SCALE = 2;
const PDF_OCR_MAX_CANVAS_PX = 2400;

export function detectFileKind(file: {
  name: string;
  type?: string;
}): DetectedFileKind {
  const lowerName = file.name.toLowerCase();
  const mime = (file.type ?? "").toLowerCase();

  if (lowerName.endsWith(".pdf") || mime === "application/pdf") {
    return "pdf";
  }
  if (
    lowerName.endsWith(".docx") ||
    mime ===
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  ) {
    return "docx";
  }
  if (lowerName.endsWith(".doc") || mime === "application/msword") {
    return "unsupported-doc";
  }
  if (
    lowerName.endsWith(".txt") ||
    lowerName.endsWith(".md") ||
    lowerName.endsWith(".csv") ||
    lowerName.endsWith(".log") ||
    mime.startsWith("text/")
  ) {
    return "text";
  }
  if (
    lowerName.endsWith(".png") ||
    lowerName.endsWith(".jpg") ||
    lowerName.endsWith(".jpeg") ||
    lowerName.endsWith(".webp") ||
    lowerName.endsWith(".bmp") ||
    mime.startsWith("image/")
  ) {
    return "image";
  }
  return "unsupported";
}

export function normalizeExtractedText(raw: string): string {
  return raw
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export type PdfTextItemLike = {
  str?: string;
  hasEOL?: boolean;
  transform?: number[];
};

export function joinPdfTextItems(items: readonly PdfTextItemLike[]): string {
  const chunks: string[] = [];
  let prevY: number | null = null;
  let lastEndedWithBreakOrSpace = true;

  for (const item of items) {
    const str = typeof item.str === "string" ? item.str : "";
    const y =
      Array.isArray(item.transform) && item.transform.length >= 6
        ? item.transform[5]
        : null;

    if (y !== null && prevY !== null && Math.abs(y - prevY) > 6) {
      if (!lastEndedWithBreakOrSpace || chunks[chunks.length - 1] !== "\n") {
        chunks.push("\n");
        lastEndedWithBreakOrSpace = true;
      }
    }

    if (str.length > 0) {
      const startsWithSpace = /^\s/.test(str);
      if (!lastEndedWithBreakOrSpace && !startsWithSpace) {
        chunks.push(" ");
      }
      chunks.push(str);
      lastEndedWithBreakOrSpace = /\s$/.test(str);
    }

    if (item.hasEOL) {
      chunks.push("\n");
      lastEndedWithBreakOrSpace = true;
    }

    if (y !== null && str.trim().length > 0) {
      prevY = y;
    }
  }

  return normalizeExtractedText(chunks.join(""));
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new DOMException("File extraction was cancelled.", "AbortError");
  }
}

export function formatExtractionMethodBadge(method: ExtractionMethod): string {
  switch (method) {
    case "pdf-text":
      return "PDF text";
    case "pdf-ocr":
      return "PDF + OCR";
    case "docx":
      return "Word (.docx)";
    case "ocr":
      return "Image OCR";
    case "text":
      return "Text file";
  }
}

async function createOcrWorker(
  onProgress?: (progress: FileExtractionProgress) => void,
  label: string = "Running OCR…"
) {
  const { createWorker } = await import("tesseract.js");
  return createWorker("eng", 1, {
    logger: (msg) => {
      if (msg.status === "recognizing text" && typeof msg.progress === "number") {
        const pct = Math.round(msg.progress * 100);
        onProgress?.({
          stage: "running-ocr",
          message: `${label} (${pct}%)`,
          progress: msg.progress,
        });
      }
    },
  });
}

async function extractTextFromPlainFile(
  file: File,
  options: ExtractFileOptions
): Promise<FileExtractionResult> {
  throwIfAborted(options.signal);
  options.onProgress?.({
    stage: "reading-text",
    message: `Reading ${file.name}…`,
  });
  const raw = await file.text();
  throwIfAborted(options.signal);
  const text = normalizeExtractedText(raw);
  if (!text) {
    throw new Error(`"${file.name}" appears to be empty.`);
  }
  return {
    text,
    method: "text",
    fileName: file.name,
  };
}

async function extractTextFromDocx(
  file: File,
  options: ExtractFileOptions
): Promise<FileExtractionResult> {
  throwIfAborted(options.signal);
  options.onProgress?.({
    stage: "reading-docx",
    message: `Extracting text from ${file.name}…`,
  });
  const arrayBuffer = await file.arrayBuffer();
  throwIfAborted(options.signal);

  const mammothModule = await import("mammoth");
  const mammothApi =
    "extractRawText" in mammothModule
      ? mammothModule
      : (mammothModule as unknown as { default: typeof mammothModule }).default;

  const result = await mammothApi.extractRawText({ arrayBuffer });
  throwIfAborted(options.signal);

  const text = normalizeExtractedText(result.value ?? "");
  if (!text) {
    throw new Error(
      `No readable text was found in "${file.name}". If the document only contains screenshots, upload those images or export as PDF.`
    );
  }

  return {
    text,
    method: "docx",
    fileName: file.name,
  };
}

async function extractTextFromImage(
  file: File,
  options: ExtractFileOptions
): Promise<FileExtractionResult> {
  throwIfAborted(options.signal);
  options.onProgress?.({
    stage: "running-ocr",
    message: `Loading OCR engine for ${file.name}…`,
    progress: 0,
  });

  const worker = await createOcrWorker(
    options.onProgress,
    `Scanning ${file.name} with OCR`
  );
  try {
    throwIfAborted(options.signal);
    const result = await worker.recognize(file);
    throwIfAborted(options.signal);
    const text = normalizeExtractedText(result.data?.text ?? "");
    if (!text) {
      throw new Error(
        `No legible text could be recognized in "${file.name}". Try a clearer screenshot or paste the text directly.`
      );
    }
    return {
      text,
      method: "ocr",
      fileName: file.name,
    };
  } finally {
    await worker.terminate().catch(() => {});
  }
}

async function extractTextFromPdf(
  file: File,
  options: ExtractFileOptions
): Promise<FileExtractionResult> {
  throwIfAborted(options.signal);
  options.onProgress?.({
    stage: "reading-pdf",
    message: `Opening ${file.name}…`,
  });

  const [pdfjs, workerAsset, arrayBuffer] = await Promise.all([
    import("pdfjs-dist"),
    import("pdfjs-dist/build/pdf.worker.min.mjs?url"),
    file.arrayBuffer(),
  ]);
  throwIfAborted(options.signal);

  if (!pdfjs.GlobalWorkerOptions.workerSrc) {
    pdfjs.GlobalWorkerOptions.workerSrc = workerAsset.default;
  }

  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(arrayBuffer),
  });
  let pdf: Awaited<typeof loadingTask.promise>;
  try {
    pdf = await loadingTask.promise;
  } catch (err) {
    const errName = err instanceof Error ? err.name : "";
    if (errName === "PasswordException") {
      throw new Error(
        `"${file.name}" is password-protected. Please unlock the PDF or paste the text directly.`
      );
    }
    if (errName === "InvalidPDFException") {
      throw new Error(
        `"${file.name}" could not be read as a valid PDF. Please check the file or paste the text directly.`
      );
    }
    throw err;
  }

  let ocrWorker: Awaited<ReturnType<typeof createOcrWorker>> | null = null;
  let ocrPageCount = 0;
  const pageTexts: string[] = [];
  let totalChars = 0;

  try {
    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
      throwIfAborted(options.signal);
      options.onProgress?.({
        stage: "reading-pdf",
        message: `Reading PDF page ${pageNum} of ${pdf.numPages}…`,
        progress: (pageNum - 1) / pdf.numPages,
      });

      const page = await pdf.getPage(pageNum);
      const content = await page.getTextContent();
      let pageText = joinPdfTextItems(content.items as PdfTextItemLike[]);

      const nonWhitespaceLen = pageText.replace(/\s+/g, "").length;
      if (
        nonWhitespaceLen < MIN_PDF_PAGE_TEXT_CHARS &&
        ocrPageCount < MAX_PDF_OCR_PAGES
      ) {
        if (typeof document !== "undefined") {
          if (!ocrWorker) {
            options.onProgress?.({
              stage: "running-ocr",
              message: `Scanned page detected on page ${pageNum}. Loading OCR engine…`,
            });
            ocrWorker = await createOcrWorker(
              options.onProgress,
              `Running OCR on PDF page ${pageNum} of ${pdf.numPages}`
            );
          } else {
            options.onProgress?.({
              stage: "running-ocr",
              message: `Running OCR on PDF page ${pageNum} of ${pdf.numPages}…`,
            });
          }

          const baseViewport = page.getViewport({ scale: 1 });
          const maxDim = Math.max(baseViewport.width, baseViewport.height, 1);
          const scale = Math.min(
            PDF_OCR_TARGET_SCALE,
            PDF_OCR_MAX_CANVAS_PX / maxDim
          );
          const viewport = page.getViewport({ scale: Math.max(1, scale) });

          const canvas = document.createElement("canvas");
          canvas.width = Math.ceil(viewport.width);
          canvas.height = Math.ceil(viewport.height);
          const canvasContext = canvas.getContext("2d");

          if (canvasContext) {
            try {
              await page.render({
                canvas,
                canvasContext,
                viewport,
              }).promise;
              throwIfAborted(options.signal);
              const ocrResult = await ocrWorker.recognize(canvas);
              const ocrText = normalizeExtractedText(ocrResult.data?.text ?? "");
              if (ocrText.length > pageText.length) {
                pageText = ocrText;
                ocrPageCount++;
              }
            } finally {
              canvas.width = 0;
              canvas.height = 0;
            }
          }
        }
      }

      if (pageText) {
        pageTexts.push(pageText);
        totalChars += pageText.length + 2;
      }

      page.cleanup();

      // Stop reading extra pages once we already have well past the editor limit
      if (totalChars >= MAX_INPUT_CHARS * 1.25) {
        break;
      }
    }
  } finally {
    if (ocrWorker) {
      await ocrWorker.terminate().catch(() => {});
    }
    await pdf.cleanup().catch(() => {});
    await loadingTask.destroy().catch(() => {});
  }

  const combined = normalizeExtractedText(pageTexts.join("\n\n"));
  if (!combined) {
    throw new Error(
      `No readable text was found in "${file.name}". If it is a password-protected or blank PDF, please unlock it or paste the text directly.`
    );
  }

  return {
    text: combined,
    method: ocrPageCount > 0 ? "pdf-ocr" : "pdf-text",
    fileName: file.name,
    pageCount: pdf.numPages,
    ocrPageCount,
  };
}

export async function extractTextFromFile(
  file: File,
  options: ExtractFileOptions = {}
): Promise<FileExtractionResult> {
  if (file.size > MAX_UPLOAD_FILE_BYTES) {
    const maxMb = Math.round(MAX_UPLOAD_FILE_BYTES / (1024 * 1024));
    throw new Error(
      `"${file.name}" exceeds the ${maxMb} MB browser processing limit.`
    );
  }

  const kind = detectFileKind(file);

  if (options.expectedKind && kind !== options.expectedKind) {
    const expectedLabel: Record<SupportedFileKind, string> = {
      pdf: "PDF (.pdf)",
      docx: "Word (.docx)",
      text: "text (.txt, .md, .csv, .log)",
      image: "image (.png, .jpg, .jpeg, .webp, .bmp)",
    };
    throw new Error(
      `"${file.name}" does not match the selected format. Please choose a ${expectedLabel[options.expectedKind]} file.`
    );
  }

  switch (kind) {
    case "text":
      return extractTextFromPlainFile(file, options);
    case "docx":
      return extractTextFromDocx(file, options);
    case "pdf":
      return extractTextFromPdf(file, options);
    case "image":
      return extractTextFromImage(file, options);
    case "unsupported-doc":
      throw new Error(
        `Legacy .doc files ("${file.name}") are not supported. Please save as .docx or .pdf, or paste the text directly.`
      );
    case "unsupported":
      throw new Error(
        `Unsupported file format ("${file.name}"). Please upload a PDF, Word (.docx), text (.txt, .md), or image (.png, .jpg) file.`
      );
  }
}
