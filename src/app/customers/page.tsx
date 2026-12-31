'use client';

import Link from 'next/link';
import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { PadlerShell } from '@/app/components/PadlerShell';
import { CaseTable } from '@/components/crm/CaseTable';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { DataTable, serialColumn, type DataTableColumn } from '@/components/ui/data-table';
import { FieldLabel, Input } from '@/components/ui/field';
import { FilterBar, ListSearch, PageHeader, Pagination, StatePanel } from '@/components/ui/page';
import { cn } from '@/lib/utils';
import { crmLookup, isForbiddenError, listParties } from '@/lib/api';
import { buildCsv, downloadTextFile, slugForFilename } from '@/lib/csv';
import type { CaseSummary, PartyDirectoryRow } from '@/lib/types';

type Mode = 'directory' | 'lookup';

const PAGE_SIZE = 50;

export default function CustomersPage() {
  const [mode, setMode] = useState<Mode>('directory');
  const [q, setQ] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [customerUserId, setCustomerUserId] = useState('');
  const [bookingRef, setBookingRef] = useState('');
  const [paymentRef, setPaymentRef] = useState('');

  const [pageParties, setPageParties] = useState<PartyDirectoryRow[]>([]);
  const [totalCustomers, setTotalCustomers] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [directorySyncedAt, setDirectorySyncedAt] = useState<string | null>(null);
  const [debouncedQ, setDebouncedQ] = useState('');
  const [cases, setCases] = useState<CaseSummary[]>([]);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [forbidden, setForbidden] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lookupSearched, setLookupSearched] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQ(q.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [q]);

  useEffect(() => {
    setPage(0);
  }, [debouncedQ]);

  const loadDirectory = useCallback(
    async (targetPage: number, query: string, refresh = false) => {
      setLoading(true);
      setError(null);
      setForbidden(false);
      try {
        const result = await listParties({
          page: targetPage,
          size: PAGE_SIZE,
          q: query || undefined,
          refresh
        });
        setPageParties(result.hits ?? []);
        setTotalCustomers(result.total ?? 0);
        setTotalPages(Math.max(1, result.totalPages ?? 1));
        setDirectorySyncedAt(result.directorySyncedAt ?? null);
      } catch (err) {
        setPageParties([]);
        setTotalCustomers(0);
        setTotalPages(1);
        if (isForbiddenError(err)) setForbidden(true);
        else setError(err instanceof Error ? err.message : 'Unable to load customers');
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    void loadDirectory(page, debouncedQ, false);
  }, [page, debouncedQ, loadDirectory]);

  const downloadPeopleCsv = async () => {
    if (totalCustomers === 0) return;
    const collected: PartyDirectoryRow[] = [];
    let csvPage = 0;
    let last = false;
    while (!last && csvPage < 200) {
      const chunk = await listParties({
        page: csvPage,
        size: 100,
        q: debouncedQ || undefined
      });
      collected.push(...(chunk.hits ?? []));
      last = chunk.last ?? true;
      csvPage += 1;
    }
    if (collected.length === 0) return;
    const headers = [
      'User id',
      'Name',
      'Email',
      'Phone',
      'Role',
      'Role (raw)',
      'Organisation',
      'Match source',
      'Services',
      'Health'
    ];
    const rows = collected.map((p) => [
      p.userId ?? '',
      p.displayName ?? '',
      p.email ?? '',
      p.phone ?? '',
      p.roleLabel ?? '',
      p.roleRaw ?? '',
      p.organizationName ?? '',
      p.matchSource ?? '',
      p.servicesUsed?.join('; ') ?? '',
      p.dependencyHealth ?? ''
    ]);
    const stamp = slugForFilename(debouncedQ || 'all-customers', 'customers');
    downloadTextFile(buildCsv(headers, rows), `padler-customers-${stamp}.csv`);
  };

  const downloadCasesCsv = () => {
    if (cases.length === 0) return;
    const headers = [
      'Case number',
      'Subject',
      'Status',
      'Priority',
      'Severity',
      'Customer user id',
      'Customer email',
      'Customer name',
      'Product',
      'Queue',
      'Updated at'
    ];
    const rows = cases.map((c) => [
      c.caseNumber ?? '',
      c.subject ?? '',
      c.status ?? '',
      c.priority ?? '',
      c.severity ?? '',
      c.customerUserId ?? '',
      c.customerEmail ?? '',
      c.customerName ?? '',
      c.productKey ?? '',
      c.queueKey ?? '',
      c.updatedAt ?? ''
    ]);
    const stamp = slugForFilename(customerUserId || email || 'lookup', 'cases');
    downloadTextFile(buildCsv(headers, rows), `padler-cases-${stamp}.csv`);
  };

  const runLookup = async (e: FormEvent) => {
    e.preventDefault();
    setLookupLoading(true);
    setError(null);
    setForbidden(false);
    setLookupSearched(true);
    try {
      const rows = await crmLookup({
        email,
        phone,
        customerUserId,
        bookingRef,
        paymentRef
      });
      setCases(rows);
    } catch (err) {
      setCases([]);
      if (isForbiddenError(err)) setForbidden(true);
      else setError(err instanceof Error ? err.message : 'Lookup failed');
    } finally {
      setLookupLoading(false);
    }
  };

  const partyColumns = useMemo<DataTableColumn<PartyDirectoryRow>[]>(
    () => [
      serialColumn<PartyDirectoryRow>({ page, pageSize: PAGE_SIZE }),
      {
        header: 'Name',
        accessorKey: 'displayName',
        cell: ({ row }) => {
          const uid = row.original.userId;
          const name = row.original.displayName ?? '—';
          return uid ? (
            <Link
              href={`/customers/${encodeURIComponent(uid)}`}
              className="font-medium text-blue-700 hover:underline"
            >
              {name}
            </Link>
          ) : (
            name
          );
        }
      },
      {
        header: 'Email',
        accessorKey: 'email',
        cell: ({ row }) => row.original.email ?? '—'
      },
      {
        header: 'Phone',
        accessorKey: 'phone',
        cell: ({ row }) => row.original.phone ?? '—'
      },
      {
        header: 'Role',
        accessorKey: 'roleLabel',
        cell: ({ row }) => row.original.roleLabel ?? row.original.roleRaw ?? '—'
      },
      {
        header: 'Organisation',
        accessorKey: 'organizationName',
        cell: ({ row }) => row.original.organizationName ?? '—'
      },
      {
        header: 'Services',
        accessorKey: 'servicesUsed',
        cell: ({ row }) => {
          const services = row.original.servicesUsed;
          if (!services?.length) return '—';
          return services.join(', ');
        }
      }
    ],
    [page]
  );

  const busy = mode === 'directory' ? loading : lookupLoading;

  return (
    <PadlerShell>
      <PageHeader
        eyebrow="Care"
        title="Customers"
        subtitle="Registered accounts, operators, and unique people from Trip Jotter and other product bookings."
        actions={
          <>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => void loadDirectory(page, debouncedQ, true)}
              disabled={loading}
            >
              Refresh
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => void downloadPeopleCsv()}
              disabled={totalCustomers === 0 || loading}
            >
              Download CSV
            </Button>
          </>
        }
      />

      <div
        className="mb-4 inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-sm"
        role="tablist"
        aria-label="Customer find modes"
      >
        {(
          [
            { id: 'directory', label: 'All customers' },
            { id: 'lookup', label: 'Exact lookup' }
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={mode === tab.id}
            className={cn(
              'rounded-lg px-3 py-2 text-sm font-semibold transition',
              mode === tab.id
                ? 'bg-blue-50 text-blue-800'
                : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
            )}
            onClick={() => setMode(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {mode === 'directory' ? (
        <ListSearch
          value={q}
          onChange={setQ}
          placeholder="Filter by name, email, phone, user id, role, organisation, service"
          hint={
            directorySyncedAt
              ? `${totalCustomers} customers · index ${directorySyncedAt.slice(0, 16).replace('T', ' ')}`
              : `${totalCustomers} customers`
          }
        />
      ) : (
        <FilterBar onSubmit={runLookup} className="items-end">
          <FieldLabel className="min-w-[160px]">
            Email
            <Input value={email} onChange={(e) => setEmail(e.target.value)} type="email" />
          </FieldLabel>
          <FieldLabel className="min-w-[140px]">
            Phone
            <Input value={phone} onChange={(e) => setPhone(e.target.value)} />
          </FieldLabel>
          <FieldLabel className="min-w-[160px]">
            Customer id
            <Input value={customerUserId} onChange={(e) => setCustomerUserId(e.target.value)} />
          </FieldLabel>
          <FieldLabel className="min-w-[140px]">
            Booking ref
            <Input value={bookingRef} onChange={(e) => setBookingRef(e.target.value)} />
          </FieldLabel>
          <FieldLabel className="min-w-[140px]">
            Payment ref
            <Input value={paymentRef} onChange={(e) => setPaymentRef(e.target.value)} />
          </FieldLabel>
          <Button type="submit" variant="primary" disabled={lookupLoading}>
            Lookup
          </Button>
        </FilterBar>
      )}

      {busy ? <StatePanel kind="loading" /> : null}
      {forbidden ? <StatePanel kind="forbidden" /> : null}
      {error ? <StatePanel kind="error" message={error} /> : null}

      {mode === 'directory' && !loading && !forbidden && !error && pageParties.length === 0 ? (
        <StatePanel
          kind="empty"
          message={
            totalCustomers === 0 && !debouncedQ
              ? 'No customers returned.'
              : 'No customers match this filter.'
          }
        />
      ) : null}

      {mode === 'directory' && !loading && !forbidden && !error && pageParties.length > 0 ? (
        <Card className="mb-5 overflow-hidden p-0">
          <CardHeader className="px-5 pt-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <CardTitle>Customers</CardTitle>
                <CardDescription>
                  {totalCustomers} row{totalCustomers === 1 ? '' : 's'}. Download CSV exports every matching row,
                  not just this page.
                </CardDescription>
              </div>
              <Button type="button" variant="secondary" size="sm" onClick={downloadPeopleCsv}>
                Download CSV
              </Button>
            </div>
          </CardHeader>
          <CardContent className="px-0 pb-0">
            <DataTable columns={partyColumns} data={pageParties} />
            <div className="border-t border-slate-100 px-5 py-3">
              <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />
            </div>
          </CardContent>
        </Card>
      ) : null}

      {mode === 'lookup' && lookupSearched && !lookupLoading && !forbidden && !error && cases.length === 0 ? (
        <StatePanel kind="empty" message="No cases matched." />
      ) : null}

      {mode === 'lookup' && !lookupLoading && !forbidden && !error && cases.length > 0 ? (
        <Card className="overflow-hidden p-0">
          <CardHeader className="px-5 pt-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <CardTitle>Matched cases</CardTitle>
                <CardDescription>Cases connected to this lookup.</CardDescription>
              </div>
              <Button type="button" variant="secondary" size="sm" onClick={downloadCasesCsv}>
                Download CSV
              </Button>
            </div>
          </CardHeader>
          <CardContent className="px-0 pb-0">
            <CaseTable rows={cases} />
            {cases[0]?.customerUserId ? (
              <p className="border-t border-slate-100 px-5 py-3 text-sm">
                <Link
                  href={`/customers/${encodeURIComponent(cases[0].customerUserId)}`}
                  className="font-medium text-blue-700 hover:underline"
                >
                  Open customer profile for {cases[0].customerUserId}
                </Link>
              </p>
            ) : null}
          </CardContent>
        </Card>
      ) : null}
    </PadlerShell>
  );
}