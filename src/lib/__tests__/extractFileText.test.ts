import { afterEach, describe, expect, it, vi } from "vitest";
import { MAX_UPLOAD_FILE_BYTES } from "@/config";
import { analyze } from "@/engine/index";
import {
  detectFileKind,
  extractTextFromFile,
  formatExtractionMethodBadge,
  joinPdfTextItems,
  normalizeExtractedText,
} from "@/lib/extractFileText";

const mockExtractRawText = vi.fn();
const mockGetDocument = vi.fn();
const mockCreateWorker = vi.fn();

vi.mock("mammoth", () => ({
  default: {
    extractRawText: (...args: unknown[]) => mockExtractRawText(...args),
  },
  extractRawText: (...args: unknown[]) => mockExtractRawText(...args),
}));

vi.mock("pdfjs-dist", () => ({
  GlobalWorkerOptions: { workerSrc: "" },
  getDocument: (...args: unknown[]) => mockGetDocument(...args),
}));

vi.mock("pdfjs-dist/build/pdf.worker.min.mjs?url", () => ({
  default: "/mock-pdf.worker.min.mjs",
}));

vi.mock("tesseract.js", () => ({
  createWorker: (...args: unknown[]) => mockCreateWorker(...args),
}));

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

describe("detectFileKind", () => {
  it("identifies supported PDF, DOCX, text, and image files by extension or MIME type", () => {
    expect(detectFileKind({ name: "brief.pdf", type: "" })).toBe("pdf");
    expect(detectFileKind({ name: "scan", type: "application/pdf" })).toBe("pdf");
    expect(detectFileKind({ name: "scope.DOCX", type: "" })).toBe("docx");
    expect(detectFileKind({ name: "notes.txt", type: "text/plain" })).toBe("text");
    expect(detectFileKind({ name: "brief.md", type: "" })).toBe("text");
    expect(detectFileKind({ name: "whatsapp.png", type: "image/png" })).toBe(
      "image"
    );
    expect(detectFileKind({ name: "email.jpeg", type: "" })).toBe("image");
  });

  it("flags legacy .doc and unsupported formats cleanly", () => {
    expect(detectFileKind({ name: "old-brief.doc", type: "" })).toBe(
      "unsupported-doc"
    );
    expect(detectFileKind({ name: "archive.zip", type: "application/zip" })).toBe(
      "unsupported"
    );
  });
});

describe("normalizeExtractedText & joinPdfTextItems", () => {
  it("normalizes line endings and collapses excess blank lines", () => {
    expect(
      normalizeExtractedText("  Line 1  \r\n\r\n\r\n\r\nLine 2\t \rLine 3  ")
    ).toBe("Line 1\n\nLine 2\nLine 3");
  });

  it("reconstructs PDF lines from Y-coordinates and hasEOL flags", () => {
    const joined = joinPdfTextItems([
      { str: "Build a", transform: [1, 0, 0, 1, 10, 700] },
      { str: "5-page website.", transform: [1, 0, 0, 1, 60, 700], hasEOL: true },
      { str: "Budget is ₹30,000.", transform: [1, 0, 0, 1, 10, 680] },
    ]);
    expect(joined).toBe("Build a 5-page website.\nBudget is ₹30,000.");
  });
});

