import type { NavigatorScreenParams } from '@react-navigation/native';

export type TabParamList = {
  Home: undefined;
  Cases: undefined;
  New: undefined;
  Alerts: undefined;
  Account: undefined;
};

export type RootStackParamList = {
  Login: undefined;
  Onboarding: undefined;
  Main: NavigatorScreenParams<TabParamList> | undefined;
  CaseDetail: { caseId: string };
  /** Designer ↔ doctor chat for a case. */
  CaseChat: { caseId: string; reference?: string };
  Preview: { caseId: string; designVersionId?: string };
  RequestChanges: { caseId: string; designVersionId: string };
  Payment: { caseId: string };
  /** subject = what the payment is for (a case id, or "plan:<code>") — keys the device's open-payment memory. */
  BankTransfer: { paymentId: string; subject: string; caseId?: string };
  PaymentStatus: { paymentId: string; caseId?: string; subject?: string };
  Plan: undefined;
  Invoices: undefined;
  Statements: undefined;
  PdfViewer: { uri: string; title: string };
  NewOrder: undefined;
  NotificationPreferences: undefined;
  DeleteAccount: undefined;
  ConnectedScanners: undefined;
  /** Hidden staff area (5 taps on the version, listed phones only). */
  Admin: undefined;
};

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace ReactNavigation {
    // eslint-disable-next-line @typescript-eslint/no-empty-object-type
    interface RootParamList extends RootStackParamList {}
  }
}
