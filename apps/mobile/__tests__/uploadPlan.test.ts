import { contentTypeFor, kindForFile, overallProgress, planParts } from '../src/lib/uploadPlan';

describe('planParts', () => {
  it('splits a file into contiguous parts covering every byte', () => {
    const parts = planParts(20 * 1024 * 1024, 8 * 1024 * 1024);
    expect(parts).toHaveLength(3);
    expect(parts[0]).toMatchObject({ partNumber: 1, start: 0 });
    for (let i = 1; i < parts.length; i++) expect(parts[i]!.start).toBe(parts[i - 1]!.end);
    expect(parts[parts.length - 1]!.end).toBe(20 * 1024 * 1024);
  });
  it('handles an empty file as one part', () => {
    expect(planParts(0, 1024).length).toBeGreaterThanOrEqual(1);
  });
});

describe('overallProgress', () => {
  it('weights parts by size', () => {
    expect(overallProgress({ 1: 100, 2: 0 }, 200)).toBeCloseTo(0.5);
    expect(overallProgress({ 1: 300, 2: 100 }, 400)).toBe(1);
    expect(overallProgress({}, 0)).toBe(0);
  });
});

describe('file kinds', () => {
  it('maps extensions to file kinds and MIME types', () => {
    expect(kindForFile('scan.dcm', ['SCAN_ARCH'])).toBe('CBCT_DICOM');
    expect(kindForFile('export.zip', ['SCAN_ARCH', 'SCANNER_EXPORT_ZIP'])).toBe(
      'SCANNER_EXPORT_ZIP',
    );
    expect(kindForFile('export.zip', undefined)).toBe('SCANNER_EXPORT_ZIP');
    expect(kindForFile('prep.stl', ['SCAN_PREP'])).toBe('SCAN_PREP');
    expect(contentTypeFor('a.stl')).toBe('model/stl');
  });
});
