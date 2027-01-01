import { describe, expect, it } from "vitest";
import type {
  CategorizationRule,
  Category,
  Transaction,
} from "../../types/finance";
import {
  applyDeleteCategoryFromLedger,
  applyDeleteTagFromLedger,
  applyMergeTagToLedger,
  applyTagUpdateToTransaction,
  applyUpdateAccountInLedger,
  computeCashflowAnnualSummary,
  deriveAccountsList,
  deriveLedgerAccounts,
  groupTransactionsByYear,
  moveRuleBefore,
  reorderRulesByDirection,
} from "../appStateHelpers";
import { createEmptyLedger } from "../defaults";

const catFood: Category = {
  id: "cat_food",
  name: "Food",
  type: "expense",
  parentId: null,
  sortOrder: 1,
};

const catGroceries: Category = {
  id: "cat_groc",
  name: "Groceries",
  type: "expense",
  parentId: "cat_food",
  sortOrder: 2,
};

const catOther: Category = {
  id: "cat_other",
  name: "Other",
  type: "expense",
  parentId: null,
  sortOrder: 3,
};

const catTransfer: Category = {
  id: "cat_xfer",
  name: "Transfer",
  type: "excluded",
  parentId: null,
  sortOrder: 4,
};

function makeRule(
  id: string,
  priority: number,
  categoryId = "cat_food",
  tagIds?: string[],
): CategorizationRule {
  return {
    id,
    keyword: id,
    matchType: "contains",
    appliesTo: "all",
    categoryId,
    priority,
    enabled: true,
    ...(tagIds ? { tagIds } : {}),
  };
}

function makeTx(overrides: Partial<Transaction> = {}): Transaction {
  return {
    id: "tx_1",
    date: "2026-03-10",
    description: "Store",
    originalDescription: "Store",
    amount: -50,
    account: "Chequing",
    categoryId: "cat_food",
    notes: "",
    source: "manual",
    importHash: "hash_1",
    ...overrides,
  };
}