describe("extractTextFromFile", () => {
  it("extracts plain text files and preserves exact verbatim quotes for analyze()", async () => {
    const content =
      "We need a 5 page website with a contact form. Budget is ₹40,000, launch by 2027-02-15.\r\n";
    const file = new File([content], "client-brief.txt", {
      type: "text/plain",
    });

    const result = await extractTextFromFile(file);
    expect(result.method).toBe("text");
    expect(result.fileName).toBe("client-brief.txt");
    expect(result.text).toBe(
      "We need a 5 page website with a contact form. Budget is ₹40,000, launch by 2027-02-15."
    );

    const analysis = analyze(result.text);
    expect(analysis.guard.dropped).toHaveLength(0);
    expect(
      analysis.findings.some(
        (f) => f.label === "confirmed" && f.category === "budget"
      )
    ).toBe(true);
  });

  it("extracts .docx documents via mammoth", async () => {
    mockExtractRawText.mockResolvedValue({
      value: "Need a mobile app with login.\n\nBudget is $5,000.",
      messages: [],
    });

    const file = new File([new Uint8Array([1, 2, 3])], "proposal.docx", {
      type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    });
    const result = await extractTextFromFile(file);

    expect(mockExtractRawText).toHaveBeenCalledTimes(1);
    expect(result.method).toBe("docx");
    expect(result.text).toBe("Need a mobile app with login.\n\nBudget is $5,000.");
  });

  it("extracts text-based PDFs via pdfjs-dist without invoking Tesseract OCR", async () => {
    const mockPage = {
      getTextContent: vi.fn().mockResolvedValue({
        items: [
          {
            str: "Need a 6 page clinic website with booking form.",
            transform: [1, 0, 0, 1, 10, 700],
            hasEOL: true,
          },
          {
            str: "Budget is ₹35,000.",
            transform: [1, 0, 0, 1, 10, 680],
          },
        ],
      }),
      cleanup: vi.fn(),
    };
    const mockPdf = {
      numPages: 1,
      getPage: vi.fn().mockResolvedValue(mockPage),
      cleanup: vi.fn().mockResolvedValue(undefined),
    };
    const mockDestroy = vi.fn().mockResolvedValue(undefined);
    mockGetDocument.mockReturnValue({
      promise: Promise.resolve(mockPdf),
      destroy: mockDestroy,
    });

    const file = new File([new Uint8Array([0x25, 0x50, 0x44, 0x46])], "rfp.pdf", {
      type: "application/pdf",
    });
    const result = await extractTextFromFile(file);

    expect(result.method).toBe("pdf-text");
    expect(result.pageCount).toBe(1);
    expect(result.ocrPageCount).toBe(0);
    expect(result.text).toContain("Need a 6 page clinic website with booking form.");
    expect(mockCreateWorker).not.toHaveBeenCalled();
    expect(mockPdf.cleanup).toHaveBeenCalledTimes(1);
    expect(mockDestroy).toHaveBeenCalledTimes(1);
  });

  it("falls back to Tesseract.js OCR when a PDF page has no text layer", async () => {
    const mockCanvas = {
      width: 0,
      height: 0,
      getContext: vi.fn().mockReturnValue({}),
    };
    vi.stubGlobal("document", {
      createElement: vi.fn().mockReturnValue(mockCanvas),
    });

    const mockWorker = {
      recognize: vi.fn().mockResolvedValue({
        data: {
          text: "Scanned brief: Need a logo and 3 page brochure. Budget $1,200.",
        },
      }),
      terminate: vi.fn().mockResolvedValue(undefined),
    };
    mockCreateWorker.mockResolvedValue(mockWorker);

    const mockPage = {
      getTextContent: vi.fn().mockResolvedValue({ items: [] }),
      getViewport: vi.fn().mockReturnValue({ width: 600, height: 800 }),
      render: vi.fn().mockReturnValue({ promise: Promise.resolve() }),
      cleanup: vi.fn(),
    };
    const mockPdf = {
      numPages: 1,
      getPage: vi.fn().mockResolvedValue(mockPage),
      cleanup: vi.fn().mockResolvedValue(undefined),
    };
    mockGetDocument.mockReturnValue({
      promise: Promise.resolve(mockPdf),
      destroy: vi.fn().mockResolvedValue(undefined),
    });

    const file = new File([new Uint8Array([1, 2, 3])], "scanned.pdf", {
      type: "application/pdf",
    });
    const result = await extractTextFromFile(file);

    expect(result.method).toBe("pdf-ocr");
    expect(result.ocrPageCount).toBe(1);
    expect(result.text).toBe(
      "Scanned brief: Need a logo and 3 page brochure. Budget $1,200."
    );
    expect(mockCreateWorker).toHaveBeenCalledTimes(1);
    expect(mockWorker.recognize).toHaveBeenCalledWith(mockCanvas);
    expect(mockWorker.terminate).toHaveBeenCalledTimes(1);
  });

  it("runs Tesseract.js OCR on uploaded images and reports progress", async () => {
    const mockWorker = {
      recognize: vi.fn().mockResolvedValue({
        data: { text: "WhatsApp screenshot: Need landing page by 2027-03-01" },
      }),
      terminate: vi.fn().mockResolvedValue(undefined),
    };
    mockCreateWorker.mockImplementation(
      async (
        _lang: string,
        _oem: number,
        opts?: { logger?: (m: { status: string; progress: number }) => void }
      ) => {
        opts?.logger?.({ status: "recognizing text", progress: 0.5 });
        return mockWorker;
      }
    );

    const progresses: string[] = [];
    const file = new File([new Uint8Array([1, 2, 3])], "chat.png", {
      type: "image/png",
    });
    const result = await extractTextFromFile(file, {
      onProgress: (p) => progresses.push(p.message),
    });

    expect(result.method).toBe("ocr");
    expect(result.text).toBe(
      "WhatsApp screenshot: Need landing page by 2027-03-01"
    );
    expect(progresses.some((m) => m.includes("50%"))).toBe(true);
    expect(mockWorker.terminate).toHaveBeenCalledTimes(1);
  });

  it("rejects oversized files, legacy .doc files, and unsupported formats", async () => {
    const bigFile = {
      name: "huge.pdf",
      type: "application/pdf",
      size: MAX_UPLOAD_FILE_BYTES + 1,
    } as File;
    await expect(extractTextFromFile(bigFile)).rejects.toThrow(/20 MB/);

    const docFile = new File(["abc"], "legacy.doc", {
      type: "application/msword",
    });
    await expect(extractTextFromFile(docFile)).rejects.toThrow(/\.docx/);

    const zipFile = new File(["abc"], "files.zip", {
      type: "application/zip",
    });
    await expect(extractTextFromFile(zipFile)).rejects.toThrow(
      /Unsupported file format/
    );

    const txtFile = new File(["hello world"], "notes.txt", {
      type: "text/plain",
    });
    await expect(
      extractTextFromFile(txtFile, { expectedKind: "pdf" })
    ).rejects.toThrow(/PDF \(\.pdf\)/);
    await expect(
      extractTextFromFile(txtFile, { expectedKind: "docx" })
    ).rejects.toThrow(/Word \(\.docx\)/);
    await expect(
      extractTextFromFile(txtFile, { expectedKind: "image" })
    ).rejects.toThrow(/image/i);
  });

  it("formats human-readable method badges", () => {
    expect(formatExtractionMethodBadge("pdf-text")).toBe("PDF text");
    expect(formatExtractionMethodBadge("pdf-ocr")).toBe("PDF + OCR");
    expect(formatExtractionMethodBadge("docx")).toBe("Word (.docx)");
    expect(formatExtractionMethodBadge("ocr")).toBe("Image OCR");
    expect(formatExtractionMethodBadge("text")).toBe("Text file");
  });
});
