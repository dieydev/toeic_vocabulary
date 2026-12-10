import * as XLSX from 'xlsx';
import mammoth from 'mammoth';
import type { ParsedImportRow } from '@/schemas/vocabulary';

export type SupportedDocumentExtension = 'pdf' | 'docx' | 'doc' | 'xlsx' | 'xls' | 'csv' | 'txt';

export interface ExtractionProgress {
  stage: 'validating' | 'extracting_text' | 'running_ocr' | 'parsing_rows' | 'deduplicating' | 'ready';
  percent: number;
  message: string;
}

export interface DocumentExtractionResult {
  fileName: string;
  fileType: SupportedDocumentExtension;
  mimeType: string;
  fileSizeBytes: number;
  isScannedPdf: boolean;
  ocrUsed: boolean;
  rawTextLength: number;
  rows: ParsedImportRow[];
  totalDetected: number;
  uniqueCount: number;
  duplicateInFileCount: number;
}

const MAX_FILE_BYTES = 25 * 1024 * 1024;
const ALLOWED_EXTENSIONS: SupportedDocumentExtension[] = ['pdf', 'docx', 'doc', 'xlsx', 'xls', 'csv', 'txt'];

export function getFileExtension(fileName: string): SupportedDocumentExtension | null {
  const ext = fileName.split('.').pop()?.toLowerCase() ?? '';
  return ALLOWED_EXTENSIONS.includes(ext as SupportedDocumentExtension)
    ? (ext as SupportedDocumentExtension)
    : null;
}

