'use client';

import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { PadlerShell } from '@/app/components/PadlerShell';
import { OrgFreeformEventsSection } from '@/components/shuttle/OrgFreeformEventsSection';
import { Button } from '@/components/ui/button';
import { PageHeader } from '@/components/ui/page';

export default function ShuttleOrganizationFreeformEventsPage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const organizationId = decodeURIComponent(String(params.organizationId ?? ''));
  const displayName = searchParams.get('name') ?? undefined;

  return (
    <PadlerShell>
      <PageHeader
        eyebrow="Shuttle · Organisations"
        title={displayName ?? 'Organisation'}
        subtitle={
          displayName
            ? `Freeform guest events · ${organizationId}`
            : `Freeform guest events for ${organizationId}`
        }
        actions={
          <Button variant="secondary" asChild>
            <Link href="/shuttle/organizations">← All organisations</Link>
          </Button>
        }
      />
      <OrgFreeformEventsSection
        organizationId={organizationId}
        organizationName={displayName}
      />
    </PadlerShell>
  );
}