import { describe, expect, it } from 'vitest';
import {
  CASE_TYPE_SEEDS,
  checkSlotFile,
  checkVoiceNote,
  DEFAULT_INTAKE_LIMITS,
  effectiveIntakeLimits,
  INPUT_FILE_KINDS,
  INTAKE_OTHER_SLOT,
  INTAKE_SCAN_SLOT,
  intakeContentType,
  intakeKindFor,
  intakeSlots,
  missingSlots,
  SETTINGS,
  slotsFor,
  UNSPECIFIED_CASE_TYPE_SEED,
} from '../src';

const MB = 1024 * 1024;

describe('upload-first intake', () => {
  it('scan slot: STL/PLY/OBJ/ZIP up to 150 MB, 5 files', () => {
    expect(checkSlotFile(INTAKE_SCAN_SLOT, 'upper.stl', 10 * MB)).toBeNull();
    expect(checkSlotFile(INTAKE_SCAN_SLOT, 'export.ZIP', 150 * MB)).toBeNull();
    expect(checkSlotFile(INTAKE_SCAN_SLOT, 'big.stl', 151 * MB)).toMatch(/at most 150 MB/);
    expect(checkSlotFile(INTAKE_SCAN_SLOT, 'photo.jpg', MB)).toMatch(/STL, PLY, OBJ, ZIP/);
    expect(checkSlotFile(INTAKE_SCAN_SLOT, 'six.stl', MB, 5)).toMatch(/at most 5 files/);
  });

  it('other slot: PDF/JPG/JPEG/PNG up to 50 MB', () => {
    expect(checkSlotFile(INTAKE_OTHER_SLOT, 'rx.pdf', 49 * MB)).toBeNull();
    expect(checkSlotFile(INTAKE_OTHER_SLOT, 'smile.jpeg', MB)).toBeNull();
    expect(checkSlotFile(INTAKE_OTHER_SLOT, 'xray.png', 51 * MB)).toMatch(/at most 50 MB/);
    expect(checkSlotFile(INTAKE_OTHER_SLOT, 'scan.stl', MB)).toMatch(/PDF, JPG/);
  });

  it('voice notes: audio only, 20 MB', () => {
    expect(INPUT_FILE_KINDS).toContain('VOICE_NOTE');
    expect(checkVoiceNote('note.m4a', MB)).toBeNull();
    expect(checkVoiceNote('note.webm', MB)).toBeNull();
    expect(checkVoiceNote('note.exe', MB)).toMatch(/audio/);
    expect(checkVoiceNote('note.m4a', 25 * MB)).toMatch(/20 MB/);
    expect(intakeContentType('note.m4a')).toBe('audio/mp4');
  });

  it('kinds per slot', () => {
    expect(intakeKindFor('scan', 'a.stl')).toBe('SCAN_ARCH');
    expect(intakeKindFor('scan', 'a.zip')).toBe('SCANNER_EXPORT_ZIP');
    expect(intakeKindFor('other', 'a.pdf')).toBe('ATTACHMENT');
    expect(intakeKindFor('other', 'a.png')).toBe('PHOTO');
    for (const slot of [INTAKE_SCAN_SLOT, INTAKE_OTHER_SLOT])
      for (const ext of slot.extensions)
        expect(slot.kinds).toContain(intakeKindFor(slot.code, `f.${ext}`));
  });

  it('every case type accepts the universal slots', () => {
    for (const ct of CASE_TYPE_SEEDS) {
      const codes = slotsFor(ct.inputs).map((s) => s.code);
      expect(codes).toContain('scan');
      expect(codes).toContain('other');
    }
    expect(UNSPECIFIED_CASE_TYPE_SEED.inputs.map((s) => s.code)).toEqual(['scan', 'other']);
  });

  it('a scan-slot upload satisfies the case type’s required scan slots', () => {
    const crown = CASE_TYPE_SEEDS.find((c) => c.code === 'CROWN')!;
    expect(missingSlots(crown.inputs, [])).toEqual(['prep', 'opposing', 'bite']);
    expect(missingSlots(crown.inputs, [{ slot: 'scan', kind: 'SCAN_ARCH' }])).toEqual([]);
    expect(missingSlots(crown.inputs, [{ slot: 'other', kind: 'PHOTO' }])).toEqual([
      'prep',
      'opposing',
      'bite',
    ]);
    const smile = CASE_TYPE_SEEDS.find((c) => c.code === 'SMILE_DESIGN')!;
    expect(missingSlots(smile.inputs, [{ slot: 'scan', kind: 'SCAN_ARCH' }])).toEqual(['photos']);
    expect(
      missingSlots(smile.inputs, [
        { slot: 'scan', kind: 'SCAN_ARCH' },
        { slot: 'other', kind: 'PHOTO' },
      ]),
    ).toEqual([]);
    // Legacy per-slot uploads still count.
    expect(
      missingSlots(crown.inputs, [
        { slot: 'prep', kind: 'SCAN_PREP' },
        { slot: 'opposing', kind: 'SCAN_OPPOSING' },
        { slot: 'bite', kind: 'SCAN_BITE' },
      ]),
    ).toEqual([]);
  });

  it('files.intake setting: defaults match the original hard-coded limits', () => {
    const def = SETTINGS['files.intake'];
    expect(def.default).toEqual(DEFAULT_INTAKE_LIMITS);
    expect(def.schema.parse(def.default)).toEqual(DEFAULT_INTAKE_LIMITS);
    const { scan, other } = intakeSlots();
    expect(scan).toEqual(INTAKE_SCAN_SLOT);
    expect(other).toEqual(INTAKE_OTHER_SLOT);
    expect(scan).toMatchObject({ maxBytes: 150 * MB, maxFiles: 5 });
    expect(other).toMatchObject({ maxBytes: 50 * MB, maxFiles: 10 });
    expect(UNSPECIFIED_CASE_TYPE_SEED.inputs).toEqual([INTAKE_SCAN_SLOT, INTAKE_OTHER_SLOT]);
  });

  it('files.intake setting: bounds are validated', () => {
    const schema = SETTINGS['files.intake'].schema;
    expect(schema.safeParse({ ...DEFAULT_INTAKE_LIMITS, scanMaxMb: 2048 }).success).toBe(true);
    expect(schema.safeParse({ ...DEFAULT_INTAKE_LIMITS, scanMaxMb: 2049 }).success).toBe(false);
    expect(schema.safeParse({ ...DEFAULT_INTAKE_LIMITS, scanMaxFiles: 0 }).success).toBe(false);
    expect(schema.safeParse({ ...DEFAULT_INTAKE_LIMITS, scanExtensions: [] }).success).toBe(false);
    expect(schema.safeParse({ ...DEFAULT_INTAKE_LIMITS, otherExtensions: ['.PDF'] }).success).toBe(
      false,
    );
    expect(schema.safeParse({ ...DEFAULT_INTAKE_LIMITS, voiceMaxSeconds: 5 }).success).toBe(false);
  });

  it('configured limits drive the slots, voice check and messages', () => {
    const limits = { ...DEFAULT_INTAKE_LIMITS, scanMaxMb: 300, scanMaxFiles: 2, voiceMaxMb: 5 };
    const scan = slotsFor([], limits).find((s) => s.code === 'scan')!;
    expect(checkSlotFile(scan, 'big.stl', 250 * MB)).toBeNull();
    expect(checkSlotFile(scan, 'big.stl', 301 * MB)).toMatch(/at most 300 MB/);
    expect(checkSlotFile(scan, 'c.stl', MB, 2)).toMatch(/at most 2 files/);
    expect(checkVoiceNote('note.m4a', 6 * MB, limits)).toMatch(/at most 5 MB/);
    // A case type's stored copy of the universal slots (UNSPECIFIED) never overrides the setting.
    const unspecified = slotsFor(UNSPECIFIED_CASE_TYPE_SEED.inputs, limits);
    expect(unspecified.filter((s) => s.code === 'scan')).toHaveLength(1);
    expect(unspecified.find((s) => s.code === 'scan')!.maxBytes).toBe(300 * MB);
  });

  it('the global per-file cap (files.rules.maxFileBytes) caps every intake size', () => {
    const limits = { ...DEFAULT_INTAKE_LIMITS, scanMaxMb: 2048 };
    expect(effectiveIntakeLimits(limits, 1024 ** 3).scanMaxMb).toBe(1024);
    expect(effectiveIntakeLimits(DEFAULT_INTAKE_LIMITS, 1024 ** 3)).toEqual(DEFAULT_INTAKE_LIMITS);
    expect(effectiveIntakeLimits(DEFAULT_INTAKE_LIMITS, 30 * MB)).toMatchObject({
      scanMaxMb: 30,
      otherMaxMb: 30,
      voiceMaxMb: 20,
    });
  });
});
