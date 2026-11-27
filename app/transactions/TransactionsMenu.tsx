'use client';

import { useState, useTransition } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import OverflowMenu from '@/app/components/OverflowMenu';
import { ToastProvider, useToast } from '@/app/components/Toast';
import { deduplicateTransactions } from '@/lib/actions/transactions';
import FindTransfersDialog from './FindTransfersDialog';
import { pluralize } from '@/lib/utils/text';

/**
 * The Transactions header "⋯" menu: Find transfer pairs (also opened by
 * `?findTransfers=1`, the Dashboard's link) and Deduplicate. Results show as toasts.
 */
export default function TransactionsMenu() {
  return (
    <ToastProvider>
      <Menu />
    </ToastProvider>
  );
}

function Menu() {
  const toast = useToast();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [pending, startTransition] = useTransition();
  const [findOpen, setFindOpen] = useState(searchParams.get('findTransfers') === '1');

  const closeFind = () => {
    setFindOpen(false);
    if (searchParams.has('findTransfers')) {
      const p = new URLSearchParams(searchParams);
      p.delete('findTransfers');
      const qs = p.toString();
      router.replace(`${pathname}${qs ? `?${qs}` : ''}`, { scroll: false });
    }
  };

  const dedupe = () =>
    startTransition(async () => {
      try {
        const removed = await deduplicateTransactions();
        toast(removed === 0 ? 'No duplicates found' : `Removed ${pluralize(removed, 'duplicate')}`);
      } catch {
        toast('Deduplicate failed', 'error');
      }
    });

  return (
    <>
      <OverflowMenu>
        <button type="button" className="overflow-menu-item" role="menuitem" onClick={() => setFindOpen(true)}>
          Find transfer pairs…
        </button>
        <button type="button" className="overflow-menu-item" role="menuitem" onClick={dedupe} disabled={pending}>
          {pending ? 'Deduplicating…' : 'Deduplicate'}
        </button>
      </OverflowMenu>
      {findOpen && (
        <FindTransfersDialog
          onClose={closeFind}
          onLinked={(n) => toast(n === 0 ? 'No pairs were linked' : `Linked ${n} transfer pair${n === 1 ? '' : 's'}`)}
        />
      )}
    </>
  );
}
