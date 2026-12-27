import {
  STAGE_CONFIG,
  type FillInBlankMode,
  type QuestionType,
  type Stage,
} from '../constants/game.js';
import { createQuestionSchema, type CreateQuestionInput } from '../schemas/admin.js';

export type QuestionImportFormat = 'csv' | 'json';

export interface ParsedImportRowError {
  rowNumber: number;
  message: string;
  previewText?: string;
}

export interface QuestionImportResult {
  format: QuestionImportFormat;
  totalRows: number;
  valid: CreateQuestionInput[];
  invalid: ParsedImportRowError[];
}

export interface ResolveImportUrlResult {
  fetchUrl: string;
  sourceKind: 'google-sheet' | 'google-drive' | 'direct';
}

const GOOGLE_DRIVE_FILE_ID_RE = /^[a-zA-Z0-9_-]{10,120}$/;

/**
 * Extracts a Google Drive file ID from common share/view/download/thumbnail URLs.
 * Returns null for folders, Google Docs/Sheets, or non-Drive URLs.
 */
export function extractGoogleDriveFileId(rawUrl: string): string | null {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;

  const host = parsed.hostname.toLowerCase();

  if (host === 'drive.google.com') {
    if (/^\/drive\/(?:u\/\d+\/)?folders\//.test(parsed.pathname)) return null;
    const fileMatch = parsed.pathname.match(/^\/file\/(?:u\/\d+\/)?d\/([a-zA-Z0-9_-]+)/);
    if (fileMatch && GOOGLE_DRIVE_FILE_ID_RE.test(fileMatch[1])) return fileMatch[1];
    const idParam = parsed.searchParams.get('id');
    if (idParam && GOOGLE_DRIVE_FILE_ID_RE.test(idParam)) return idParam;
    return null;
  }

  if (host === 'drive.usercontent.google.com') {
    const idParam = parsed.searchParams.get('id');
    if (idParam && GOOGLE_DRIVE_FILE_ID_RE.test(idParam)) return idParam;
    return null;
  }

  if (host === 'lh3.googleusercontent.com') {
    const dMatch = parsed.pathname.match(/^\/d\/([a-zA-Z0-9_-]+)/);
    if (dMatch && GOOGLE_DRIVE_FILE_ID_RE.test(dMatch[1])) return dMatch[1];
    return null;
  }

  return null;
}

export function resolveQuestionImportUrl(rawUrl: string): ResolveImportUrlResult {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Please enter a valid http:// or https:// URL.');
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Only http:// and https:// links are supported.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('URLs with embedded credentials are not allowed.');
  }

  const host = parsed.hostname.toLowerCase();

  // Google Sheets -> export CSV (preserving gid if present)
  if (host === 'docs.google.com') {
    const sheetMatch = parsed.pathname.match(/^\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/);
    if (sheetMatch) {
      const sheetId = sheetMatch[1];
      const gidFromQuery = parsed.searchParams.get('gid');
      const gidFromHash = parsed.hash.match(/gid=(\d+)/)?.[1] ?? null;
      const gid = gidFromQuery || gidFromHash;
      const exportUrl = new URL(`https://docs.google.com/spreadsheets/d/${sheetId}/export`);
      exportUrl.searchParams.set('format', 'csv');
      if (gid && /^\d+$/.test(gid)) {
        exportUrl.searchParams.set('gid', gid);
      }
      return { fetchUrl: exportUrl.toString(), sourceKind: 'google-sheet' };
    }
    if (/^\/document\/d\//.test(parsed.pathname)) {
      throw new Error(
        'Google Docs links are not supported directly. Export or share as a Google Sheet, CSV, or JSON file.',
      );
    }
  }

  // Google Drive -> direct download URL
  if (host === 'drive.google.com') {
    if (/^\/drive\/(?:u\/\d+\/)?folders\//.test(parsed.pathname)) {
      throw new Error(
        'Google Drive folder links are not supported. Paste the link to a specific CSV, JSON, or Google Sheet file.',
      );
    }
    const fileMatch = parsed.pathname.match(/^\/file\/d\/([a-zA-Z0-9_-]+)/);
    const idParam = parsed.searchParams.get('id');
    const fileId = fileMatch?.[1] || (idParam && /^[a-zA-Z0-9_-]+$/.test(idParam) ? idParam : null);
    if (fileId) {
      const dlUrl = new URL('https://drive.google.com/uc');
      dlUrl.searchParams.set('export', 'download');
      dlUrl.searchParams.set('id', fileId);
      return { fetchUrl: dlUrl.toString(), sourceKind: 'google-drive' };
    }
  }

  return { fetchUrl: parsed.toString(), sourceKind: 'direct' };
}

