<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- The Lançamentos matrix is an explicit fullscreen-only mode; its fixed viewport hides all app chrome so the table can use the entire mobile landscape.
- Fullscreen matrix requests native landscape on touch devices and uses a portrait CSS rotation fallback; its scroll content centers short tables and scrolls long tables without changing financial calculations.
- Matrix display grouping uses the shared, tested topic-and-normalized-name helper rather than recurrence IDs, so standalone months join matching rows without rewriting transactions.
- Matrix row and monthly totals use the tested matrixTotal helper with the route's completion selection, so subtotals and derived balances follow the same filter as the list.
- Keep completion gesture feedback in the shared SwipeRow with captured horizontal pointers and cancellable timers, so Agenda and Lançamentos stay consistent without changing finance rules.
- All non-home content routes place QuickAddTrigger inside FilterDock; shared scroll behavior (all orientations) hides/reveals the dock without changing its reserved space or existing controls.
- Agenda disclosure preserves the current page scroll offset in a layout effect before paint instead of navigating to the card top, preventing native anchoring jumps.
- Use shared SmoothDisclosure for conditional expandable lists, retaining content after first opening to animate real height in both directions; honor reduced motion and keep closed content inert.
- The home invoice panel wraps the summary as children so its month controls stay below the summary and above the expandable card rows, sharing one month selection.
- Compras da fatura vêm de CSV importado no mês selecionado (sem Pluggy); dedupe por data+título+valor+ocorrência (src/lib/finance/csv-import.ts).
- CSV purchase groups use the shared tested purchaseGroups helper; clearing dismissed rows preserves assigned rows and the stored latest-file total.
- Keep CSV purchase date/time separate from entry creation timestamps; preserve bank wall-clock values and recover legacy metadata from stored purchases so invoice dates never invent a time.
- Recover CSV purchase metadata for all months centrally after finance hydration using stored purchase/group identities; keep creation timestamps and financial fields unchanged.
- Invoice pace aggregates CSV buckets across cards (legacy buckets only on the primary card), overlays the selected invoice and the equal-weight mean of earlier nonzero invoices using bank-date day cutoffs, and never changes financial totals.
- Reconcile changed transfers centrally in finance mutations using a persisted applied marker, so both account legs reverse/reapply atomically without retroactively changing legacy history.
- Keep transfer history in a dedicated account-card sheet reusing TransactionSheet for creation and editing, so all entry points share the same validation and balance mutations.
- Keep cash history read-only and derived from official non-card expense/income transactions; record full action timestamps centrally without replacing scheduled dates or inventing legacy times, so history never changes financial totals.
- Keep installment composition in a read-only invoice/category breakdown sharing the trend's installment predicates and the page's month/card selection, so managerial overlap never alters financial totals.
- Derive effective credit card invoices centrally via `cardSummary(...).effective` and `effectiveInvoiceTransactions` (per-card `max(planned, simulated)`), keeping stored invoice transactions untouched so expenses, projections, categories, matrix, snapshots, and invoice charts stay aligned without inflating paid bills.
- Invoice chart snapshots store effective totals for every card/month in workspace-scoped browser storage, independently of visual filters, so comparisons remain stable without modifying financial records.
- Credit card category budgets (`status: "previsto"` card entries) are shared across all cards per month: spending on any card consumes the category budget, and unconsumed budget remainder is projected exclusively on the primary (first) card (`forecast = 0` on secondary cards).
- Invoice category rows (`invoiceCategoryGroups` in `src/lib/finance/card-planning.ts`) keep `used` strictly scoped to the selected card on individual card tabs, while tracking cross-card `consumed` and `otherUsed` only for budgeted categories on the primary card so shared remaining stays accurate without inflating card totals.
- Distinguish card budgets from individual planned card expenses via `isCardBudget(entry, categories)`: explicit `plannedKind` wins, while unmarked legacy `status: "previsto"` entries count as budgets only when their description matches their category name (or "Orçamento"), preserving legacy recurring/individual items in category lists without rewriting history.
- Copy a used categorized card entry into independent individual planning via plannedCardEntryCopy; retain amount/month/card/category but never CSV identity or recurrence links, and undo only the new ID returned by addCardEntry.
- CSV purchase imports (`PurchasesCard`) are enabled per card on `/cartoes` using isolated `${cardId}|${month}` buckets, while legacy month-only buckets remain bound to the first card.