describe("appStateHelpers", () => {
  describe("reorderRulesByDirection", () => {
    it("moves a middle rule up one position and normalizes priorities to sequential integers", () => {
      // Arrange
      const rules = [
        makeRule("r1", 10),
        makeRule("r2", 20),
        makeRule("r3", 30),
      ];

      // Act
      const result = reorderRulesByDirection(rules, "r2", "up");

      // Assert
      expect(result?.map((r) => [r.id, r.priority])).toEqual([
        ["r2", 1],
        ["r1", 2],
        ["r3", 3],
      ]);
    });

    it("moves a middle rule down one position and normalizes priorities", () => {
      // Arrange
      const rules = [
        makeRule("r1", 10),
        makeRule("r2", 20),
        makeRule("r3", 30),
      ];

      // Act
      const result = reorderRulesByDirection(rules, "r2", "down");

      // Assert
      expect(result?.map((r) => [r.id, r.priority])).toEqual([
        ["r1", 1],
        ["r3", 2],
        ["r2", 3],
      ]);
    });

    it("moves the lowest-priority rule to the top position", () => {
      // Arrange
      const rules = [
        makeRule("r1", 10),
        makeRule("r2", 20),
        makeRule("r3", 30),
      ];

      // Act
      const result = reorderRulesByDirection(rules, "r3", "top");

      // Assert
      expect(result?.map((r) => [r.id, r.priority])).toEqual([
        ["r3", 1],
        ["r1", 2],
        ["r2", 3],
      ]);
    });

    it("moves the highest-priority rule to the bottom position", () => {
      // Arrange
      const rules = [
        makeRule("r1", 10),
        makeRule("r2", 20),
        makeRule("r3", 30),
      ];

      // Act
      const result = reorderRulesByDirection(rules, "r1", "bottom");

      // Assert
      expect(result?.map((r) => [r.id, r.priority])).toEqual([
        ["r2", 1],
        ["r3", 2],
        ["r1", 3],
      ]);
    });

    it("sorts unsorted input rules by priority before reordering", () => {
      // Arrange
      const unsortedRules = [
        makeRule("r3", 300),
        makeRule("r1", 5),
        makeRule("r2", 50),
      ];

      // Act
      const result = reorderRulesByDirection(unsortedRules, "r3", "up");

      // Assert
      expect(result?.map((r) => [r.id, r.priority])).toEqual([
        ["r1", 1],
        ["r3", 2],
        ["r2", 3],
      ]);
    });

    it("returns null when moving the highest-priority rule up", () => {
      // Arrange
      const rules = [makeRule("r1", 1), makeRule("r2", 2)];

      // Act
      const result = reorderRulesByDirection(rules, "r1", "up");

      // Assert
      expect(result).toBeNull();
    });

    it("returns null when moving the highest-priority rule to the top", () => {
      // Arrange
      const rules = [makeRule("r1", 1), makeRule("r2", 2)];

      // Act
      const result = reorderRulesByDirection(rules, "r1", "top");

      // Assert
      expect(result).toBeNull();
    });

    it("returns null when moving the lowest-priority rule down", () => {
      // Arrange
      const rules = [makeRule("r1", 1), makeRule("r2", 2)];

      // Act
      const result = reorderRulesByDirection(rules, "r2", "down");

      // Assert
      expect(result).toBeNull();
    });

    it("returns null when moving the lowest-priority rule to the bottom", () => {
      // Arrange
      const rules = [makeRule("r1", 1), makeRule("r2", 2)];

      // Act
      const result = reorderRulesByDirection(rules, "r2", "bottom");

      // Assert
      expect(result).toBeNull();
    });

    it("returns null when the specified rule id does not exist", () => {
      // Arrange
      const rules = [makeRule("r1", 1), makeRule("r2", 2)];

      // Act
      const result = reorderRulesByDirection(rules, "missing", "top");

      // Assert
      expect(result).toBeNull();
    });
  });

  describe("moveRuleBefore", () => {
    it("moves a lower-priority rule immediately before a higher-priority target rule", () => {
      // Arrange
      const rules = [
        makeRule("r1", 10),
        makeRule("r2", 20),
        makeRule("r3", 30),
      ];

      // Act
      const result = moveRuleBefore(rules, "r3", "r1");

      // Assert
      expect(result?.map((r) => [r.id, r.priority])).toEqual([
        ["r3", 1],
        ["r1", 2],
        ["r2", 3],
      ]);
    });

    it("returns null when attempting to move a higher-priority rule before a lower-priority rule", () => {
      // Arrange
      const rules = [makeRule("r1", 1), makeRule("r2", 2), makeRule("r3", 3)];

      // Act
      const result = moveRuleBefore(rules, "r1", "r3");

      // Assert
      expect(result).toBeNull();
    });

    it("returns null when attempting to move a rule before itself", () => {
      // Arrange
      const rules = [makeRule("r1", 1), makeRule("r2", 2)];

      // Act
      const result = moveRuleBefore(rules, "r2", "r2");

      // Assert
      expect(result).toBeNull();
    });

    it("returns null when the source rule id does not exist", () => {
      // Arrange
      const rules = [makeRule("r1", 1), makeRule("r2", 2)];

      // Act
      const result = moveRuleBefore(rules, "missing", "r1");

      // Assert
      expect(result).toBeNull();
    });

    it("returns null when the target rule id does not exist", () => {
      // Arrange
      const rules = [makeRule("r1", 1), makeRule("r2", 2)];

      // Act
      const result = moveRuleBefore(rules, "r2", "missing");

      // Assert
      expect(result).toBeNull();
    });
  });

  describe("applyTagUpdateToTransaction", () => {
    it("appends unique new tag ids in add mode without duplicating existing tags", () => {
      // Arrange
      const tx = makeTx({ tagIds: ["t1", "t2"] });

      // Act
      const updated = applyTagUpdateToTransaction(
        tx,
        ["t2", "t3"],
        new Set(["t2", "t3"]),
        "add",
      );

      // Assert
      expect(updated.tagIds).toEqual(["t1", "t2", "t3"]);
    });

    it("overwrites existing tags and deduplicates input ids in replace mode", () => {
      // Arrange
      const tx = makeTx({ tagIds: ["t1", "t2"] });

      // Act
      const updated = applyTagUpdateToTransaction(
        tx,
        ["t3", "t3"],
        new Set(["t3"]),
        "replace",
      );

      // Assert
      expect(updated.tagIds).toEqual(["t3"]);
    });

    it("removes only the specified tag ids while keeping remaining tags in remove mode", () => {
      // Arrange
      const tx = makeTx({ tagIds: ["t1", "t2", "t3"] });

      // Act
      const updated = applyTagUpdateToTransaction(
        tx,
        ["t2"],
        new Set(["t2"]),
        "remove",
      );

      // Assert
      expect(updated.tagIds).toEqual(["t1", "t3"]);
    });

    it("deletes the tagIds property when remove mode clears the last tag", () => {
      // Arrange
      const tx = makeTx({ tagIds: ["t1", "t2"] });

      // Act
      const updated = applyTagUpdateToTransaction(
        tx,
        ["t1", "t2"],
        new Set(["t1", "t2"]),
        "remove",
      );

      // Assert
      expect("tagIds" in updated).toBe(false);
    });

    it("returns the original transaction reference when replace receives empty tags and transaction has no tags", () => {
      // Arrange
      const tx = makeTx();

      // Act
      const updated = applyTagUpdateToTransaction(tx, [], new Set(), "replace");

      // Assert
      expect(updated).toBe(tx);
    });
  });

  describe("applyMergeTagToLedger", () => {
    it("removes the source tag and replaces it with the deduplicated target tag across transactions and rules", () => {
      // Arrange
      const base = createEmptyLedger("CAD");
      const ledger = {
        ...base,
        tags: [
          { id: "t1", name: "Trip", sortOrder: 1 },
          { id: "t2", name: "Vacation", sortOrder: 2 },
        ],
        transactions: [
          makeTx({ id: "a", tagIds: ["t1", "t2"] }),
          makeTx({ id: "b", tagIds: ["t1"] }),
          makeTx({ id: "c" }),
        ],
        rules: [
          makeRule("r1", 1, "cat_food", ["t1"]),
          makeRule("r2", 2, "cat_food"),
        ],
      };

      // Act
      const merged = applyMergeTagToLedger(ledger, "t1", "t2");

      // Assert
      expect(merged).toEqual({
        ...ledger,
        tags: [{ id: "t2", name: "Vacation", sortOrder: 2 }],
        transactions: [
          makeTx({ id: "a", tagIds: ["t2"] }),
          makeTx({ id: "b", tagIds: ["t2"] }),
          makeTx({ id: "c" }),
        ],
        rules: [
          makeRule("r1", 1, "cat_food", ["t2"]),
          makeRule("r2", 2, "cat_food"),
        ],
      });
    });

    it("returns the ledger unchanged when merging a tag into itself", () => {
      // Arrange
      const base = createEmptyLedger("CAD");
      const ledger = {
        ...base,
        tags: [{ id: "t1", name: "Trip", sortOrder: 1 }],
        transactions: [makeTx({ id: "a", tagIds: ["t1"] })],
      };

      // Act
      const merged = applyMergeTagToLedger(ledger, "t1", "t1");

      // Assert
      expect(merged).toBe(ledger);
    });
  });

  describe("applyDeleteTagFromLedger", () => {
    it("removes the deleted tag and strips it from transactions and rules while deleting empty tagIds arrays", () => {
      // Arrange
      const base = createEmptyLedger("CAD");
      const ledger = {
        ...base,
        tags: [
          { id: "t1", name: "Trip", sortOrder: 1 },
          { id: "t2", name: "Keep", sortOrder: 2 },
        ],
        transactions: [
          makeTx({ id: "a", tagIds: ["t1"] }),
          makeTx({ id: "b", tagIds: ["t1", "t2"] }),
        ],
        rules: [
          makeRule("r1", 1, "cat_food", ["t1"]),
          makeRule("r2", 2, "cat_food", ["t2"]),
        ],
      };

      // Act
      const deleted = applyDeleteTagFromLedger(ledger, "t1");

      // Assert
      expect(deleted.tags?.map((t) => t.id)).toEqual(["t2"]);
      expect(deleted.transactions[0].tagIds).toBeUndefined();
      expect(deleted.transactions[1].tagIds).toEqual(["t2"]);
      expect(deleted.rules[0].tagIds).toBeUndefined();
      expect(deleted.rules[1].tagIds).toEqual(["t2"]);
    });

    it("handles ledgers with undefined tags array without throwing", () => {
      // Arrange
      const ledger = {
        ...createEmptyLedger("CAD"),
        tags: undefined,
        transactions: [makeTx({ id: "a" })],
        rules: [makeRule("r1", 1)],
      };

      // Act
      const deleted = applyDeleteTagFromLedger(ledger, "missing");

      // Assert
      expect(deleted.tags).toEqual([]);
    });
  });

  describe("applyDeleteCategoryFromLedger", () => {
    it("removes a parent category and its children while reassigning matching transactions and dropping matching rules", () => {
      // Arrange
      const base = createEmptyLedger("CAD");
      const ledger = {
        ...base,
        categories: [catFood, catGroceries, catOther],
        transactions: [
          makeTx({ id: "a", categoryId: "cat_food" }),
          makeTx({ id: "b", categoryId: "cat_groc" }),
          makeTx({ id: "c", categoryId: "cat_other" }),
        ],
        rules: [
          makeRule("r1", 1, "cat_food"),
          makeRule("r2", 2, "cat_groc"),
          makeRule("r3", 3, "cat_other"),
        ],
      };

      // Act
      const next = applyDeleteCategoryFromLedger(
        ledger,
        "cat_food",
        "cat_other",
      );

      // Assert
      expect(next).toEqual({
        ...ledger,
        categories: [catOther],
        transactions: [
          makeTx({ id: "a", categoryId: "cat_other" }),
          makeTx({ id: "b", categoryId: "cat_other" }),
          makeTx({ id: "c", categoryId: "cat_other" }),
        ],
        rules: [makeRule("r3", 3, "cat_other")],
      });
    });

    it("reassigns affected transactions to null when no replacement category is specified", () => {
      // Arrange
      const ledger = {
        ...createEmptyLedger("CAD"),
        categories: [catFood, catGroceries],
        transactions: [makeTx({ id: "a", categoryId: "cat_groc" })],
        rules: [],
      };

      // Act
      const next = applyDeleteCategoryFromLedger(ledger, "cat_food", null);

      // Assert
      expect(next.transactions[0].categoryId).toBeNull();
    });

    it("deletes only the leaf category without removing its parent or sibling", () => {
      // Arrange
      const ledger = {
        ...createEmptyLedger("CAD"),
        categories: [catFood, catGroceries, catOther],
        transactions: [makeTx({ id: "a", categoryId: "cat_food" })],
        rules: [makeRule("r1", 1, "cat_food")],
      };

      // Act
      const next = applyDeleteCategoryFromLedger(
        ledger,
        "cat_groc",
        "cat_food",
      );

      // Assert
      expect(next.categories.map((c) => c.id)).toEqual([
        "cat_food",
        "cat_other",
      ]);
      expect(next.rules.map((r) => r.id)).toEqual(["r1"]);
    });
  });

  describe("applyUpdateAccountInLedger", () => {
    it("renames an account and migrates matching transactions and metadata keys", () => {
      // Arrange
      const ledger = {
        ...createEmptyLedger("CAD"),
        transactions: [makeTx({ account: "Old Bank" })],
        customAccounts: ["Old Bank"],
        closedAccounts: ["Old Bank"],
        accountTypes: { "Old Bank": "chequing_savings" as const },
        accountNumbers: { "Old Bank": "1234" },
      };

      // Act
      const result = applyUpdateAccountInLedger(ledger, "Old Bank", {
        name: " New Bank ",
        type: "investment",
        closed: false,
        accountNumber: " 5678 ",
      });

      // Assert
      expect(result).toEqual({
        isRenaming: true,
        affectedCount: 1,
        ledger: {
          ...ledger,
          transactions: [makeTx({ account: "New Bank" })],
          customAccounts: ["New Bank"],
          closedAccounts: [],
          accountTypes: { "New Bank": "investment" },
          accountNumbers: { "New Bank": "5678" },
        },
      });
    });

    it("maps blank transaction account names to Uncategorized Account when renaming it", () => {
      // Arrange
      const ledger = {
        ...createEmptyLedger("CAD"),
        transactions: [makeTx({ account: "   " })],
      };

      // Act
      const result = applyUpdateAccountInLedger(
        ledger,
        "Uncategorized Account",
        {
          name: "Cash Wallet",
          type: null,
          closed: false,
        },
      );

      // Assert
      expect(result.affectedCount).toBe(1);
      expect(result.ledger.transactions[0].account).toBe("Cash Wallet");
    });

    it("preserves existing account number when accountNumber update is undefined", () => {
      // Arrange
      const ledger = {
        ...createEmptyLedger("CAD"),
        transactions: [makeTx({ account: "Checking" })],
        accountNumbers: { Checking: "9999" },
      };

      // Act
      const result = applyUpdateAccountInLedger(ledger, "Checking", {
        name: "Checking",
        type: "chequing_savings",
        closed: true,
      });

      // Assert
      expect(result.isRenaming).toBe(false);
      expect(result.ledger.accountNumbers?.Checking).toBe("9999");
    });

    it("deletes account number metadata when accountNumber is cleared with whitespace", () => {
      // Arrange
      const ledger = {
        ...createEmptyLedger("CAD"),
        accountNumbers: { Checking: "9999" },
      };

      // Act
      const result = applyUpdateAccountInLedger(ledger, "Checking", {
        name: "Checking",
        type: null,
        closed: false,
        accountNumber: "   ",
      });

      // Assert
      expect(result.ledger.accountNumbers?.Checking).toBeUndefined();
    });

    it("deduplicates customAccounts when renaming onto an already existing custom account name", () => {
      // Arrange
      const ledger = {
        ...createEmptyLedger("CAD"),
        customAccounts: ["Old Bank", "Main Bank"],
      };

      // Act
      const result = applyUpdateAccountInLedger(ledger, "Old Bank", {
        name: "Main Bank",
        type: null,
        closed: false,
      });

      // Assert
      expect(result.ledger.customAccounts).toEqual(["Main Bank"]);
    });
  });

  describe("deriveAccountsList", () => {
    it("returns sorted unique trimmed account names excluding blank transaction accounts", () => {
      // Arrange
      const txs = [
        makeTx({ id: "1", account: "Visa" }),
        makeTx({ id: "2", account: "   " }),
        makeTx({ id: "3", account: " Chequing " }),
      ];

      // Act
      const result = deriveAccountsList(txs, ["Savings", "Visa", "  "]);

      // Assert
      expect(result).toEqual(["Chequing", "Savings", "Visa"]);
    });

    it("returns an empty array when there are no transactions or custom accounts", () => {
      // Arrange
      const txs: Transaction[] = [];

      // Act
      const result = deriveAccountsList(txs);

      // Assert
      expect(result).toEqual([]);
    });
  });

  describe("deriveLedgerAccounts", () => {
    it("maps blank transaction account names to Uncategorized Account in sorted order", () => {
      // Arrange
      const txs = [
        makeTx({ id: "1", account: "Visa" }),
        makeTx({ id: "2", account: " " }),
      ];

      // Act
      const result = deriveLedgerAccounts(txs, ["Savings"]);

      // Assert
      expect(result).toEqual(["Savings", "Uncategorized Account", "Visa"]);
    });
  });

  describe("groupTransactionsByYear", () => {
    it("groups transactions by year and returns availableYears in descending order", () => {
      // Arrange
      const txs = [
        makeTx({ id: "1", date: "2024-12-31" }),
        makeTx({ id: "2", date: "2026-01-15" }),
        makeTx({ id: "3", date: "2026-02-01" }),
      ];

      // Act
      const grouped = groupTransactionsByYear(txs);

      // Assert
      expect(grouped.availableYears).toEqual([2026, 2024]);
      expect(grouped.transactionsByYear.get(2026)?.map((t) => t.id)).toEqual([
        "2",
        "3",
      ]);
      expect(grouped.transactionsByYear.get(2024)?.map((t) => t.id)).toEqual([
        "1",
      ]);
    });

    it("skips transactions with invalid or non-positive year prefixes", () => {
      // Arrange
      const txs = [
        makeTx({ id: "bad", date: "invalid-date" }),
        makeTx({ id: "zero", date: "0000-01-01" }),
        makeTx({ id: "good", date: "2025-05-01" }),
      ];

      // Act
      const grouped = groupTransactionsByYear(txs);

      // Assert
      expect(grouped.availableYears).toEqual([2025]);
      expect(grouped.transactionsByYear.size).toBe(1);
    });

    it("falls back to the current calendar year when no valid transactions exist", () => {
      // Arrange
      const txs: Transaction[] = [];
      const currentYear = new Date().getFullYear();

      // Act
      const grouped = groupTransactionsByYear(txs);

      // Assert
      expect(grouped.availableYears).toEqual([currentYear]);
      expect(grouped.transactionsByYear.size).toBe(0);
    });
  });

  describe("computeCashflowAnnualSummary", () => {
    it("sums income and absolute expenses for the latest year while excluding excluded-category amounts", () => {
      // Arrange
      const txs = [
        makeTx({ id: "1", date: "2026-01-15", amount: 2500, categoryId: null }),
        makeTx({
          id: "2",
          date: "2026-02-01",
          amount: -200,
          categoryId: "cat_food",
        }),
        makeTx({
          id: "3",
          date: "2026-02-02",
          amount: -500,
          categoryId: "cat_xfer",
        }),
      ];
      const byYear = new Map([[2026, txs]]);

      // Act
      const summary = computeCashflowAnnualSummary(
        txs,
        [catFood, catTransfer],
        [2026],
        byYear,
      );

      // Assert
      expect(summary).toEqual({
        year: 2026,
        income: 2500,
        expenses: 200,
        txCount: 3,
      });
    });

    it("returns null when the transactions array is empty", () => {
      // Arrange
      const byYear = new Map<number, Transaction[]>();

      // Act
      const summary = computeCashflowAnnualSummary(
        [],
        [catFood],
        [2026],
        byYear,
      );

      // Assert
      expect(summary).toBeNull();
    });

    it("returns null when the target year bucket contains no transactions", () => {
      // Arrange
      const txs = [makeTx({ id: "1", date: "2025-06-01" })];
      const byYear = new Map([[2025, txs]]);

      // Act
      const summary = computeCashflowAnnualSummary(
        txs,
        [catFood],
        [2026, 2025],
        byYear,
      );

      // Assert
      expect(summary).toBeNull();
    });
  });
});
