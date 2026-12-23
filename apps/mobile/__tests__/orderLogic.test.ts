import { setLocale } from '../src/i18n/core';
import { checkSlotFile, defaultRxForm, INTAKE_OTHER_SLOT, INTAKE_SCAN_SLOT } from '@dd/shared';
import {
  clipDuration,
  detailsIssue,
  dueAt,
  ORDER_STEPS,
  progressLabel,
  uploadStepIssue,
  FALLBACK_RX_FORM,
  initialRx,
  optionsFor,
  rxAnswerLabel,
  rxIssues,
  validateTeeth,
  visibleRxFields,
} from '../src/screens/order/orderLogic';

const crown = { minUnits: 1, maxUnits: 16, requiresConsecutiveTeeth: false };
const bridge = { minUnits: 3, maxUnits: 14, requiresConsecutiveTeeth: true };
const guard = { minUnits: null, maxUnits: null, requiresConsecutiveTeeth: false };

describe('validateTeeth', () => {
  it('requires a tooth for per-unit cases', () => {
    expect(validateTeeth(crown, [])).toMatch(/at least one/);
    expect(validateTeeth(crown, [16])).toBeNull();
  });
  it('requires adjacent teeth for bridges', () => {
    expect(validateTeeth(bridge, [24, 25, 26])).toBeNull();
    expect(validateTeeth(bridge, [24, 26, 27])).toMatch(/next to each other/);
    expect(validateTeeth(bridge, [24, 25])).toMatch(/at least 3/);
  });
  it('skips teeth for per-arch cases', () => {
    expect(validateTeeth(guard, [])).toBeNull();
  });
});

describe('dueAt', () => {
  it('adds the tier duration', () => {
    const from = new Date('2026-12-12T10:00:00Z');
    expect(dueAt(120, from).toISOString()).toBe('2026-12-12T12:00:00.000Z');
  });
});

describe('Rx form on the order details step', () => {
  const crownForm = defaultRxForm('CROWN', 'FIXED');
  const implantForm = defaultRxForm('IMPLANT_CROWN', 'IMPLANT');

  it('asks for manufacturing method on a crown instead of failing at submit', () => {
    const rx = initialRx(crownForm);
    expect(rx.material).toBe('ZIRCONIA');
    expect(rx.shade).toBe('A2');
    const issues = rxIssues(crownForm, rx);
    expect(issues.map((i) => i.field)).toEqual(['manufacturingMethod']);
    expect(rxIssues(crownForm, { ...rx, manufacturingMethod: 'MILL' })).toEqual([]);
  });

  it('applies form defaults (contact strength, cement gap)', () => {
    const rx = initialRx(crownForm);
    expect(rx.contactStrength).toBe('MEDIUM');
    expect(rx.cementGapMicrons).toBe(40);
  });

  it('flags required implant fields', () => {
    const missing = rxIssues(implantForm, initialRx(implantForm)).map((i) => i.field);
    expect(missing).toEqual(expect.arrayContaining(['implantSystem', 'scanBody', 'retention']));
  });

  it('rejects out-of-range numbers and unknown list values', () => {
    const rx = { ...initialRx(crownForm), manufacturingMethod: 'CARVE', cementGapMicrons: 900 };
    const fields = rxIssues(crownForm, rx).map((i) => i.field);
    expect(fields).toEqual(expect.arrayContaining(['manufacturingMethod', 'cementGapMicrons']));
  });

  it('uses live reference-list options over the seed list', () => {
    const method = crownForm.fields.find((f) => f.key === 'manufacturingMethod')!;
    expect(optionsFor(method).map((o) => o.value)).toEqual(['MILL', 'PRINT']);
    const live = { MANUFACTURING_METHOD: [{ value: 'MILL_5AX', label: '5-axis milling' }] };
    expect(optionsFor(method, live)).toEqual(live.MANUFACTURING_METHOD);
    expect(
      rxIssues(crownForm, { ...initialRx(crownForm), manufacturingMethod: 'MILL_5AX' }, live),
    ).toEqual([]);
  });

  it('hides showWhen fields until their trigger is set', () => {
    const form = {
      version: 1,
      fields: [
        { key: 'a', label: 'A', type: 'boolean' as const, required: false },
        {
          key: 'b',
          label: 'B',
          type: 'text' as const,
          required: true,
          showWhen: { field: 'a', equals: true },
        },
      ],
    };
    expect(visibleRxFields(form, {}).map((f) => f.key)).toEqual(['a']);
    expect(rxIssues(form, {})).toEqual([]);
    expect(visibleRxFields(form, { a: true }).map((f) => f.key)).toEqual(['a', 'b']);
    expect(rxIssues(form, { a: true }).map((i) => i.field)).toEqual(['b']);
  });

  it('labels answers for the review screen', () => {
    const method = crownForm.fields.find((f) => f.key === 'manufacturingMethod')!;
    const gap = crownForm.fields.find((f) => f.key === 'cementGapMicrons')!;
    expect(rxAnswerLabel(method, 'PRINT')).toBe('3D printing');
    expect(rxAnswerLabel(gap, 40)).toBe('40 µm');
    expect(rxAnswerLabel(method, undefined)).toBe('');
  });

  it('keeps the old three-field form when a case type has no published form', () => {
    expect(FALLBACK_RX_FORM.fields.map((f) => f.key)).toEqual(['shade', 'material', 'notes']);
    expect(rxIssues(FALLBACK_RX_FORM, initialRx(FALLBACK_RX_FORM))).toEqual([]);
  });
});