export function normalizeEnglishWord(raw: string): string {
  return raw
    .trim()
    .replace(/^[\d.\-*•()\s]+/, '')
    .replace(/[.,;:!?]+$/, '')
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

export function cleanDisplayWord(raw: string): string {
  return raw
    .trim()
    .replace(/^[\d.\-*•()\s]+/, '')
    .replace(/[.,;:!?]+$/, '')
    .replace(/\s+/g, ' ');
}

function isLikelyEnglishTerm(word: string): boolean {
  if (!word || word.length < 2 || word.length > 80) return false;
  if (!/[a-zA-Z]/.test(word)) return false;
  if (/^(word|vocabulary|english|stt|no|index|meaning|part of speech|example|từ vựng|nghĩa)$/i.test(word)) {
    return false;
  }
  return /^[a-zA-Z][a-zA-ZÀ-ÖØ-öø-ÿ0-9\s\-/'()]+$/.test(word);
}

const POS_PATTERN = /\((n|v|adj|adv|prep|conj|pron|det|phr\.?v|idiom|noun|verb|adjective|adverb)[^)]*\)/i;
const TABLE_ROW_WITH_IPA_PATTERN = /^(.+?)\s+((?:(?:n|v|adj|adv|prep|conj|pron|det)(?:,\s*)?)+)\s+(\/[^/]+\/(?:\s*\/[^/]+\/)?)\s+(.+)$/i;

export function parseVocabularyFromText(rawText: string): ParsedImportRow[] {
  const rawLines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 1);

  // Pre-merge wrapped continuation lines for MochiMochi-style PDF tables
  const lines: string[] = [];
  for (const rawLine of rawLines) {
    if (
      /^(1000 từ vựng TOEIC|mochidemy\.com|STT\s+Từ vựng|Giải thích loại từ)/i.test(rawLine)
    ) {
      continue;
    }
    if (lines.length > 0 && !/^\d{1,4}\s+/.test(rawLine) && /^(\(|[a-zà-ỹ])/i.test(rawLine) && !rawLine.includes('\t') && !rawLine.includes('|') && !/\s+(?:—|–|-|:)\s+/.test(rawLine) && !/\/[^/]+\//.test(rawLine) && lines[lines.length - 1]?.match(/^\d{1,4}\s+.+\/[^/]+\//)) {
      lines[lines.length - 1] = `${lines[lines.length - 1]} ${rawLine}`;
    } else {
      lines.push(rawLine);
    }
  }

  const rows: ParsedImportRow[] = [];
  const seen = new Set<string>();
  let idx = 0;

  for (const rawLine of lines) {
    // Strip leading index numbering like "1.", "12)", "[5]" or "1 ability ..."
    const line = rawLine.replace(/^(?:\[?\d{1,4}\]?(?:[.):-]|\s)+)\s*/, '').trim();
    if (!line) continue;

    let wordPart = '';
    let posPart = '';
    let meaningPart = '';
    let examplePart = '';

    const tableIpaMatch = line.match(TABLE_ROW_WITH_IPA_PATTERN);
    if (tableIpaMatch) {
      wordPart = tableIpaMatch[1] ?? '';
      posPart = tableIpaMatch[2] ?? '';
      meaningPart = tableIpaMatch[4] ?? '';
    } else if (line.includes('\t')) {
      const cols = line.split('\t').map((c) => c.trim());
      wordPart = cols[0] ?? '';
      if (cols.length === 2) {
        meaningPart = cols[1] ?? '';
      } else {
        posPart = cols[1] ?? '';
        meaningPart = cols[2] ?? '';
        examplePart = cols[3] ?? '';
      }
    } else if (line.includes('|')) {
      const cols = line.split('|').map((c) => c.trim());
      wordPart = cols[0] ?? '';
      if (cols.length === 2) {
        meaningPart = cols[1] ?? '';
      } else {
        posPart = cols[1] ?? '';
        meaningPart = cols[2] ?? '';
        examplePart = cols[3] ?? '';
      }
    } else {
      // Dash / colon / en-dash separated: "negotiate (v) - đàm phán" or "negotiate: đàm phán"
      const sepMatch = line.match(/^(.+?)\s+(?:—|–|-|:)\s+(.+)$/);
      if (sepMatch) {
        wordPart = sepMatch[1] ?? '';
        meaningPart = sepMatch[2] ?? '';
      } else {
        // Check if line contains comma-separated or slash-separated or pure word list
        const commaCols = line.split(',').map((c) => c.trim());
        if (commaCols.length >= 2 && isLikelyEnglishTerm(cleanDisplayWord(commaCols[0] ?? ''))) {
          wordPart = commaCols[0] ?? '';
          meaningPart = commaCols.slice(1).join(', ');
        } else {
          wordPart = line;
        }
      }
    }

    // Extract POS embedded in wordPart like "negotiate (v)" or "negotiate /nɪˈɡəʊʃieɪt/ (v)"
    wordPart = wordPart.replace(/\/[^/]{2,40}\//g, ' ').trim();
    const posMatch = wordPart.match(POS_PATTERN);
    if (posMatch) {
      if (!posPart) posPart = posMatch[1] ?? '';
      wordPart = wordPart.replace(POS_PATTERN, ' ').trim();
    }

    const displayWord = cleanDisplayWord(wordPart);
    const normalized = normalizeEnglishWord(displayWord);
    if (!isLikelyEnglishTerm(displayWord) || !normalized) continue;

    idx += 1;
    const isDup = seen.has(normalized);
    seen.add(normalized);

    rows.push({
      id: `row-${idx}-${normalized.replace(/\s+/g, '_')}`,
      row_index: idx,
      word: displayWord,
      normalized_word: normalized,
      part_of_speech: posPart.trim(),
      meaning_vi: meaningPart.trim(),
      example_en: examplePart.trim(),
      is_duplicate_in_file: isDup,
      selected: !isDup,
    });
  }

  return rows;
}

export function parseVocabularyFromMatrix(matrix: unknown[][]): ParsedImportRow[] {
  if (matrix.length === 0) return [];
  const firstRow = (matrix[0] ?? []).map((c) => String(c ?? '').trim().toLowerCase());

  let wordCol = firstRow.findIndex((h) => /(word|vocab|english|term|từ|tu vung)/i.test(h));
  const posCol = firstRow.findIndex((h) => /(pos|part|type|loại|loai)/i.test(h));
  let meaningCol = firstRow.findIndex((h) => /(meaning|vietnamese|trans|nghĩa|nghia|định nghĩa)/i.test(h));
  const exampleCol = firstRow.findIndex((h) => /(example|sentence|ví dụ|vi du)/i.test(h));

  const hasHeader = wordCol !== -1 || meaningCol !== -1;
  if (wordCol === -1) {
    // Handle optional STT column at index 0
    const col0Sample = String(matrix[hasHeader ? 1 : 0]?.[0] ?? '').trim();
    wordCol = /^\d+$/.test(col0Sample) ? 1 : 0;
  }
  if (meaningCol === -1) meaningCol = wordCol + 1;

  const startRow = hasHeader ? 1 : 0;
  const rows: ParsedImportRow[] = [];
  const seen = new Set<string>();
  let idx = 0;

  for (let r = startRow; r < matrix.length; r += 1) {
    const row = matrix[r];
    if (!row || row.length === 0) continue;
    const rawWord = String(row[wordCol] ?? '').trim();
    const displayWord = cleanDisplayWord(rawWord.replace(POS_PATTERN, ''));
    const normalized = normalizeEnglishWord(displayWord);
    if (!isLikelyEnglishTerm(displayWord) || !normalized) continue;

    const posMatch = rawWord.match(POS_PATTERN);
    const posVal =
      (posCol >= 0 ? String(row[posCol] ?? '').trim() : '') || (posMatch ? posMatch[1] ?? '' : '');
    const meaningVal = meaningCol >= 0 ? String(row[meaningCol] ?? '').trim() : '';
    const exampleVal = exampleCol >= 0 ? String(row[exampleCol] ?? '').trim() : '';

    idx += 1;
    const isDup = seen.has(normalized);
    seen.add(normalized);

    rows.push({
      id: `row-${idx}-${normalized.replace(/\s+/g, '_')}`,
      row_index: idx,
      word: displayWord,
      normalized_word: normalized,
      part_of_speech: posVal,
      meaning_vi: meaningVal,
      example_en: exampleVal,
      is_duplicate_in_file: isDup,
      selected: !isDup,
    });
  }

  return rows;
}

async function extractPdfTextOrOcr(
  arrayBuffer: ArrayBuffer,
  onProgress?: (p: ExtractionProgress) => void,
): Promise<{ text: string; isScannedPdf: boolean; ocrUsed: boolean }> {
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    'pdfjs-dist/build/pdf.worker.min.mjs',
    import.meta.url,
  ).toString();

  const loadingTask = pdfjs.getDocument({ data: new Uint8Array(arrayBuffer) });
  const pdf = await loadingTask.promise;
  const numPages = pdf.numPages;

  let combinedText = '';
  for (let p = 1; p <= numPages; p += 1) {
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();
    const linesMap = new Map<number, string[]>();
    for (const item of content.items) {
      if ('str' in item && item.str.trim()) {
        const y = Math.round(('transform' in item && Array.isArray(item.transform) ? item.transform[5] : 0) / 4) * 4;
        const arr = linesMap.get(y) ?? [];
        arr.push(item.str);
        linesMap.set(y, arr);
      }
    }
    const pageLines = [...linesMap.entries()]
      .sort((a, b) => b[0] - a[0])
      .map(([, tokens]) => tokens.join(' ').trim());
    combinedText += `${pageLines.join('\n')}\n`;

    onProgress?.({
      stage: 'extracting_text',
      percent: Math.round((p / numPages) * 45) + 15,
      message: `Đang đọc lớp văn bản PDF (${p}/${numPages} trang)...`,
    });
  }

  const meaningfulChars = combinedText.replace(/\s+/g, '').length;
  const avgCharsPerPage = meaningfulChars / Math.max(1, numPages);

  // Scanned PDF detection: fewer than 35 non-whitespace chars per page on average
  if (avgCharsPerPage >= 35) {
    return { text: combinedText, isScannedPdf: false, ocrUsed: false };
  }

  // Fallback to Tesseract OCR for scanned PDF
  onProgress?.({
    stage: 'running_ocr',
    percent: 55,
    message: 'Phát hiện PDF dạng scan. Đang khởi động OCR nhận diện chữ...',
  });

  const { createWorker } = await import('tesseract.js');
  const worker = await createWorker('eng');
  let ocrText = '';

  try {
    for (let p = 1; p <= numPages; p += 1) {
      const page = await pdf.getPage(p);
      const viewport = page.getViewport({ scale: 2.0 });
      const canvas = document.createElement('canvas');
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        await page.render({ canvasContext: ctx, viewport, canvas }).promise;
        const {
          data: { text },
        } = await worker.recognize(canvas);
        ocrText += `${text}\n`;
      }
      onProgress?.({
        stage: 'running_ocr',
        percent: 55 + Math.round((p / numPages) * 35),
        message: `Đang OCR trang ${p}/${numPages}...`,
      });
    }
  } finally {
    await worker.terminate();
  }

  return { text: ocrText, isScannedPdf: true, ocrUsed: true };
}