function normalizeKey(key: string): string {
  return key
    .replace(/^\uFEFF/, '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function normalizeStage(value: unknown, fallback?: Stage): Stage | undefined {
  if (value === undefined || value === null || String(value).trim() === '') {
    return fallback;
  }
  const s = String(value)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

  if (s === 'easy' || s === 's1' || s === '1' || s === 'stage1') return 'EASY';
  if (s === 'medium' || s === 'med' || s === 's2' || s === '2' || s === 'stage2') return 'MEDIUM';
  if (s === 'hard' || s === 's3' || s === '3' || s === 'stage3') return 'HARD';
  if (s === 'veryhard' || s === 'vhard' || s === 's4' || s === '4' || s === 'stage4') {
    return 'VERY_HARD';
  }
  if (
    s === 'trickortreat' ||
    s === 'tricktreat' ||
    s === 'tot' ||
    s === 's5' ||
    s === '5' ||
    s === 'stage5'
  ) {
    return 'TRICK_OR_TREAT';
  }
  return undefined;
}

function normalizeType(
  value: unknown,
  hasFourOptions: boolean,
  imageUrl: string,
  audioUrl: string,
): QuestionType | undefined {
  if (value !== undefined && value !== null && String(value).trim() !== '') {
    const t = String(value)
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '');
    if (t === 'mcq' || t === 'multiplechoice' || t === 'choice') return 'MCQ';
    if (t === 'audiobased' || t === 'audio' || t === 'sound') return 'AUDIO_BASED';
    if (t === 'imagebased' || t === 'image' || t === 'img' || t === 'picture') return 'IMAGE_BASED';
    if (
      t === 'fillinblank' ||
      t === 'fillintheblank' ||
      t === 'fillblank' ||
      t === 'fill' ||
      t === 'blank' ||
      t === 'fib'
    ) {
      return 'FILL_IN_BLANK';
    }
    return undefined;
  }

  // Infer cleanly when type column is blank
  if (!hasFourOptions) return 'FILL_IN_BLANK';
  if (audioUrl) return 'AUDIO_BASED';
  if (imageUrl) return 'IMAGE_BASED';
  return 'MCQ';
}

function normalizeMediaMode(
  value: unknown,
  imageUrl: string,
  audioUrl: string,
): FillInBlankMode {
  if (value !== undefined && value !== null && String(value).trim() !== '') {
    const m = String(value).trim().toLowerCase();
    if (m.startsWith('aud') || m.startsWith('snd')) return 'AUDIO';
    if (m.startsWith('img') || m.startsWith('ima') || m.startsWith('pic')) return 'IMAGE';
    return 'TEXT';
  }
  if (audioUrl) return 'AUDIO';
  if (imageUrl) return 'IMAGE';
  return 'TEXT';
}

function parseOptionalBoolean(value: unknown, fallback: boolean): boolean {
  if (value === undefined || value === null || String(value).trim() === '') return fallback;
  if (typeof value === 'boolean') return value;
  const s = String(value).trim().toLowerCase();
  if (['true', 'yes', 'y', '1', 'published', 'publish', 'live', 'active'].includes(s)) {
    return true;
  }
  if (['false', 'no', 'n', '0', 'unpublished', 'draft', 'hidden', 'inactive'].includes(s)) {
    return false;
  }
  return fallback;
}

function parseOptionalInt(value: unknown): number | undefined {
  if (value === undefined || value === null) return undefined;
  const str = String(value).trim();
  if (!str) return undefined;
  const cleaned = str.replace(/,/g, '').replace(/s$/i, '').trim();
  const n = Number(cleaned);
  if (!Number.isFinite(n)) return NaN;
  return Math.round(n);
}