describe('upload-first order flow', () => {
  it('has three steps, upload first', () => {
    expect(ORDER_STEPS).toEqual(['upload', 'details', 'review']);
  });

  it('needs at least one finished scan and no upload in flight', () => {
    expect(uploadStepIssue([])).toMatch(/at least one scan/);
    expect(uploadStepIssue([{ slot: 'other', status: 'done', progress: 1 }])).toMatch(/scan/);
    expect(uploadStepIssue([{ slot: 'scan', status: 'uploading', progress: 0.4 }])).toMatch(/Wait/);
    expect(uploadStepIssue([{ slot: 'scan', status: 'done', progress: 1 }])).toBeNull();
    expect(uploadStepIssue([{ slot: 'scan', status: 'done', progress: 1 }], true)).toMatch(/Wait/);
    expect(
      uploadStepIssue([
        { slot: 'scan', status: 'done', progress: 1 },
        { slot: 'scan', status: 'error', progress: 0.2 },
      ]),
    ).toBeNull();
  });

  it('enforces the slot limits with clear messages', () => {
    const MB = 1024 * 1024;
    expect(checkSlotFile(INTAKE_SCAN_SLOT, 'jaw.stl', 200 * MB)).toMatch(/at most 150 MB/);
    expect(checkSlotFile(INTAKE_OTHER_SLOT, 'slip.pdf', 60 * MB)).toMatch(/at most 50 MB/);
    expect(checkSlotFile(INTAKE_SCAN_SLOT, 'export.zip', 65 * MB)).toBeNull();
  });

  it('labels upload progress and clip length', () => {
    expect(progressLabel(0)).toBe('0%');
    expect(progressLabel(0.426)).toBe('42%');
    expect(progressLabel(1)).toBe('99%');
    expect(progressLabel(1, true)).toBe('100%');
    expect(clipDuration(0)).toBe('0:00');
    expect(clipDuration(65_400)).toBe('1:05');
    expect(clipDuration(120_000)).toBe('2:00');
  });

  it('details page: case type, then teeth (only when needed), then Rx', () => {
    expect(detailsIssue({ caseType: null, teeth: [], rxIssueCount: 0 })).toMatch(/Choose/);
    expect(detailsIssue({ caseType: crown, teeth: [], rxIssueCount: 0 })).toMatch(/tooth/);
    expect(detailsIssue({ caseType: guard, teeth: [], rxIssueCount: 0 })).toBeNull();
    expect(detailsIssue({ caseType: crown, teeth: [36], rxIssueCount: 2 })).toMatch(/prescription/);
    expect(detailsIssue({ caseType: crown, teeth: [36], rxIssueCount: 0 })).toBeNull();
  });
});

describe('order messages follow the app language', () => {
  afterEach(() => setLocale('en'));
  it('keeps the shared English wording in English and translates otherwise', () => {
    const crown = { minUnits: 1, maxUnits: 1, requiresConsecutiveTeeth: false };
    expect(validateTeeth(crown, [])).toBe('Select at least one tooth');
    setLocale('fr');
    expect(validateTeeth(crown, [])).toBe('Sélectionnez au moins une dent');
    expect(uploadStepIssue([])).toBe('Ajoutez au moins un fichier de scan');
    setLocale('ru');
    expect(detailsIssue({ caseType: null, teeth: [], rxIssueCount: 0 })).toBe(
      'Выберите, что нужно спроектировать',
    );
    setLocale('ar');
    expect(rxAnswerLabel({ key: 'x', label: 'X', type: 'boolean', required: false }, true)).toBe(
      'نعم',
    );
  });
  it('localizes Rx validation messages around the admin label', () => {
    const form = {
      version: 1,
      fields: [{ key: 'gap', label: 'Cement gap', type: 'number' as const, required: true }],
    };
    setLocale('fr');
    expect(rxIssues(form, {})).toEqual([{ field: 'gap', message: 'Cement gap est obligatoire' }]);
  });
});
