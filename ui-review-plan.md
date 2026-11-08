# Spending Tracker UI Review & Implementation Plan

As of 2026-11-07

## Summary

The app works, but it doesn't yet tell you what needs attention, and it formats the same facts differently from page to page. This plan fixes that in six stages: shared foundations first, then the highest-traffic page (Transactions), then the Dashboard, Reports, setup pages, and finally navigation.

The review covered 13 pages at desktop (1440px) and phone (390px) width on the isolated test stack (port 3001, 1,588 transactions, one seeded activity). It used four lenses: whether important information comes through, consistency, ease of use, and organization.

Headline findings:

- The Dashboard hides what matters: about 400 uncategorized transactions and no import since 4/5/2026 go unmentioned.
- Money appears in at least five formats, and green means income on some pages and spending on others.
- Transactions has no total for filtered rows, and its split icon looks like a delete button.
- Every page is 536px too wide on a phone because the nav doesn't wrap.
- The over-time Reports chart draws about 22 overlapping lines and can't be read.

## Findings

Each finding maps to the stage that resolves it.

| Finding | Lens | Where | Stage |
| --- | --- | --- | --- |
| Money appears in 5+ formats (`-$23832.11`, `$1500.00`, `$-3,369.11`, `+$3,000.00`); about 30 one-off format calls across 14 files | Consistency | All pages | 1 |
| Green means income on Transactions/Reports, but spending on Activities | Consistency | Activities, Reports | 1 |
| Dates mix `4/1/2026` and `Mar 15, 2026`, sometimes on one page | Consistency | Activity detail | 1 |
| Deletes are quiet icons on most pages, solid red buttons on Activity detail | Consistency | Activity detail | 1 |
| Edit pencil sits by the name on some pages, in a right-hand cluster on others | Consistency | Accounts, Categories, Tags | 1 |
| Button sizes vary (header, Backup, Activity Edit, Link Transactions, filter bar) | Consistency | Several | 1 |
| Nav has no active-page highlight | Ease of use | All pages | 1 |
| Every page is 536px too wide on a phone; content has no side margin | Ease of use | All pages | 1 |
| No total for filtered rows | Information | Transactions | 2 |
| Split icon renders as a thin ✕ and reads as delete; note icon shows no state | Ease of use | Transactions | 2 |
| Two always-visible dropdowns per row (100 per page); direction shown three ways | Ease of use | Transactions | 2 |
| Uncategorized rows are faint grey italic, the opposite of an action cue | Information | Transactions | 2 |
| Entry Date column and wide account pills crowd out descriptions | Organization | Transactions | 2 |
| Some filters apply instantly, others need an Apply button | Consistency | Transactions, Reports | 2 |
| Deduplicate is the first header button | Organization | Transactions | 2 |
| Dashboard shows an undefined Net Balance and $0.00 this month; hides uncategorized count and stale imports | Information | Dashboard | 3 |
| Quick Action cards repeat the nav | Organization | Dashboard | 3 |
| Over-time chart draws about 22 overlapping lines; y-axis has no `$` | Information | Reports | 4 |
| Pie has about 20 slices, most of them slivers; its card is mostly empty | Information | Reports | 4 |
| Group Breakdown lists income (Payment/Credit −$49,861) under spending | Information | Reports | 4 |
| Mixed instant and Apply filters on one panel | Consistency | Reports | 4 |
| Accounts show no balance or transaction count | Information | Accounts | 5 |
| Categories show no usage and no parent/child grouping | Information | Categories | 5 |
| Tags page uses a small unstyled dropdown | Consistency | Tags | 5 |
| Rules hide priority, account scope and tags | Information | Automation | 5 |
| Budget reads "−$1078.23 under"; no progress bar | Information | Activity detail | 5 |
| Add Update form splits the transaction table from the updates feed | Organization | Activity detail | 5 |
| Activities table sits inside a second card (double border) | Consistency | Activities | 5 |
| 11 nav items in one row mix daily, setup and maintenance pages | Organization | All pages | 6 |
| "Group" means a rule group on Automation and a parent category on Reports | Consistency | Automation, Reports | 6 |
| Admin has a one-off "Back to Dashboard" button | Consistency | Admin | 6 |

## Stage 1: Shared foundations (implemented 2026-11-07)

One formatter, one color rule, and one set of control conventions, applied everywhere. Every later stage builds on these, so they come first. Mostly mechanical, low risk.

