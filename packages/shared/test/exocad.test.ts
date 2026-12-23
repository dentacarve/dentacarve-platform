import { describe, expect, it } from 'vitest';
import {
  checkDesignTeeth,
  designPartOf,
  fileKindForPart,
  teethFromConstructionInfo,
  teethFromFileName,
} from '../src/exocad';

describe('exocad bundle naming', () => {
  it('reads FDI teeth from exocad file names', () => {
    expect(teethFromFileName('CASE-A -15-crown_cad.stl')).toEqual([15]);
    expect(teethFromFileName('CASE-B -11-21-modelbase.stl')).toEqual([11, 21]);
    // exocad sometimes writes "<case> 2-21-…" for the second crown
    expect(teethFromFileName('CASE-B 2-21-crown_cad.stl')).toEqual([21]);
    expect(teethFromFileName('folder/CASE-C -31-41-modelbase.stl')).toEqual([31, 41]);
    expect(teethFromFileName('CASE-D.html')).toEqual([]);
    expect(teethFromFileName('CASE -19-crown.stl')).toEqual([]); // 19 is not a tooth
  });

  it('labels each part and maps it to an upload kind', () => {
    expect(designPartOf('X -15-crown_cad.stl')).toBe('crown');
    expect(designPartOf('X -15-modeldie.stl')).toBe('die');
    expect(designPartOf('X -15-16-modelbase.stl')).toBe('base');
    expect(designPartOf('X.html')).toBe('html');
    expect(designPartOf('X.constructionInfo')).toBe('construction');
    expect(designPartOf('X.constructionInfo.xml')).toBe('construction');
    expect(designPartOf('X_design.zip')).toBe('project');
    expect(designPartOf('notes.txt')).toBe('other');
    expect(fileKindForPart('crown')).toBe('OUTPUT_RESTORATION');
    expect(fileKindForPart('die')).toBe('OUTPUT_MODEL');
    expect(fileKindForPart('base')).toBe('OUTPUT_MODEL');
    expect(fileKindForPart('html')).toBe('DESIGN_HTML');
    expect(fileKindForPart('construction')).toBe('OUTPUT_SIDECAR');
    expect(fileKindForPart('other')).toBeNull();
  });

  it('reads teeth from constructionInfo XML', () => {
    const xml = `<?xml version="1.0"?><ConstructionInfo><Teeth>
      <Tooth><Number>11</Number><ReconstructionType>AnatomicCrown</ReconstructionType></Tooth>
      <Tooth><Number>21</Number><ReconstructionType>AnatomicCrown</ReconstructionType></Tooth>
    </Teeth></ConstructionInfo>`;
    expect(teethFromConstructionInfo(xml)).toEqual([11, 21]);
    expect(teethFromConstructionInfo('<x/>')).toEqual([]);
  });

  it('warns when design teeth and case teeth differ', () => {
    expect(checkDesignTeeth([15], [15]).ok).toBe(true);
    expect(checkDesignTeeth([15], [])).toMatchObject({ ok: true });
    expect(checkDesignTeeth([11, 21], [11])).toEqual({ missing: [21], extra: [], ok: false });
    expect(checkDesignTeeth([16], [15])).toEqual({ missing: [16], extra: [15], ok: false });
  });
});
