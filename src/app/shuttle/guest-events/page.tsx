import { redirect } from 'next/navigation';

/** Guest event seat limits live under Shuttle → Organisations → (org) Freeform events. */
export default function ShuttleGuestEventsRedirectPage() {
  redirect('/shuttle/organizations');
}