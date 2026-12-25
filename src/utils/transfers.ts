import { Category, Transaction } from '../types/finance';

export interface TransferPair {
  key: string;
  date: string;
  /** Positive absolute transfer amount */
  amount: number;
  /** Outflow transaction (negative amount) */
  debit: Transaction;
  /** Inflow transaction (positive amount) */
  credit: Transaction;
}

/**
 * Detects likely inter-account transfers: two transactions on the same day
 * with the same absolute non-zero amount in two different accounts, where one
 * is a debit (negative) and the other is a credit (positive).
 *
 * Transactions already assigned to an `excluded` category are ignored.
 */
export function findTransferPairs(
  transactions: Transaction[],
  categories: Category[]
): TransferPair[] {
  const excludedCategoryIds = new Set<string>();
  for (let i = 0; i < categories.length; i += 1) {
    if (categories[i].type === 'excluded') {
      excludedCategoryIds.add(categories[i].id);
    }
  }

  const buckets = new Map<string, { debits: Transaction[]; credits: Transaction[] }>();

  for (let i = 0; i < transactions.length; i += 1) {
    const tx = transactions[i];
    if (tx.categoryId && excludedCategoryIds.has(tx.categoryId)) continue;

    const absCents = Math.round(Math.abs(tx.amount) * 100);
    if (absCents <= 0) continue;

    const bucketKey = `${tx.date}|${absCents}`;
    let bucket = buckets.get(bucketKey);
    if (!bucket) {
      bucket = { debits: [], credits: [] };
      buckets.set(bucketKey, bucket);
    }

    if (tx.amount < 0) {
      bucket.debits.push(tx);
    } else if (tx.amount > 0) {
      bucket.credits.push(tx);
    }
  }

  const sortTx = (a: Transaction, b: Transaction) =>
    a.account.localeCompare(b.account) ||
    a.description.localeCompare(b.description) ||
    a.id.localeCompare(b.id);

  const pairs: TransferPair[] = [];

  for (const [, bucket] of buckets.entries()) {
    if (bucket.debits.length === 0 || bucket.credits.length === 0) continue;

    bucket.debits.sort(sortTx);
    bucket.credits.sort(sortTx);

    const usedCredits = new Set<number>();

    for (let d = 0; d < bucket.debits.length; d += 1) {
      const debit = bucket.debits[d];
      const debitAccount = debit.account.trim().toLowerCase();

      for (let c = 0; c < bucket.credits.length; c += 1) {
        if (usedCredits.has(c)) continue;
        const credit = bucket.credits[c];
        const creditAccount = credit.account.trim().toLowerCase();

        if (debitAccount === creditAccount) continue;

        usedCredits.add(c);
        pairs.push({
          key: `${debit.id}::${credit.id}`,
          date: debit.date,
          amount: Math.abs(debit.amount),
          debit,
          credit,
        });
        break;
      }
    }
  }

  pairs.sort(
    (a, b) =>
      b.date.localeCompare(a.date) ||
      b.amount - a.amount ||
      a.debit.account.localeCompare(b.debit.account) ||
      a.credit.account.localeCompare(b.credit.account) ||
      a.key.localeCompare(b.key)
  );

  return pairs;
}