function parseStringArray(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map((v) => String(v ?? '').trim()).filter(Boolean);
  }
  if (value === undefined || value === null) return [];
  const raw = String(value).trim();
  if (!raw) return [];
  if (raw.startsWith('[') && raw.endsWith(']')) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.map((v) => String(v ?? '').trim()).filter(Boolean);
      }
    } catch {
      // fall through to delimiter split
    }
  }
  const delim = raw.includes('|') ? '|' : ';';
  return raw
    .split(delim)
    .map((v) => v.trim())
    .filter(Boolean);
}

function parseCsvRows(input: string): string[][] {
  const text = input.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  // Push trailing field/row if non-empty
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

function pickField(record: Record<string, unknown>, aliases: string[]): unknown {
  for (const alias of aliases) {
    if (alias in record && record[alias] !== undefined && record[alias] !== '') {
      return record[alias];
    }
  }
  return undefined;
}

function mapRawRecordToQuestion(
  rawObj: Record<string, unknown>,
  rowNumber: number,
  options: { defaultStage?: Stage; defaultIsPublished: boolean },
): { ok: true; data: CreateQuestionInput } | { ok: false; error: ParsedImportRowError } {
  const normalized: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(rawObj)) {
    normalized[normalizeKey(k)] = v;
  }

  const text = String(pickField(normalized, ['text', 'question', 'prompt', 'questiontext']) ?? '').trim();
  const imageUrl = String(
    pickField(normalized, ['imageurl', 'image', 'img', 'imgurl', 'picture', 'imageurlpath']) ?? '',
  ).trim();
  const audioUrl = String(
    pickField(normalized, ['audiourl', 'audio', 'sound', 'soundurl', 'audiolink']) ?? '',
  ).trim();

  const optionA = pickField(normalized, ['optiona', 'a', 'option1', 'choicea', 'opt1', 'opta']);
  const optionB = pickField(normalized, ['optionb', 'b', 'option2', 'choiceb', 'opt2', 'optb']);
  const optionC = pickField(normalized, ['optionc', 'c', 'option3', 'choicec', 'opt3', 'optc']);
  const optionD = pickField(normalized, ['optiond', 'd', 'option4', 'choiced', 'opt4', 'optd']);

  const explicitOptions = parseStringArray(pickField(normalized, ['options', 'choices']));
  const slotOptions = [optionA, optionB, optionC, optionD]
    .map((v) => String(v ?? '').trim())
    .filter(Boolean);
  const rawOptions = explicitOptions.length > 0 ? explicitOptions : slotOptions;
  const hasFourOptions = rawOptions.length === 4;

  const rawStage = pickField(normalized, ['stage', 'round', 'difficulty', 'level']);
  const stage = normalizeStage(rawStage, options.defaultStage);
  if (!stage) {
    return {
      ok: false,
      error: {
        rowNumber,
        previewText: text || undefined,
        message:
          rawStage !== undefined && String(rawStage).trim()
            ? `Unknown stage "${String(rawStage).trim()}". Use EASY, MEDIUM, HARD, VERY_HARD, or TRICK_OR_TREAT.`
            : 'Missing stage. Add a stage column or select a Default Stage above.',
      },
    };
  }

  const rawType = pickField(normalized, ['type', 'questiontype', 'format', 'category']);
  const type = normalizeType(rawType, hasFourOptions, imageUrl, audioUrl);
  if (!type) {
    return {
      ok: false,
      error: {
        rowNumber,
        previewText: text || undefined,
        message: `Unknown question type "${String(rawType).trim()}". Use MCQ, AUDIO_BASED, IMAGE_BASED, or FILL_IN_BLANK.`,
      },
    };
  }

  const isFourOptionType = type === 'MCQ' || type === 'AUDIO_BASED' || type === 'IMAGE_BASED';
  let correctAnswer = String(
    pickField(normalized, ['correctanswer', 'answer', 'correct', 'correctoption', 'ans', 'key']) ?? '',
  ).trim();

  // Map option letters ("A".."D" or "Option B") to the option text when not already an exact match
  if (isFourOptionType && rawOptions.length === 4 && correctAnswer) {
    const exactMatch = rawOptions.some(
      (o) => o.toLowerCase() === correctAnswer.toLowerCase(),
    );
    if (!exactMatch) {
      const letterMatch = correctAnswer.match(/^(?:option\s*)?([a-d])$/i);
      if (letterMatch) {
        const idx = letterMatch[1].toUpperCase().charCodeAt(0) - 65;
        if (rawOptions[idx]) {
          correctAnswer = rawOptions[idx];
        }
      }
    }
  }

  const rawDuration = parseOptionalInt(
    pickField(normalized, ['durationseconds', 'duration', 'timer', 'time', 'seconds', 'timelimit']),
  );
  if (Number.isNaN(rawDuration)) {
    return {
      ok: false,
      error: {
        rowNumber,
        previewText: text || undefined,
        message: 'Invalid custom timer duration (expected whole seconds between 5 and 600).',
      },
    };
  }

  const rawPurchaseAmount = parseOptionalInt(
    pickField(normalized, ['purchaseamount', 'amount', 'price', 'stake', 'defaultstake', 'cost']),
  );
  if (Number.isNaN(rawPurchaseAmount)) {
    return {
      ok: false,
      error: {
        rowNumber,
        previewText: text || undefined,
        message: 'Invalid purchase amount (expected a whole number).',
      },
    };
  }

  const rawMediaMode = pickField(normalized, ['mediamode', 'media', 'mode', 'basis', 'fillmode']);
  const mediaMode =
    type === 'FILL_IN_BLANK' ? normalizeMediaMode(rawMediaMode, imageUrl, audioUrl) : undefined;

  const acceptedAnswers = parseStringArray(
    pickField(normalized, ['acceptedanswers', 'accepted', 'alternates', 'altanswers']),
  );
  const explanation = String(
    pickField(normalized, ['explanation', 'rationale', 'note', 'solution']) ?? '',
  ).trim();
  const requiresManualReview = parseOptionalBoolean(
    pickField(normalized, ['requiresmanualreview', 'manualreview', 'manual']),
    false,
  );
  const isPublished = parseOptionalBoolean(
    pickField(normalized, ['ispublished', 'published', 'publish', 'status']),
    options.defaultIsPublished,
  );

  const candidate = {
    stage,
    type,
    mediaMode,
    text,
    imageUrl:
      type === 'IMAGE_BASED' || (type === 'FILL_IN_BLANK' && mediaMode === 'IMAGE')
        ? imageUrl
        : '',
    audioUrl:
      type === 'AUDIO_BASED' || (type === 'FILL_IN_BLANK' && mediaMode === 'AUDIO')
        ? audioUrl
        : '',
    options: isFourOptionType ? rawOptions : [],
    correctAnswer,
    acceptedAnswers,
    explanation,
    purchaseAmount: rawPurchaseAmount ?? STAGE_CONFIG[stage].defaultPurchaseAmount,
    durationSeconds: rawDuration,
    requiresManualReview,
    lifelines: {
      fiftyFifty: isFourOptionType,
      extraTime: true,
      skip: true,
    },
    isActive: true,
    isPublished,
  };

  const parsed = createQuestionSchema.safeParse(candidate);
  if (!parsed.success) {
    return {
      ok: false,
      error: {
        rowNumber,
        previewText: text || undefined,
        message: parsed.error.issues[0]?.message || 'Validation failed',
      },
    };
  }

  return { ok: true, data: parsed.data };
}

