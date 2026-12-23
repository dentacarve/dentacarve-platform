import { describe, expect, it } from 'vitest';
import {
  importKeyOf,
  type LedgerRow,
  parseCsv,
  parseDate,
  parseExpenseCsv,
  partnerBalances,
  settleUp,
  summarise,
  toCsv,
} from '../src/modules/expenses/expenses.logic';
import { checkStatus, diffExpense } from '../src/modules/expenses/expenses.service';

const PAYERS = [
  { label: 'Asha', isCompany: false, shareBps: 3334 },
  { label: 'Bela', isCompany: false, shareBps: 3333 },
  { label: 'Chen', isCompany: false, shareBps: 3333 },
  { label: 'Company account', isCompany: true, shareBps: 0 },
];

const row = (o: Partial<LedgerRow>): LedgerRow => ({
  date: '2026-12-22',
  category: 'Other',
  paidBy: 'Asha',
  status: 'PAID',
  amountMinor: 100_00,
  reimbursable: true,
  settled: false,
  ...o,
});

describe('expense totals', () => {
  it('groups paid rows by category, month and person; pending separately', () => {
    const s = summarise(
      [
        row({ category: 'Domain & hosting', amountMinor: 1100_00 }),
        row({ date: '2027-01-05', category: 'Software', paidBy: 'Bela', amountMinor: 500_00 }),
        row({
          date: '2027-01-08',
          category: 'Software',
          paidBy: 'Company account',
          amountMinor: 300_00,
        }),
        row({
          category: 'Marketing & events',
          paidBy: null,
          status: 'PENDING',
          amountMinor: 200000_00,
        }),
      ],
      PAYERS,
    );
    expect(s.count).toBe(3);
    expect(s.totalMinor).toBe(1900_00);
    expect(s.pendingCount).toBe(1);
    expect(s.pendingMinor).toBe(200000_00);
    expect(s.pendingByCategory).toEqual([
      { key: 'Marketing & events', amountMinor: 200000_00, count: 1 },
    ]);
    expect(s.byCategory.map((b) => [b.key, b.amountMinor])).toEqual([
      ['Domain & hosting', 1100_00],
      ['Software', 800_00],
    ]);
    expect(s.byMonth.map((b) => b.key)).toEqual(['2026-12', '2027-01']);
    expect(s.companyPaidMinor).toBe(300_00);
    // Company-paid spend is never "owed".
    expect(s.owedTotalMinor).toBe(1600_00);
    expect(s.owedByCompany.map((b) => b.key)).toEqual(['Asha', 'Bela']);
  });

  it('excludes settled and non-reimbursable rows from what is owed', () => {
    const s = summarise(
      [
        row({ amountMinor: 1000 }),
        row({ amountMinor: 500, settled: true }),
        row({ amountMinor: 200, reimbursable: false }),
      ],
      PAYERS,
    );
    expect(s.totalMinor).toBe(1700);
    expect(s.owedTotalMinor).toBe(1000);
  });
});

describe('partner settlement', () => {
  it('splits the owed pool by share and nets sum to zero', () => {
    const b = partnerBalances(
      [
        { key: 'Asha', amountMinor: 1100_00, count: 1 },
        { key: 'Bela', amountMinor: 200_00, count: 1 },
      ],
      PAYERS,
    );
    const shares = b.reduce((s, x) => s + x.shareMinor, 0);
    expect(shares).toBe(1300_00);
    expect(b.reduce((s, x) => s + x.netMinor, 0)).toBe(0);
    const asha = b.find((x) => x.person === 'Asha')!;
    expect(asha.shareMinor).toBe(43342); // 3334 bps of ₹1300 -> ₹433.42
    expect(asha.netMinor).toBe(1100_00 - 43342);
  });

  it('domain example: Bela and Chen each owe Asha a third', () => {
    const s = summarise([row({ amountMinor: 1100_00 })], PAYERS);
    const owe = Object.fromEntries(s.transfers.map((t) => [t.from, t]));
    expect(s.transfers).toHaveLength(2);
    expect(owe.Bela!.to).toBe('Asha');
    expect(owe.Chen!.to).toBe('Asha');
    expect(owe.Bela!.amountMinor + owe.Chen!.amountMinor).toBe(1100_00 - 36674);
  });

  it('a non-partner payer is owed in full', () => {
    const b = partnerBalances([{ key: 'Intern', amountMinor: 900, count: 1 }], PAYERS);
    expect(b.find((x) => x.person === 'Intern')).toMatchObject({ shareMinor: 0, netMinor: 900 });
    expect(b.reduce((s, x) => s + x.netMinor, 0)).toBe(0);
  });

  it('settleUp uses the fewest transfers and zeroes everyone', () => {
    const t = settleUp([
      { person: 'A', netMinor: 600 },
      { person: 'B', netMinor: -400 },
      { person: 'C', netMinor: -200 },
    ]);
    expect(t).toEqual([
      { from: 'B', to: 'A', amountMinor: 400 },
      { from: 'C', to: 'A', amountMinor: 200 },
    ]);
    expect(settleUp([{ person: 'A', netMinor: 0 }])).toEqual([]);
  });
});

