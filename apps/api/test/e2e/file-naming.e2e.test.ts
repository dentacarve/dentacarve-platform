/** Files uploaded at the same moment still get distinct names (lab downloads use them). */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type Harness, type Session, startApp, TEST_DB } from './harness';
import { clinic } from './helpers';

const suite = TEST_DB ? describe : describe.skip;

suite('file naming (e2e)', () => {
  let h: Harness;
  let owner: Session;
  let orgId: string;
  beforeAll(async () => {
    h = await startApp();
    ({ owner, orgId } = await clinic(h, 'Naming Clinic'));
  });
  afterAll(async () => {
    await h?.close();
  });

  it('three scans started together are named _1, _2, _3', async () => {
    const order = await h.http
      .post('/v1/orders')
      .set(owner.auth)
      .set('x-org-id', orgId)
      .set('idempotency-key', `e2e-name-${Date.now()}`)
      .send({
        cases: [
          {
            caseTypeCode: 'CROWN',
            tierCode: 'STANDARD',
            teeth: [{ fdi: 36 }],
            rx: { shade: 'A2', material: 'ZIRCONIA', manufacturingMethod: 'MILL' },
            patientReference: 'PT-NAME',
          },
        ],
      })
      .expect(201);
    const c = order.body.cases[0] as { id: string; reference: string };
    await Promise.all(
      ['a.stl', 'b.stl', 'c.stl'].map((fileName) =>
        h.http
          .post('/v1/files/presign')
          .set(owner.auth)
          .set('x-org-id', orgId)
          .send({
            caseId: c.id,
            kind: 'SCAN_PREP',
            slot: 'scan',
            fileName,
            sizeBytes: 1000,
            contentType: 'model/stl',
          })
          .expect(201),
      ),
    );
    const files = await h.prisma.caseFile.findMany({
      where: { caseId: c.id },
      select: { displayName: true },
    });
    expect(files.map((f) => f.displayName).sort()).toEqual(
      [1, 2, 3].map((n) => `${c.reference}_scan_${n}.stl`),
    );
  });
});