export async function extractVocabularyFromFile(
  file: File,
  onProgress?: (progress: ExtractionProgress) => void,
): Promise<DocumentExtractionResult> {
  onProgress?.({ stage: 'validating', percent: 5, message: 'Đang kiểm tra định dạng và dung lượng tệp...' });

  const ext = getFileExtension(file.name);
  if (!ext) {
    throw new Error('Định dạng file không được hỗ trợ. Vui lòng chọn PDF, Word (.docx), Excel (.xlsx/.xls), CSV hoặc TXT.');
  }
  if (file.size <= 0) {
    throw new Error('File tải lên đang bị rỗng.');
  }
  if (file.size > MAX_FILE_BYTES) {
    throw new Error('Dung lượng file vượt quá giới hạn 25 MB.');
  }

  const buffer = await file.arrayBuffer();
  let isScannedPdf = false;
  let ocrUsed = false;
  let rawText = '';
  let rows: ParsedImportRow[] = [];

  onProgress?.({ stage: 'extracting_text', percent: 20, message: `Đang trích xuất nội dung từ tệp .${ext}...` });

  if (ext === 'txt') {
    rawText = new TextDecoder('utf-8').decode(buffer);
    rows = parseVocabularyFromText(rawText);
  } else if (ext === 'csv' || ext === 'xlsx' || ext === 'xls') {
    const workbook = XLSX.read(buffer, { type: 'array' });
    const firstSheetName = workbook.SheetNames[0];
    if (!firstSheetName) {
      throw new Error('Tệp bảng tính không có dữ liệu sheet nào.');
    }
    const sheet = workbook.Sheets[firstSheetName];
    if (!sheet) {
      throw new Error('Không thể đọc dữ liệu sheet đầu tiên trong tệp bảng tính.');
    }
    const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, blankrows: false });
    rawText = matrix.map((r) => r.join(' ')).join('\n');
    rows = parseVocabularyFromMatrix(matrix);
  } else if (ext === 'docx' || ext === 'doc') {
    const result = await mammoth.extractRawText({ arrayBuffer: buffer });
    rawText = result.value ?? '';
    rows = parseVocabularyFromText(rawText);
  } else if (ext === 'pdf') {
    const pdfRes = await extractPdfTextOrOcr(buffer, onProgress);
    rawText = pdfRes.text;
    isScannedPdf = pdfRes.isScannedPdf;
    ocrUsed = pdfRes.ocrUsed;
    rows = parseVocabularyFromText(rawText);
  }

  onProgress?.({ stage: 'deduplicating', percent: 92, message: 'Đang chuẩn hóa và phát hiện từ trùng...' });

  const duplicateInFileCount = rows.filter((r) => r.is_duplicate_in_file).length;
  const uniqueCount = rows.length - duplicateInFileCount;

  onProgress?.({
    stage: 'ready',
    percent: 100,
    message: `Trích xuất hoàn tất: ${uniqueCount} từ duy nhất (${duplicateInFileCount} từ trùng).`,
  });

  return {
    fileName: file.name,
    fileType: ext,
    mimeType: file.type || 'application/octet-stream',
    fileSizeBytes: file.size,
    isScannedPdf,
    ocrUsed,
    rawTextLength: rawText.length,
    rows,
    totalDetected: rows.length,
    uniqueCount,
    duplicateInFileCount,
  };
}
