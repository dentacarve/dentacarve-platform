import { redirect } from 'next/navigation';

/** Old Phase 2 placeholder URL → the customer portal. */
export default function PortalRedirect() {
  redirect('/app');
}