export function detectQuestionImportFormat(
  content: string,
  hint?: QuestionImportFormat,
): QuestionImportFormat {
  if (hint) return hint;
  const trimmed = content.replace(/^\uFEFF/, '').trim();
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) return 'json';
  return 'csv';
}

export function parseImportedQuestions(
  content: string,
  options: {
    format?: QuestionImportFormat;
    defaultStage?: Stage;
    defaultIsPublished?: boolean;
  } = {},
): QuestionImportResult {
  const defaultIsPublished = options.defaultIsPublished ?? true;
  const format = detectQuestionImportFormat(content, options.format);
  const valid: CreateQuestionInput[] = [];
  const invalid: ParsedImportRowError[] = [];

  if (format === 'json') {
    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(content.replace(/^\uFEFF/, '').trim());
    } catch {
      return {
        format: 'json',
        totalRows: 0,
        valid: [],
        invalid: [{ rowNumber: 1, message: 'Invalid JSON syntax. Provide an array of questions or { "questions": [...] }.' }],
      };
    }

    const items = Array.isArray(parsedJson)
      ? parsedJson
      : typeof parsedJson === 'object' &&
          parsedJson !== null &&
          Array.isArray((parsedJson as { questions?: unknown }).questions)
        ? (parsedJson as { questions: unknown[] }).questions
        : null;

    if (!items) {
      return {
        format: 'json',
        totalRows: 0,
        valid: [],
        invalid: [
          {
            rowNumber: 1,
            message: 'JSON root must be an array of question objects or an object with a "questions" array.',
          },
        ],
      };
    }

    items.forEach((item, idx) => {
      if (typeof item !== 'object' || item === null || Array.isArray(item)) {
        invalid.push({ rowNumber: idx + 1, message: 'Each JSON entry must be an object.' });
        return;
      }
      const mapped = mapRawRecordToQuestion(item as Record<string, unknown>, idx + 1, {
        defaultStage: options.defaultStage,
        defaultIsPublished,
      });
      if (mapped.ok) valid.push(mapped.data);
      else invalid.push(mapped.error);
    });

    return { format: 'json', totalRows: items.length, valid, invalid };
  }

  // CSV mode (preserve original 1-based spreadsheet row numbers when blank rows exist)
  const rows = parseCsvRows(content)
    .map((cells, idx) => ({ cells, rowNumber: idx + 1 }))
    .filter((entry) => entry.cells.some((cell) => cell.trim() !== ''));
  if (rows.length < 2) {
    return {
      format: 'csv',
      totalRows: 0,
      valid: [],
      invalid: [
        {
          rowNumber: 1,
          message: 'CSV must include a header row and at least one question row.',
        },
      ],
    };
  }

  const headers = rows[0].cells.map((h) => h.trim());
  const dataRows = rows.slice(1);

  dataRows.forEach(({ cells, rowNumber }) => {
    const obj: Record<string, unknown> = {};
    headers.forEach((header, colIdx) => {
      if (header) obj[header] = cells[colIdx] ?? '';
    });
    const mapped = mapRawRecordToQuestion(obj, rowNumber, {
      defaultStage: options.defaultStage,
      defaultIsPublished,
    });
    if (mapped.ok) valid.push(mapped.data);
    else invalid.push(mapped.error);
  });

  return { format: 'csv', totalRows: dataRows.length, valid, invalid };
}

