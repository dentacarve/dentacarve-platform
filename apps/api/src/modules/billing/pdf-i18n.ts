/**
 * Fixed labels on invoice / receipt / credit-note PDFs in the four app
 * languages (en source). Values that come from data (names, addresses, line
 * descriptions, tax names) are printed as stored.
 *
 * Arabic needs an Arabic-capable font (Hind / Inter have no Arabic glyphs):
 * the renderer uses Arabic labels only when assets/fonts/NotoNaskhArabic-Regular.ttf
 * is present (see assets/fonts/README.md); otherwise Arabic users get English labels.
 */
export const PDF_LOCALES = ['en', 'ar', 'fr', 'ru'] as const;
export type PdfLocale = (typeof PDF_LOCALES)[number];

export type PdfTitle = 'TAX INVOICE' | 'INVOICE' | 'RECEIPT' | 'CREDIT NOTE';

export interface PdfLabels {
  titles: Record<PdfTitle, string>;
  from: string;
  billTo: string;
  description: string;
  sac: string;
  qty: string;
  amount: string;
  invoiceNo: string;
  date: string;
  financialYear: string;
  placeOfSupply: string;
  status: string;
  currency: string;
  taxableValue: string;
  igstExport: string;
  total: string;
  inclusiveGst: string;
  /** {ref} = payment id */
  paidRef: string;
  receivedOn: string;
  method: string;
  reference: string;
  againstInvoice: string;
  paymentId: string;
  paymentThanks: string;
  received: string;
  refunded: string;
  computerGenerated: string;
}