- [x] **Money formatter.** Extend `lib/utils/amount.ts` with one `formatMoney(amount, { signed, isCredit })`: thousands separators, sign before the `$` (`−$1,078.23`), and `+` only where direction matters. Replace the ~30 ad-hoc `toFixed`/`toLocaleString` calls across 14 files in `app/`.
- [x] **Sign convention.** A transaction shows the same sign and color everywhere, including Activity detail (today `$77.93` there vs `−$77.93` on Transactions).
- [x] **Color rule.** Red = money out, green = money in, neutral text = spending measured against a budget. Over or under budget gets its own status color. Add these as tokens in `globals.css`.
- [x] **Date format.** One style for row data (`4/1/2026`) and one for headings and feed entries (`Mar 15, 2026`), both through `lib/utils/date.ts`.
- [x] **Row actions.** Edit and delete always sit in the right-hand `.row-actions` cluster as quiet icons. Remove the solid red Delete buttons and red ✕ squares on Activity detail.
- [x] **Button sizes.** Two sizes only: standard (page headers, dialogs) and compact (inside rows and cards). Apply to Backup, Activity detail, and the Transactions filter bar.
- [x] **Active nav state.** Highlight the current page in the nav (`usePathname` in a small client nav component; `app/layout.tsx` has none today).
- [x] **Phone layout.** Let the nav collapse into a menu below ~768px, add the 16px side gutter, and let wide tables scroll inside their card instead of widening the page.

**Done when:** every page passes the screenshot check at 390px with 0px horizontal overflow, and a search of `app/` finds no money formatting outside the shared helper.

## Stage 2: Transactions (implemented 2026-11-07)

The page used most often gets clearer actions, a running total, and less visual noise. Depends on Stage 1's formatter and colors.

- [x] **Filtered total.** Show count, money out, money in, and net for the current filter (all pages of results, not just the visible 50) above the table. Respect the split rules in `buildTransactionFilters` so line items and parents aren't double-counted.
- [x] **Split icon.** Replace the ✕-looking scissors with a clear split icon from `Icon.tsx` (`split` already exists) and a tooltip. Give the note icon a filled state when a note exists, matching how tags turn orange.
- [x] **Quieter inline editing.** Show category and type as plain text that becomes a dropdown on click or focus. Drop the Type dropdown's role as a direction indicator: sign and color already carry it; keep type changes (to/from Transfer) in the dropdown only.
- [x] **Uncategorized emphasis.** Style uncategorized rows as an action cue (accent "Uncategorized" chip) and add a one-click "Uncategorized only" chip next to the search.
- [x] **Column trim.** Hide Entry Date by default (available as a toggle), shorten account pills to a short name or color dot with the full name on hover, and give descriptions the freed width.
- [x] **Filter behavior.** Apply filters as they change (debounced search), matching Automation and Activities. Remove the Filter button; keep Clear.
- [x] **Header actions.** Keep "+ Add Transaction" and "Upload CSV"; move Deduplicate to an overflow ("⋯") menu.

**Done when:** a category + date-range filter shows its total without paging, and a first-time viewer can tell split, note and tag icons apart without hovering.

## Stage 3: Dashboard (implemented 2026-11-07)

The landing page becomes a "what needs attention" view. Depends on Stage 1; reuses the Stage 2 totals query.

- [x] **Needs attention panel.** Uncategorized count (links to Transactions filtered to uncategorized), accounts with no import in 30+ days and their last date (links to Upload), and activities over budget.
- [x] **Spending summary.** Replace "Spent This Month" with the most recent month that has data, compared with the month before it and labeled with its month name, so stale data doesn't read as $0.00.
- [x] **Net Balance.** Either define it (label what it sums and whether transfers are included) or replace it with per-account totals.
- [x] **Recent transactions.** The last 10 rows, read-only, with a "View all" link.
- [x] **Active activities.** Each in-progress activity with a budget progress bar.
- [x] **Remove Quick Actions.** The nav and the panels above cover them; keep "Upload CSV" as the header action.

**Done when:** opening the app with today's test data shows the ~400 uncategorized transactions and the 7-month import gap without any clicks.

## Stage 4: Reports (implemented 2026-11-07)

Charts that answer a question at a glance. Depends on Stage 1.

- [x] **Over-time chart.** Show the top 5–6 groups plus "Other" (by total in the period), or switch to stacked monthly bars. Format the y-axis as currency.
- [x] **Pie.** Same top-N + "Other" rule, or replace with a horizontal bar chart and merge it with Group Breakdown so the empty space beside the long list goes away.
- [x] **Income out of spending.** Exclude income-type categories (Payment/Credit) and net-negative groups from spending views, or list them in a separate "Income & credits" section.
- [x] **Filters.** One behavior for the whole panel: everything applies instantly (matching Stage 2), no "Apply Filters" button.
- [x] **Drill-down.** Clicking a group bar or breakdown row opens Transactions filtered to that group and period.

**Done when:** the year-to-date view has no chart with more than about 7 series, and every number on the page can be traced to a filtered Transactions view in one click.

## Stage 5: Setup pages (implemented 2026-11-07)

Accounts, Categories, Tags, Automation and Activities share one list layout and show their usage. Depends on Stage 1. Automation is the template: header actions, instant filters, grouped rows, aligned icon actions.

