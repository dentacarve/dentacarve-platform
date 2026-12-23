import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import {
  bundleReadiness,
  bundleToothCheck,
  dedupeHtml,
  expandZip,
  itemFor,
  uploadName,
} from '@/components/designer/bundle';

const CI = `<?xml version="1.0"?><ConstructionInfo><Teeth><Tooth><Number>11</Number>
<ReconstructionType>AnatomicCrown</ReconstructionType></Tooth><Tooth><Number>21</Number>
</Tooth></Teeth></ConstructionInfo>`;

function exocadZip(): { file: File; bytes: Uint8Array } {
  const bytes = zipSync({
    'CASE/CASE -11-crown_cad.stl': strToU8('solid a'),
    'CASE/CASE 2-21-crown_cad.stl': strToU8('solid b'),
    'CASE/CASE -11-modeldie.stl': strToU8('solid c'),
    'CASE/CASE -11-21-modelbase.stl': strToU8('solid d'),
    'CASE/CASE.constructionInfo': strToU8(CI),
    'CASE/CASE.html': strToU8('<html></html>'),
    '__MACOSX/CASE/._CASE.html': strToU8('junk'),
  });
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return { file: new File([copy.buffer], 'CASE_design.zip'), bytes };
}

describe('designer upload bundle', () => {
  it('splits an exocad ZIP into labelled parts and keeps the ZIP as the project', () => {
    const { file, bytes } = exocadZip();
    const items = expandZip(file, bytes);
    expect(items.map((i) => [i.part, i.kind, i.teeth])).toEqual([
      ['project', 'OUTPUT_PROJECT', []],
      ['crown', 'OUTPUT_RESTORATION', [11]],
      ['crown', 'OUTPUT_RESTORATION', [21]],
      ['die', 'OUTPUT_MODEL', [11]],
      ['base', 'OUTPUT_MODEL', []],
      ['construction', 'OUTPUT_SIDECAR', []],
      ['html', 'DESIGN_HTML', []],
    ]);
    expect(items.find((i) => i.part === 'html')?.file.type).toBe('text/html');
  });

  it('checks the design teeth against the case', () => {
    const { file, bytes } = exocadZip();
    const items = expandZip(file, bytes);
    expect(bundleToothCheck([11, 21], items, [CI])).toMatchObject({ ok: true, found: [11, 21] });
    expect(bundleToothCheck([15], items, [CI])).toMatchObject({
      ok: false,
      missing: [15],
      extra: [11, 21],
    });
  });

  it('labels loose files and renames constructionInfo for upload', () => {
    expect(itemFor(new File(['x'], 'A -15-crown_cad.stl')).part).toBe('crown');
    expect(itemFor(new File(['x'], 'A -15-16-modelbase.ply')).part).toBe('base');
    expect(uploadName('A.constructionInfo', 'construction')).toBe('A.constructionInfo.xml');
    expect(uploadName('dir/A.html', 'html')).toBe('A.html');
  });

  it('needs a crown before the draft can be sent; one HTML per draft', () => {
    expect(bundleReadiness([{ part: 'html', uploaded: true }])).toEqual({
      ready: false,
      missing: ['a crown / restoration file'],
    });
    expect(bundleReadiness([{ part: 'crown', uploaded: true }]).ready).toBe(true);
    expect(
      dedupeHtml([
        { part: 'html' as const, n: 1 },
        { part: 'crown' as const, n: 2 },
        { part: 'html' as const, n: 3 },
      ]).map((i) => i.n),
    ).toEqual([2, 3]);
  });
});
