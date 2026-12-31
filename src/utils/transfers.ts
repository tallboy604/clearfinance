import type { Category, Transaction } from "../types/finance";
import { compareIsoDateDesc, compareLocaleStrings } from "./sortHelpers";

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
interface TransferBucket {
  debits: Transaction[];
  credits: Transaction[];
}

function compareTransferTransactions(a: Transaction, b: Transaction): number {
  return (
    compareLocaleStrings(a.account, b.account) ||
    compareLocaleStrings(a.description, b.description) ||
    compareLocaleStrings(a.id, b.id)
  );
}

function compareTransferPairs(a: TransferPair, b: TransferPair): number {
  return (
    compareIsoDateDesc(a.date, b.date) ||
    b.amount - a.amount ||
    compareLocaleStrings(a.debit.account, b.debit.account) ||
    compareLocaleStrings(a.credit.account, b.credit.account) ||
    compareLocaleStrings(a.key, b.key)
  );
}

function buildTransferBuckets(
  transactions: Transaction[],
  excludedCategoryIds: ReadonlySet<string>,
): Map<string, TransferBucket> {
  const buckets = new Map<string, TransferBucket>();

  for (const tx of transactions) {
    if (tx.categoryId && excludedCategoryIds.has(tx.categoryId)) continue;
    const absCents = Math.round(Math.abs(tx.amount) * 100);
    if (absCents <= 0 || tx.amount === 0) continue;

    const bucketKey = `${tx.date}|${absCents}`;
    let bucket = buckets.get(bucketKey);
    if (!bucket) {
      bucket = { debits: [], credits: [] };
      buckets.set(bucketKey, bucket);
    }

    if (tx.amount < 0) {
      bucket.debits.push(tx);
    } else {
      bucket.credits.push(tx);
    }
  }

  return buckets;
}

function findMatchingCreditIndex(
  debitAccount: string,
  credits: Transaction[],
  usedCredits: ReadonlySet<number>,
): number {
  for (let c = 0; c < credits.length; c += 1) {
    if (usedCredits.has(c)) continue;
    const creditAccount = credits[c].account.trim().toLowerCase();
    if (debitAccount !== creditAccount) return c;
  }
  return -1;
}

function matchBucketPairs(bucket: TransferBucket): TransferPair[] {
  if (bucket.debits.length === 0 || bucket.credits.length === 0) return [];

  bucket.debits.sort(compareTransferTransactions);
  bucket.credits.sort(compareTransferTransactions);

  const pairs: TransferPair[] = [];
  const usedCredits = new Set<number>();

  for (const debit of bucket.debits) {
    const creditIdx = findMatchingCreditIndex(
      debit.account.trim().toLowerCase(),
      bucket.credits,
      usedCredits,
    );
    if (creditIdx < 0) continue;

    const credit = bucket.credits[creditIdx];
    usedCredits.add(creditIdx);
    pairs.push({
      key: `${debit.id}::${credit.id}`,
      date: debit.date,
      amount: Math.abs(debit.amount),
      debit,
      credit,
    });
  }

  return pairs;
}

export function findTransferPairs(
  transactions: Transaction[],
  categories: Category[],
): TransferPair[] {
  const excludedCategoryIds = new Set(
    categories.filter((c) => c.type === "excluded").map((c) => c.id),
  );
  const buckets = buildTransferBuckets(transactions, excludedCategoryIds);
  const pairs: TransferPair[] = [];

  for (const bucket of buckets.values()) {
    pairs.push(...matchBucketPairs(bucket));
  }

  pairs.sort(compareTransferPairs);
  return pairs;
}