- [x] **Accounts.** Add balance (or net of transactions), transaction count, and last import date as columns; remove the grey "last transaction" box.
- [x] **Categories.** Compact table with color, transaction count, period spend, and rule count. Show parent/child grouping as collapsible group rows (as on Automation). Usage counts make near-duplicates like "Phone" vs "Phone/Cable" easy to spot.
- [x] **Tags.** Same table layout; show linked categories as chips with a styled "+ Link category" control instead of the native dropdown. Consider merging into one "Categories & Tags" page with tabs.
- [x] **Automation.** Add priority, account scope, and tag columns (or a detail line under each pattern). Give categories without a color a neutral dot that doesn't read as disabled.
- [x] **Activities list.** Remove the card-in-card double border; show budget as a progress bar with spent / budget.
- [x] **Activity detail.** Order: header with budget progress bar and right-aligned Edit, then the updates timeline with the add box at its top, then linked transactions. Rewrite the budget line as "$421.77 of $1,500.00 — $1,078.23 left".

**Done when:** each setup page uses the same table component and row-action placement, and each shows at least one usage number per row.

## Stage 6: Navigation & information architecture (implemented 2026-11-07)

Group the nav by how often pages are used and clear up terminology. Last, because earlier stages may move or merge pages.

- [x] **Grouped nav.** Primary: Dashboard, Transactions, Reports, Activities. A "Setup" menu: Accounts, Categories (& Tags), Automation. A "Tools" menu: Upload, Backup, Admin, API Docs. Keep Upload reachable from the Transactions header.
- [x] **Terminology.** Rename Automation's rule groups (e.g. "Rule set") so "Group" means only a parent category, or rename parent categories to "Category group" consistently.
- [x] **Admin.** Remove "Back to Dashboard"; use the standard `PageHeader`.

**Done when:** the top nav shows at most 6 entries and every page uses `PageHeader` with no page-specific back buttons. (Amended in the follow-up: detail pages may show a small breadcrumb through `PageHeader`'s `breadcrumb` prop.)

## Sequencing & verification

| Stage | Scope | Depends on | Size |
| --- | --- | --- | --- |
| 1. Shared foundations | Formatter, colors, dates, actions, buttons, nav state, phone layout | — | Medium (wide but mechanical) |
| 2. Transactions | Totals, icons, inline editing, filters | 1 | Medium |
| 3. Dashboard | Needs-attention panels, summaries | 1, 2 (totals query) | Medium |
| 4. Reports | Top-N charts, income split, drill-down | 1 | Small–medium |
| 5. Setup pages | Shared table layout, usage columns, activity detail | 1 | Large (five pages) |
| 6. Navigation | Grouped nav, terminology, Admin header | 1–5 | Small |

Stages 3, 4 and 5 are independent of each other once Stages 1–2 land, and can go in any order.

Each stage is verified the same way:

- Rerun the screenshot capture against the isolated test stack (`docker-compose.test.yml`, app on 3001) at 1440px and 390px, and compare with the baseline set from 2026-11-07. Never against the primary instance.
- Check the capture report for 0 console errors and 0px horizontal overflow.
- `npx vitest run` passes, with new unit tests for shared helpers (`formatMoney`, totals query).
- Update `CLAUDE.md` for any new components, helpers, or moved pages in the same change.

## Follow-up: review fixes (implemented 2026-11-07)

A review of Stages 1–6 found one regression, a few bugs, figures that didn't agree with each other, and phone tables that hid the amount. Fixed:

- [x] **Deduplicate works again.** The "⋯" menu closed (and unmounted the form) before the submit ran. The menu now closes after the click, and Deduplicate reports its result as a toast.
- [x] **Small bugs.** Tag filters showed `##Tag`. A debounced search could overwrite a date changed while it was waiting. Three empty states had lint errors.
- [x] **Transfers are neutral.** Transfer amounts render as `⇄ $x` in muted text everywhere (`TxAmount`), never as red/green money in or out.
- [x] **Find transfer pairs.** A review dialog (Transactions "⋯" menu, and a Dashboard "Needs attention" row) proposes unlinked debit/credit pairs of the same amount in two accounts within 5 days, and links the checked ones. Ambiguous rows are listed for one-at-a-time linking.
- [x] **One definition of spending.** Each group's net (debits − credits, no transfers): net > 0 is spending, net < 0 is income & credits, with uncategorized split by direction. The Reports cards, lists and monthly bars, and the Dashboard card, all use it, so the cards equal the lists.
- [x] **Dashboard spending card** shows the last complete month vs the month before. Before, it compared 3 days of April with all of March.
- [x] **Consistency.** Category dots on every category name (neutral when unset). Reports chart and list share colors. Accent "Uncategorized" chip on the Dashboard. Stale accounts with the same last import collapse into one row. Month and date labels go through `lib/utils/date.ts`. Activity detail uses `PageHeader` with a breadcrumb and a compact add-update box.
- [x] **Phone rows.** Below 768px, transaction rows (Transactions, Dashboard) stack into two-line cards, so description, amount and category are visible without scrolling.
- [x] **Cleanup.** Removed duplicate nav CSS, a do-nothing helper and a hard-coded account-type list. Moved the active-activity filter into SQL, counted split parents in account totals, and made sortable setup headers keyboard buttons.

Correction to the review: in the test data, the Payment/Credit category ($49.8k) is mostly payroll deposits, i.e. real income. Card payments there were already transfers. The real transfer gap is 51 transfers with no linked partner, most of them because the card side (Quicksilver, data ends 2025-12-10) isn't imported.