export const QUESTION_IMPORT_CSV_TEMPLATE = [
  'stage,type,mediaMode,text,optionA,optionB,optionC,optionD,correctAnswer,imageUrl,audioUrl,durationSeconds,isPublished',
  'EASY,MCQ,,Which data structure is LIFO?,Queue,Stack,Tree,Graph,Stack,,,45,true',
  'MEDIUM,FILL_IN_BLANK,TEXT,HTTP status code for Not Found is ___.,,,,,404,,,60,true',
  'HARD,IMAGE_BASED,,Identify the emblem shown below.,Alpha,Beta,Gamma,Delta,A,/images/team-logo-example.jpg,,75,true',
  'EASY,AUDIO_BASED,,What chime pattern is played?,Single tone,Ascending triad,Descending scale,Silence,B,,/api/uploads/audio/sample-chime.wav,45,false',
].join('\n');

export const QUESTION_IMPORT_JSON_TEMPLATE = JSON.stringify(
  {
    questions: [
      {
        stage: 'EASY',
        type: 'MCQ',
        text: 'Which data structure is LIFO?',
        options: ['Queue', 'Stack', 'Tree', 'Graph'],
        correctAnswer: 'Stack',
        durationSeconds: 45,
        isPublished: true,
      },
      {
        stage: 'MEDIUM',
        type: 'FILL_IN_BLANK',
        mediaMode: 'TEXT',
        text: 'HTTP status code for Not Found is ___.',
        correctAnswer: '404',
        isPublished: true,
      },
      {
        stage: 'HARD',
        type: 'IMAGE_BASED',
        text: 'Identify the emblem shown below.',
        imageUrl: '/images/team-logo-example.jpg',
        options: ['Alpha', 'Beta', 'Gamma', 'Delta'],
        correctAnswer: 'Alpha',
        durationSeconds: 75,
        isPublished: true,
      },
      {
        stage: 'TRICK_OR_TREAT',
        type: 'FILL_IN_BLANK',
        mediaMode: 'AUDIO',
        text: 'Name the pattern in the audio clip.',
        audioUrl: '/api/uploads/audio/sample-chime.wav',
        correctAnswer: 'Ascending triad',
        durationSeconds: 30,
        isPublished: false,
      },
    ],
  },
  null,
  2,
);