export const PDF_LABELS: Record<PdfLocale, PdfLabels> = {
  en: {
    titles: {
      'TAX INVOICE': 'TAX INVOICE',
      INVOICE: 'INVOICE',
      RECEIPT: 'RECEIPT',
      'CREDIT NOTE': 'CREDIT NOTE',
    },
    from: 'From',
    billTo: 'Bill to',
    description: 'Description',
    sac: 'SAC',
    qty: 'Qty',
    amount: 'Amount',
    invoiceNo: 'Invoice no.',
    date: 'Date',
    financialYear: 'Financial year',
    placeOfSupply: 'Place of supply',
    status: 'Status',
    currency: 'Currency',
    taxableValue: 'Taxable value',
    igstExport: 'IGST @ 0% (export)',
    total: 'Total',
    inclusiveGst: 'Amounts are inclusive of GST.',
    paidRef: 'Paid — payment reference {ref}.',
    receivedOn: 'Received on',
    method: 'Method',
    reference: 'Reference',
    againstInvoice: 'Against invoice',
    paymentId: 'Payment id',
    paymentThanks: 'Payment received with thanks',
    received: 'Received',
    refunded: 'This payment was later refunded.',
    computerGenerated: 'Computer-generated document. No signature required.',
  },
  fr: {
    titles: {
      'TAX INVOICE': 'FACTURE (TVA/GST)',
      INVOICE: 'FACTURE',
      RECEIPT: 'REÇU',
      'CREDIT NOTE': 'AVOIR',
    },
    from: 'Émetteur',
    billTo: 'Facturé à',
    description: 'Description',
    sac: 'SAC',
    qty: 'Qté',
    amount: 'Montant',
    invoiceNo: 'N° de facture',
    date: 'Date',
    financialYear: 'Exercice',
    placeOfSupply: 'Lieu de prestation',
    status: 'Statut',
    currency: 'Devise',
    taxableValue: 'Montant HT',
    igstExport: 'IGST à 0 % (export)',
    total: 'Total',
    inclusiveGst: 'Montants GST incluse.',
    paidRef: 'Payée — référence de paiement {ref}.',
    receivedOn: 'Reçu le',
    method: 'Moyen de paiement',
    reference: 'Référence',
    againstInvoice: 'Facture associée',
    paymentId: 'ID de paiement',
    paymentThanks: 'Paiement reçu, merci',
    received: 'Reçu',
    refunded: 'Ce paiement a ensuite été remboursé.',
    computerGenerated: 'Document généré électroniquement. Aucune signature requise.',
  },
  ru: {
    titles: {
      'TAX INVOICE': 'НАЛОГОВЫЙ СЧЁТ',
      INVOICE: 'СЧЁТ',
      RECEIPT: 'КВИТАНЦИЯ',
      'CREDIT NOTE': 'КРЕДИТ-НОТА',
    },
    from: 'Продавец',
    billTo: 'Покупатель',
    description: 'Описание',
    sac: 'SAC',
    qty: 'Кол-во',
    amount: 'Сумма',
    invoiceNo: 'Номер счёта',
    date: 'Дата',
    financialYear: 'Финансовый год',
    placeOfSupply: 'Место оказания услуг',
    status: 'Статус',
    currency: 'Валюта',
    taxableValue: 'Налоговая база',
    igstExport: 'IGST 0% (экспорт)',
    total: 'Итого',
    inclusiveGst: 'Суммы включают GST.',
    paidRef: 'Оплачено — платёж {ref}.',
    receivedOn: 'Дата получения',
    method: 'Способ оплаты',
    reference: 'Референс',
    againstInvoice: 'По счёту',
    paymentId: 'ID платежа',
    paymentThanks: 'Платёж получен, спасибо',
    received: 'Получено',
    refunded: 'Этот платёж был впоследствии возвращён.',
    computerGenerated: 'Документ сформирован автоматически. Подпись не требуется.',
  },
  ar: {
    titles: {
      'TAX INVOICE': 'فاتورة ضريبية',
      INVOICE: 'فاتورة',
      RECEIPT: 'إيصال',
      'CREDIT NOTE': 'إشعار دائن',
    },
    from: 'من',
    billTo: 'إلى',
    description: 'الوصف',
    sac: 'SAC',
    qty: 'الكمية',
    amount: 'المبلغ',
    invoiceNo: 'رقم الفاتورة',
    date: 'التاريخ',
    financialYear: 'السنة المالية',
    placeOfSupply: 'مكان التوريد',
    status: 'الحالة',
    currency: 'العملة',
    taxableValue: 'القيمة الخاضعة للضريبة',
    igstExport: 'ضريبة السلع والخدمات المتكاملة 0% (تصدير)',
    total: 'الإجمالي',
    inclusiveGst: 'المبالغ شاملة ضريبة السلع والخدمات.',
    paidRef: 'مدفوعة — مرجع الدفع {ref}.',
    receivedOn: 'تاريخ الاستلام',
    method: 'طريقة الدفع',
    reference: 'المرجع',
    againstInvoice: 'مقابل الفاتورة',
    paymentId: 'معرّف الدفعة',
    paymentThanks: 'تم استلام الدفعة مع الشكر',
    received: 'المستلم',
    refunded: 'تم استرداد هذه الدفعة لاحقًا.',
    computerGenerated: 'مستند صادر إلكترونيًا. لا يتطلب توقيعًا.',
  },
};

/** "fr-CA" → "fr"; unknown → "en". */
export function pdfLocale(tag: string | null | undefined): PdfLocale {
  const base = (tag ?? '').trim().toLowerCase().split(/[-_]/)[0];
  return (PDF_LOCALES as readonly string[]).includes(base ?? '') ? (base as PdfLocale) : 'en';
}

/**
 * Labels for a locale. Arabic only when an Arabic font is available
 * (`arabicFont`), otherwise English (Arabic glyphs would print as boxes).
 */
export function pdfLabels(locale: string | null | undefined, arabicFont = false): PdfLabels {
  const l = pdfLocale(locale);
  if (l === 'ar' && !arabicFont) return PDF_LABELS.en;
  return PDF_LABELS[l];
}

export function fill(text: string, vars: Record<string, string>): string {
  return text.replace(/\{(\w+)\}/g, (m, k: string) => vars[k] ?? m);
}
