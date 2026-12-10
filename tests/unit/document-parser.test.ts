import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import * as XLSX from 'xlsx';
import {
  extractVocabularyFromFile,
  normalizeEnglishWord,
  parseVocabularyFromMatrix,
  parseVocabularyFromText,
} from '@/lib/document-parser';

describe('Document Parser & 1,250-Word Import Normalization', () => {
  it('parses 1,250 TOEIC words from TXT and detects duplicates cleanly', () => {
    const lines: string[] = [];
    for (let i = 1; i <= 1250; i += 1) {
      lines.push(`${i}. word${i} (n) - nghĩa tiếng Việt ${i}`);
    }
    // Add 3 duplicate entries with mixed casing and extra spacing
    lines.push('  WORD1 (n) - nghĩa trùng 1');
    lines.push('word250 - nghĩa trùng 2');

    const rows = parseVocabularyFromText(lines.join('\n'));
    const unique = rows.filter((r) => !r.is_duplicate_in_file);
    const duplicates = rows.filter((r) => r.is_duplicate_in_file);

    expect(rows.length).toBe(1252);
    expect(unique.length).toBe(1250);
    expect(duplicates.length).toBe(2);
    expect(unique[0]?.word).toBe('word1');
    expect(unique[0]?.part_of_speech).toBe('n');
    expect(unique[0]?.meaning_vi).toBe('nghĩa tiếng Việt 1');
  });

  it('normalizes English words consistently', () => {
    expect(normalizeEnglishWord('  12. Negotiate, ')).toBe('negotiate');
    expect(normalizeEnglishWord('  Accounts   Payable; ')).toBe('accounts payable');
  });

  it('parses Excel/CSV matrix headers accurately', () => {
    const matrix = [
      ['STT', 'Word', 'POS', 'Meaning', 'Example'],
      [1, 'reimburse', 'v', 'hoàn trả chi phí', 'The company will reimburse travel expenses.'],
      [2, 'itinerary', 'n', 'lịch trình chuyến đi', 'Please check your flight itinerary.'],
      [3, 'Reimburse', 'v', 'trùng', ''],
    ];
    const rows = parseVocabularyFromMatrix(matrix);
    expect(rows).toHaveLength(3);
    expect(rows[0]?.word).toBe('reimburse');
    expect(rows[0]?.example_en).toContain('reimburse travel expenses');
    expect(rows[2]?.is_duplicate_in_file).toBe(true);
  });

  it('extracts vocabulary from real XLSX workbook File buffer', async () => {
    const ws = XLSX.utils.aoa_to_sheet([
      ['English Word', 'Meaning'],
      ['procurement', 'mua sắm vật tư'],
      ['compliance', 'sự tuân thủ'],
    ]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'TOEIC');
    const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
    const file = new File([out], 'toeic-sample.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });

    const result = await extractVocabularyFromFile(file);
    expect(result.fileType).toBe('xlsx');
    expect(result.uniqueCount).toBe(2);
    expect(result.rows[0]?.word).toBe('procurement');
  });

  it('rejects unsupported file types cleanly', async () => {
    const file = new File(['hello'], 'image.png', { type: 'image/png' });
    await expect(extractVocabularyFromFile(file)).rejects.toThrow('không được hỗ trợ');
  });

  it('handles PDF with text layer and scanned PDF OCR fallback (mock adapter for pdfjs & tesseract)', async () => {
    vi.resetModules();

    // Test 1: PDF with text layer
    vi.doMock('pdfjs-dist', () => ({
      GlobalWorkerOptions: { workerSrc: '' },
      getDocument: () => ({
        promise: Promise.resolve({
          numPages: 1,
          getPage: async () => ({
            getTextContent: async () => ({
              items: [
                { str: 'negotiate - đàm phán thỏa thuận hợp đồng thương mại quốc tế', transform: [1, 0, 0, 1, 0, 700] },
                { str: 'subsidiary - công ty con trực thuộc tập đoàn đa quốc gia', transform: [1, 0, 0, 1, 0, 680] },
              ],
            }),
          }),
        }),
      }),
    }));

    const { extractVocabularyFromFile: extractTextPdf } = await import('@/lib/document-parser');
    const pdfFile = new File([new Uint8Array([0x25, 0x50, 0x44, 0x46])], 'text-layer.pdf', {
      type: 'application/pdf',
    });
    const textPdfRes = await extractTextPdf(pdfFile);
    expect(textPdfRes.isScannedPdf).toBe(false);
    expect(textPdfRes.ocrUsed).toBe(false);
    expect(textPdfRes.uniqueCount).toBe(2);

    // Test 2: Scanned PDF triggers Tesseract OCR fallback
    vi.resetModules();
    vi.doMock('pdfjs-dist', () => ({
      GlobalWorkerOptions: { workerSrc: '' },
      getDocument: () => ({
        promise: Promise.resolve({
          numPages: 1,
          getPage: async () => ({
            getTextContent: async () => ({ items: [] }),
            getViewport: () => ({ width: 400, height: 600 }),
            render: () => ({ promise: Promise.resolve() }),
          }),
        }),
      }),
    }));
    vi.doMock('tesseract.js', () => ({
      createWorker: async () => ({
        recognize: async () => ({
          data: { text: '1. reimburse - hoàn trả\n2. appraisal - đánh giá' },
        }),
        terminate: async () => undefined,
      }),
    }));

    // Mock canvas 2d context for jsdom
    const origGetContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = (() => ({})) as unknown as typeof origGetContext;

    const { extractVocabularyFromFile: extractScanPdf } = await import('@/lib/document-parser');
    const scanFile = new File([new Uint8Array([0x25, 0x50, 0x44, 0x46])], 'scanned.pdf', {
      type: 'application/pdf',
    });
    const scanRes = await extractScanPdf(scanFile);
    HTMLCanvasElement.prototype.getContext = origGetContext;

    expect(scanRes.isScannedPdf).toBe(true);
    expect(scanRes.ocrUsed).toBe(true);
    expect(scanRes.uniqueCount).toBe(2);
    expect(scanRes.rows[0]?.word).toBe('reimburse');
  });

  it('parses MochiMochi 5-column PDF OCR format and validates bundled 1000-word CSV + SQL seed', async () => {
    const samplePdfOcr = [
      '1000 từ vựng TOEIC thông dụng nhất MochiMochi',
      'STT Từ vựng Loại từ Phiên âm Nghĩa của từ',
      '1 ability n /əˈbɪl.ə.t̬i/ năng lực, khả năng',
      '4 access n, v /ˈæk.ses/ quyền truy cập, sự tiếp cận; truy cập',
      '19 adapter n /əˈdæp.tɚ/ thiết bị chuyển đổi',
      '(để phù hợp hơn)',
      'mochidemy.com 1',
    ].join('\n');

    const parsed = parseVocabularyFromText(samplePdfOcr);
    expect(parsed).toHaveLength(3);
    expect(parsed[0]?.word).toBe('ability');
    expect(parsed[0]?.part_of_speech).toBe('n');
    expect(parsed[0]?.meaning_vi).toBe('năng lực, khả năng');
    expect(parsed[2]?.meaning_vi).toContain('(để phù hợp hơn)');

    const csvPath = path.resolve(process.cwd(), 'public/data/1000-toeic-mochimochi.csv');
    const csvBytes = fs.readFileSync(csvPath);
    const csvFile = new File([csvBytes], '1000-toeic-mochimochi.csv', { type: 'text/csv' });
    const extracted = await extractVocabularyFromFile(csvFile);
    expect(extracted.totalDetected).toBe(1000);
    expect(extracted.uniqueCount).toBe(999);
    expect(extracted.duplicateInFileCount).toBe(1);

    const sqlPath = path.resolve(process.cwd(), 'supabase/migrations/0005_seed_1000_toeic_words.sql');
    const sql = fs.readFileSync(sqlPath, 'utf8');
    expect(sql).toContain('11111111-1111-4111-8111-111111111000');
    expect(sql).toContain("'ability'");
    expect(sql).toContain("'zone'");
  });
});
