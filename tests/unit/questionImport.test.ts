import { describe, expect, it } from 'vitest';
import {
  QUESTION_IMPORT_CSV_TEMPLATE,
  QUESTION_IMPORT_JSON_TEMPLATE,
  extractGoogleDriveFileId,
  parseImportedQuestions,
  resolveQuestionImportUrl,
} from '@cdc/shared';

describe('Question Bulk Import & Drive URL Resolver', () => {
  it('converts Google Sheets and Google Drive share URLs into direct download URLs', () => {
    expect(
      resolveQuestionImportUrl(
        'https://docs.google.com/spreadsheets/d/1AbC_dEf123/edit?usp=sharing#gid=45678',
      ),
    ).toEqual({
      fetchUrl: 'https://docs.google.com/spreadsheets/d/1AbC_dEf123/export?format=csv&gid=45678',
      sourceKind: 'google-sheet',
    });

    expect(
      resolveQuestionImportUrl('https://drive.google.com/file/d/9XyZ-789/view?usp=drive_link'),
    ).toEqual({
      fetchUrl: 'https://drive.google.com/uc?export=download&id=9XyZ-789',
      sourceKind: 'google-drive',
    });

    expect(resolveQuestionImportUrl('https://drive.google.com/open?id=9XyZ-789')).toEqual({
      fetchUrl: 'https://drive.google.com/uc?export=download&id=9XyZ-789',
      sourceKind: 'google-drive',
    });

    expect(resolveQuestionImportUrl('https://example.com/questions.json')).toEqual({
      fetchUrl: 'https://example.com/questions.json',
      sourceKind: 'direct',
    });

    expect(() =>
      resolveQuestionImportUrl('https://drive.google.com/drive/folders/abc123'),
    ).toThrow(/folder/i);
    expect(() => resolveQuestionImportUrl('ftp://example.com/file.csv')).toThrow(/http/i);
  });

  it('parses the built-in CSV and JSON templates with zero errors', () => {
    const csvRes = parseImportedQuestions(QUESTION_IMPORT_CSV_TEMPLATE, { format: 'csv' });
    expect(csvRes.invalid).toHaveLength(0);
    expect(csvRes.valid).toHaveLength(4);
    expect(csvRes.valid[2].correctAnswer).toBe('Alpha'); // mapped from letter A
    expect(csvRes.valid[3].correctAnswer).toBe('Ascending triad'); // mapped from letter B
    expect(csvRes.valid[3].isPublished).toBe(false);

    const jsonRes = parseImportedQuestions(QUESTION_IMPORT_JSON_TEMPLATE, { format: 'json' });
    expect(jsonRes.invalid).toHaveLength(0);
    expect(jsonRes.valid).toHaveLength(4);
    expect(jsonRes.valid[3].type).toBe('FILL_IN_BLANK');
    expect(jsonRes.valid[3].mediaMode).toBe('AUDIO');
  });

  it('handles quoted commas, escaped quotes, BOM, CRLF, and default stage/publish fallbacks', () => {
    const csv = [
      '\uFEFFPrompt,Option A,Option B,Option C,Option D,Answer,Type',
      '"In ""HTTP"", what does 200, OK mean?",Created,Success,Redirect,Error,B,MCQ',
      '',
      'The capital of France is ___.,,,,,Paris,',
    ].join('\r\n');

    const res = parseImportedQuestions(csv, {
      defaultStage: 'MEDIUM',
      defaultIsPublished: false,
    });
    expect(res.invalid).toHaveLength(0);
    expect(res.valid).toHaveLength(2);
    expect(res.valid[0].stage).toBe('MEDIUM');
    expect(res.valid[0].text).toBe('In "HTTP", what does 200, OK mean?');
    expect(res.valid[0].correctAnswer).toBe('Success');
    expect(res.valid[0].isPublished).toBe(false);
    expect(res.valid[1].type).toBe('FILL_IN_BLANK');
    expect(res.valid[1].mediaMode).toBe('TEXT');
    expect(res.valid[1].correctAnswer).toBe('Paris');
  });

  it('reports clear row-level errors while keeping valid rows ready', () => {
    const csv = [
      'stage,type,text,optionA,optionB,optionC,optionD,correctAnswer,audioUrl',
      'EASY,MCQ,Valid question?,One,Two,Three,Four,Two,',
      ',MCQ,Missing stage question?,One,Two,Three,Four,One,',
      'HARD,AUDIO_BASED,Missing audio file?,One,Two,Three,Four,One,',
      'EASY,MCQ,Mismatched answer?,One,Two,Three,Four,Five,',
    ].join('\n');

    const res = parseImportedQuestions(csv);
    expect(res.valid).toHaveLength(1);
    expect(res.invalid).toHaveLength(3);
    expect(res.invalid.map((e) => e.rowNumber)).toEqual([3, 4, 5]);
    expect(res.invalid[0].message).toMatch(/stage/i);
    expect(res.invalid[1].message).toMatch(/audio/i);
    expect(res.invalid[2].message).toMatch(/match one of the 4 options/i);
  });

  it('extracts Google Drive file IDs from share, open, uc, thumbnail, and lh3 URLs', () => {
    const id = '1AbCdEfGhIjKlMnOpQrStUvWxYz';
    expect(extractGoogleDriveFileId(`https://drive.google.com/file/d/${id}/view?usp=sharing`)).toBe(id);
    expect(extractGoogleDriveFileId(`https://drive.google.com/file/u/0/d/${id}/view`)).toBe(id);
    expect(extractGoogleDriveFileId(`https://drive.google.com/open?id=${id}`)).toBe(id);
    expect(extractGoogleDriveFileId(`https://drive.google.com/uc?export=view&id=${id}`)).toBe(id);
    expect(extractGoogleDriveFileId(`https://drive.google.com/thumbnail?id=${id}&sz=w1600`)).toBe(id);
    expect(extractGoogleDriveFileId(`https://drive.usercontent.google.com/download?id=${id}`)).toBe(id);
    expect(extractGoogleDriveFileId(`https://lh3.googleusercontent.com/d/${id}=w1000`)).toBe(id);
    expect(extractGoogleDriveFileId(`https://drive.google.com/drive/folders/${id}`)).toBeNull();
    expect(extractGoogleDriveFileId('https://example.com/photo.png')).toBeNull();
    expect(extractGoogleDriveFileId('/images/team-logo-example.jpg')).toBeNull();
  });
});
