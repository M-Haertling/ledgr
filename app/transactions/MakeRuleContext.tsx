'use client';

import { createContext, useCallback, useContext, useState } from 'react';
import { useRouter } from 'next/navigation';
import RuleDialog, { EMPTY_RULE, type CategoryOption, type NamedOption, type RuleDraft } from '@/app/automation/RuleDialog';
import { useToast } from '@/app/components/Toast';
import { suggestRulePattern } from '@/lib/utils/bulkTransactions';
import { pluralize } from '@/lib/utils/text';

/** What the rule dialog needs to offer its options, loaded by the Transactions page. */
export type RuleDialogData = {
  categoryOptions: CategoryOption[];
  accounts: NamedOption[];
  tags: NamedOption[];
  ruleTypes: string[];
};

type OpenRule = (from: { description: string; categoryId: number | null }) => void;

const MakeRuleContext = createContext<OpenRule | null>(null);

/**
 * Hosts the Automation `RuleDialog` on the Transactions page, so a category
 * change (via its toast) or a single selected row can become a rule. The draft
 * starts from `suggestRulePattern(description)` and the transaction's category.
 */
export function MakeRuleProvider({ data, children }: { data: RuleDialogData; children: React.ReactNode }) {
  const router = useRouter();
  const toast = useToast();
  const [dialog, setDialog] = useState<{ draft: RuleDraft; key: number } | null>(null);

  const open = useCallback<OpenRule>(({ description, categoryId }) => {
    setDialog({ draft: { ...EMPTY_RULE, pattern: suggestRulePattern(description), categoryId }, key: Date.now() });
  }, []);

  return (
    <MakeRuleContext.Provider value={open}>
      {children}
      {dialog && (
        <RuleDialog
          key={dialog.key}
          open
          initial={dialog.draft}
          categoryOptions={data.categoryOptions}
          accounts={data.accounts}
          tags={data.tags}
          ruleTypes={data.ruleTypes}
          onClose={() => setDialog(null)}
          onSaved={(result, draft, ran) => {
            setDialog(null);
            toast(ran
              ? `Created rule “${draft.pattern.trim()}” and categorized ${pluralize(result.affected ?? 0, 'transaction')}`
              : `Created rule “${draft.pattern.trim()}”. New uploads will use it.`);
            router.refresh();
          }}
        />
      )}
    </MakeRuleContext.Provider>
  );
}

/** Opens the rule dialog for a transaction, or null outside a `MakeRuleProvider`. */
export function useMakeRule(): OpenRule | null {
  return useContext(MakeRuleContext);
}
