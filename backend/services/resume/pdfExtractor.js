const { PDFParse, PasswordException, InvalidPDFException, FormatError } = require("pdf-parse");
const { ResumeProcessingError } = require("./resumeErrors");

const MIN_READABLE_ALNUM_CHARS = 50;

const normalizeExtractedPdfText = (rawText) =>
  String(rawText || "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

const countAlphanumericChars = (text) => (text.match(/[a-zA-Z0-9]/g) || []).length;

/**
 * Extract readable text from a validated PDF buffer using pdf-parse v2 (`PDFParse`).
 * Handles encrypted, malformed, and scanned/image-only PDFs gracefully.
 */
const extractTextFromPdfBuffer = async (
  buffer,
  {
    parserFactory = (opts) => new PDFParse(opts),
    minReadableChars = MIN_READABLE_ALNUM_CHARS,
  } = {}
) => {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new ResumeProcessingError({
      message: "Cannot extract text from an empty PDF buffer.",
      code: "EMPTY_FILE",
      statusCode: 400,
    });
  }

  let parser;
  try {
    parser = parserFactory({ data: new Uint8Array(buffer) });
    const result = await parser.getText();
    const text = normalizeExtractedPdfText(result?.text);
    const pageCount = Number(result?.total || result?.pages?.length || 0);

    if (countAlphanumericChars(text) < minReadableChars) {
      throw new ResumeProcessingError({
        message:
          "No readable text could be extracted from this PDF. Scanned or image-only PDFs are not supported; please upload a text-based PDF.",
        code: "SCANNED_OR_EMPTY_PDF",
        statusCode: 422,
      });
    }

    return {
      text,
      pageCount: Number.isFinite(pageCount) && pageCount > 0 ? pageCount : 1,
    };
  } catch (err) {
    if (err instanceof ResumeProcessingError) {
      throw err;
    }

    const errName = err?.name || "";
    const msg = String(err?.message || "").toLowerCase();

    if (
      err instanceof PasswordException ||
      errName === "PasswordException" ||
      msg.includes("password") ||
      msg.includes("encrypted")
    ) {
      throw new ResumeProcessingError({
        message:
          "Encrypted or password-protected PDFs cannot be processed. Please upload an unlocked PDF.",
        code: "ENCRYPTED_PDF",
        statusCode: 422,
        cause: err,
      });
    }

    if (
      err instanceof InvalidPDFException ||
      err instanceof FormatError ||
      errName === "InvalidPDFException" ||
      errName === "FormatError" ||
      msg.includes("invalid pdf") ||
      msg.includes("xref")
    ) {
      throw new ResumeProcessingError({
        message: "The uploaded PDF appears to be corrupted or malformed.",
        code: "MALFORMED_PDF",
        statusCode: 422,
        cause: err,
      });
    }

    throw new ResumeProcessingError({
      message: "Failed to extract text from the uploaded PDF.",
      code: "PDF_EXTRACTION_FAILED",
      statusCode: 422,
      cause: err,
    });
  } finally {
    if (parser && typeof parser.destroy === "function") {
      try {
        await parser.destroy();
      } catch {
        // ignore cleanup failure
      }
    }
  }
};

module.exports = {
  MIN_READABLE_ALNUM_CHARS,
  normalizeExtractedPdfText,
  extractTextFromPdfBuffer,
};
