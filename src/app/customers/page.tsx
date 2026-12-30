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

function matchesParty(row: PartyDirectoryRow, needle: string): boolean {
  if (!needle) return true;
  return [row.displayName, row.email, row.phone, row.userId, row.roleLabel, row.roleRaw, row.organizationName]
    .filter(Boolean)
    .some((value) => String(value).toLowerCase().includes(needle));
}

export default function CustomersPage() {
  const [mode, setMode] = useState<Mode>('directory');
  const [q, setQ] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [customerUserId, setCustomerUserId] = useState('');
  const [bookingRef, setBookingRef] = useState('');
  const [paymentRef, setPaymentRef] = useState('');

  const [allParties, setAllParties] = useState<PartyDirectoryRow[]>([]);
  const [cases, setCases] = useState<CaseSummary[]>([]);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [forbidden, setForbidden] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lookupSearched, setLookupSearched] = useState(false);

  const loadDirectory = useCallback(async () => {
    setLoading(true);
    setError(null);
    setForbidden(false);
    try {
      const result = await listParties();
      setAllParties(result.hits ?? []);
    } catch (err) {
      setAllParties([]);
      if (isForbiddenError(err)) setForbidden(true);
      else setError(err instanceof Error ? err.message : 'Unable to load customers');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDirectory();
  }, [loadDirectory]);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return allParties.filter((row) => matchesParty(row, needle));
  }, [allParties, q]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const pageRows = useMemo(() => {
    const start = page * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, page]);

  useEffect(() => {
    setPage(0);
  }, [q]);

  const downloadPeopleCsv = () => {
    if (filtered.length === 0) return;
    const headers = [
      'User id',
      'Name',
      'Email',
      'Phone',
      'Role',
      'Role (raw)',
      'Organisation',
      'Match source',
      'Health'
    ];
    const rows = filtered.map((p) => [
      p.userId ?? '',
      p.displayName ?? '',
      p.email ?? '',
      p.phone ?? '',
      p.roleLabel ?? '',
      p.roleRaw ?? '',
      p.organizationName ?? '',
      p.matchSource ?? '',
      p.dependencyHealth ?? ''
    ]);
    const stamp = slugForFilename(q || 'all-customers', 'customers');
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
        subtitle="All people and operators. Filter the table, then download it as CSV."
        actions={
          <>
            <Button type="button" variant="secondary" size="sm" onClick={() => void loadDirectory()} disabled={loading}>
              Refresh
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={downloadPeopleCsv}
              disabled={filtered.length === 0}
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
          placeholder="Filter by name, email, phone, user id, role, organisation"
          hint={`${filtered.length} of ${allParties.length}`}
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

      {mode === 'directory' && !loading && !forbidden && !error && filtered.length === 0 ? (
        <StatePanel
          kind="empty"
          message={allParties.length === 0 ? 'No customers returned.' : 'No customers match this filter.'}
        />
      ) : null}

      {mode === 'directory' && !loading && !forbidden && !error && filtered.length > 0 ? (
        <Card className="mb-5 overflow-hidden p-0">
          <CardHeader className="px-5 pt-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <CardTitle>Customers</CardTitle>
                <CardDescription>
                  {filtered.length} row{filtered.length === 1 ? '' : 's'}. Download CSV exports every filtered row,
                  not just this page.
                </CardDescription>
              </div>
              <Button type="button" variant="secondary" size="sm" onClick={downloadPeopleCsv}>
                Download CSV
              </Button>
            </div>
          </CardHeader>
          <CardContent className="px-0 pb-0">
            <DataTable columns={partyColumns} data={pageRows} />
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