describe('CSV import / export', () => {
  it('parses quoted fields, escaped quotes, CRLF and BOM', () => {
    expect(parseCsv('\uFEFFa,b\r\n"x, y","say ""hi"""\n\n')).toEqual([
      ['a', 'b'],
      ['x, y', 'say "hi"'],
    ]);
  });

  it('parses dates in ISO, Indian and sheet formats', () => {
    expect(parseDate('2026-12-22')).toBe('2026-12-22');
    expect(parseDate('22/12/2026')).toBe('2026-12-22');
    expect(parseDate('Jan 26, 2026')).toBe('2026-01-26');
    expect(parseDate('31/02/2026')).toBeNull();
  });

  it('imports a paid row and a pending row', () => {
    const csv = [
      'date,category,item,vendor,amount,currency,paid_by,payment_mode,reimbursable,notes,status,due_date',
      '2026-12-22,Domain & hosting,Domain name,example.com,1100,INR,Asha,UPI,yes,,paid,',
      '2026-12-22,Marketing & events,Expo stall,,50000,INR,,,yes,,pending,',
    ].join('\n');
    const { rows, errors } = parseExpenseCsv(csv);
    expect(errors).toEqual([]);
    const domain = rows.find((r) => r.vendor === 'example.com')!;
    expect(domain).toMatchObject({
      date: '2026-12-22',
      amountMinor: 1100_00,
      currency: 'INR',
      paidBy: 'Asha',
      status: 'PAID',
      reimbursable: true,
    });
    const expo = rows.find((r) => /expo/i.test(r.item))!;
    expect(expo).toMatchObject({ amountMinor: 50000_00, paidBy: null, status: 'PENDING' });
  });

  it('reports bad rows with line numbers and keeps good ones', () => {
    const { rows, errors } = parseExpenseCsv(
      'date,item,amount,paid_by,status\n2026-12-01,Ok,10,Asha,\nnope,Bad,10,Asha,\n2026-12-02,Neg,-5,Asha,\n2026-12-03,NoPayer,5,,paid\n',
    );
    expect(rows).toHaveLength(1);
    expect(errors.map((e) => e.line)).toEqual([3, 4, 5]);
  });

  it('rejects a file without the required columns', () => {
    expect(parseExpenseCsv('foo,bar\n1,2').errors[0]!.message).toMatch(/Missing column "date"/);
  });

  it('round-trips export -> import with the same import keys', () => {
    const src = {
      date: '2026-12-22',
      category: 'Domain & hosting',
      item: '=HYPERLINK("x")',
      vendor: 'dentacarve.com',
      amountMinor: 1100_50,
      currency: 'INR',
      paidBy: 'Asha',
      paymentMode: 'UPI',
      reimbursable: false,
      notes: 'line1, "quoted"',
      status: 'PAID' as const,
      dueDate: null,
    };
    const csv = toCsv([src]);
    expect(csv).toContain("'=HYPERLINK"); // formula-injection guard
    const { rows, errors } = parseExpenseCsv(csv);
    expect(errors).toEqual([]);
    expect(rows[0]).toMatchObject({
      amountMinor: 1100_50,
      reimbursable: false,
      notes: 'line1, "quoted"',
    });
    expect(importKeyOf({ ...src, item: rows[0]!.item })).toBe(rows[0]!.importKey);
  });

  it('accepts the earlier app sheet headers', () => {
    const { rows, errors } = parseExpenseCsv(
      'Date,Sub,Amount = 4167977,Type,Done By,To,Vendor,Spent Type\n"Jan 26, 2026",Advance rent,70000,Online,Asha,X,Landlord,Rent\n',
    );
    expect(errors).toEqual([]);
    expect(rows[0]).toMatchObject({
      item: 'Advance rent',
      paidBy: 'Asha',
      category: 'Rent',
      paymentMode: 'Online',
    });
  });
});

describe('status + history helpers', () => {
  it('a paid expense needs a payer, a pending one has none', () => {
    expect(() => checkStatus('PAID', null)).toThrow(/who paid/);
    expect(() => checkStatus('PENDING', 'Asha')).toThrow(/pending/);
    expect(() => checkStatus('PENDING', null)).not.toThrow();
  });

  it('diffExpense records only changed tracked fields', () => {
    const d = new Date('2026-12-22T00:00:00Z');
    expect(
      diffExpense(
        { amountMinor: 1, date: d, item: 'a' },
        { amountMinor: 2, date: new Date(d), item: 'a' },
      ),
    ).toEqual([{ field: 'amountMinor', from: 1, to: 2 }]);
  });
});
