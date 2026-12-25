import { Category, FlowType, Transaction } from '../types/finance';

export interface DuplicateGroup {
  key: string;
  date: string;
  amount: number;
  transactions: Transaction[];
}

export function makeDuplicatePairKey(idA: string, idB: string): string {
  return idA < idB ? `${idA}::${idB}` : `${idB}::${idA}`;
}

export function getGroupPairKeys(transactions: Transaction[]): string[] {
  const keys: string[] = [];
  for (let i = 0; i < transactions.length; i += 1) {
    for (let j = i + 1; j < transactions.length; j += 1) {
      keys.push(makeDuplicatePairKey(transactions[i].id, transactions[j].id));
    }
  }
  return keys;
}

function getTransactionFlowType(
  tx: Transaction,
  categoryMap: Map<string, Category>
): FlowType {
  const cat = tx.categoryId ? categoryMap.get(tx.categoryId) : undefined;
  if (cat) return cat.type;
  return tx.amount >= 0 ? 'income' : 'expense';
}

/**
 * Finds groups of possible duplicate transactions matching on the exact same
 * date, exact amount, account, and type (expense / income / excluded), ignoring
 * any pairs explicitly marked as not duplicates.
 * Connected components ensure that if A and B were dismissed, a newly added C
 * with the same criteria still surfaces against A and B.
 */
export function findDuplicateGroups(
  transactions: Transaction[],
  ignoredPairs: ReadonlySet<string>,
  categories: Category[] = []
): DuplicateGroup[] {
  const categoryMap = new Map<string, Category>();
  for (let i = 0; i < categories.length; i += 1) {
    categoryMap.set(categories[i].id, categories[i]);
  }

  const buckets = new Map<string, Transaction[]>();
  for (let i = 0; i < transactions.length; i += 1) {
    const tx = transactions[i];
    const normalizedAccount = tx.account.trim().toLowerCase();
    const txType = getTransactionFlowType(tx, categoryMap);
    const bucketKey = `${tx.date}|${tx.amount.toFixed(2)}|${normalizedAccount}|${txType}`;
    let list = buckets.get(bucketKey);
    if (!list) {
      list = [];
      buckets.set(bucketKey, list);
    }
    list.push(tx);
  }

  const groups: DuplicateGroup[] = [];

  for (const [bucketKey, list] of buckets.entries()) {
    if (list.length < 2) continue;

    const visited = new Array<boolean>(list.length).fill(false);

    for (let start = 0; start < list.length; start += 1) {
      if (visited[start]) continue;
      const component: Transaction[] = [];
      const stack = [start];
      visited[start] = true;

      while (stack.length > 0) {
        const idx = stack.pop()!;
        const current = list[idx];
        component.push(current);

        for (let next = 0; next < list.length; next += 1) {
          if (visited[next]) continue;
          const pairKey = makeDuplicatePairKey(current.id, list[next].id);
          if (!ignoredPairs.has(pairKey)) {
            visited[next] = true;
            stack.push(next);
          }
        }
      }

      if (component.length >= 2) {
        component.sort(
          (a, b) =>
            a.description.localeCompare(b.description) || a.id.localeCompare(b.id)
        );
        const first = component[0];
        groups.push({
          key: `${bucketKey}::${first.id}`,
          date: first.date,
          amount: first.amount,
          transactions: component,
        });
      }
    }
  }

  groups.sort(
    (a, b) =>
      b.date.localeCompare(a.date) ||
      Math.abs(b.amount) - Math.abs(a.amount) ||
      a.key.localeCompare(b.key)
  );

  return groups;
}

export function getDuplicateTransactionIds(groups: DuplicateGroup[]): Set<string> {
  const ids = new Set<string>();
  for (let i = 0; i < groups.length; i += 1) {
    const txs = groups[i].transactions;
    for (let j = 0; j < txs.length; j += 1) {
      ids.add(txs[j].id);
    }
  }
  return ids;
}
