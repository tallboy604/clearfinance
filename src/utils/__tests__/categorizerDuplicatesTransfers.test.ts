import { describe, expect, it } from "vitest";
import type {
  CategorizationRule,
  Category,
  Transaction,
} from "../../types/finance";
import {
  identifyConsolidatableRules,
  matchTransactionAgainstRules,
  previewRulesOnTransactions,
} from "../categorizer";
import { findDuplicateGroups, makeDuplicatePairKey } from "../duplicates";
import { evaluateBasicArithmetic } from "../mathEval";
import { findTransferPairs } from "../transfers";

const categories: Category[] = [
  {
    id: "c_groc",
    name: "Groceries",
    type: "expense",
    parentId: null,
    sortOrder: 1,
  },
  { id: "c_inc", name: "Salary", type: "income", parentId: null, sortOrder: 2 },
  {
    id: "c_xfer",
    name: "Transfer",
    type: "excluded",
    parentId: null,
    sortOrder: 3,
  },
];

function makeRule(
  overrides: Partial<CategorizationRule> = {},
): CategorizationRule {
  return {
    id: "r1",
    keyword: "loblaws",
    matchType: "contains",
    appliesTo: "all",
    categoryId: "c_groc",
    priority: 1,
    enabled: true,
    ...overrides,
  };
}

function makeTx(overrides: Partial<Transaction> = {}): Transaction {
  return {
    id: "tx_1",
    date: "2026-04-01",
    description: "LOBLAWS #1042",
    originalDescription: "LOBLAWS #1042",
    amount: -80,
    account: "Chequing",
    categoryId: null,
    notes: "",
    source: "manual",
    importHash: "hash_1",
    ...overrides,
  };
}

describe("categorizer", () => {
  describe("matchTransactionAgainstRules", () => {
    it("matches an income-scoped rule for a non-negative amount", () => {
      // Arrange
      const rules = [
        makeRule({
          id: "r_inc",
          keyword: "acme",
          appliesTo: "income",
          categoryId: "c_inc",
          priority: 1,
        }),
        makeRule({
          id: "r_exp",
          keyword: "acme",
          appliesTo: "expense",
          categoryId: "c_groc",
          priority: 2,
        }),
      ];

      // Act
      const matched = matchTransactionAgainstRules(
        "ACME CORP",
        3000,
        rules,
        categories,
      );

      // Assert
      expect(matched?.id).toBe("r_inc");
    });

    it("skips income-scoped rules and matches an expense-scoped rule for negative amounts", () => {
      // Arrange
      const rules = [
        makeRule({
          id: "r_inc",
          keyword: "acme",
          appliesTo: "income",
          categoryId: "c_inc",
          priority: 1,
        }),
        makeRule({
          id: "r_exp",
          keyword: "acme",
          appliesTo: "expense",
          categoryId: "c_groc",
          priority: 2,
        }),
      ];

      // Act
      const matched = matchTransactionAgainstRules(
        "ACME MARKET",
        -45,
        rules,
        categories,
      );

      // Assert
      expect(matched?.id).toBe("r_exp");
    });

    it("selects the lowest numeric priority rule when multiple rules match", () => {
      // Arrange
      const rules = [
        makeRule({ id: "r_low", keyword: "loblaws", priority: 20 }),
        makeRule({ id: "r_high", keyword: "loblaws", priority: 5 }),
      ];

      // Act
      const matched = matchTransactionAgainstRules(
        "LOBLAWS #12",
        -50,
        rules,
        categories,
      );

      // Assert
      expect(matched?.id).toBe("r_high");
    });

    it("matches case-insensitively with startsWith only at the start of the description", () => {
      // Arrange
      const rules = [
        makeRule({ id: "r_start", keyword: "uber", matchType: "startsWith" }),
      ];

      // Act
      const matched = matchTransactionAgainstRules(
        "PayPal UBER",
        -22,
        rules,
        categories,
      );

      // Assert
      expect(matched).toBeNull();
    });

    it("matches regex rules case-insensitively", () => {
      // Arrange
      const rules = [
        makeRule({
          id: "r_rx",
          keyword: "^loblaws\\s+#\\d+$",
          matchType: "regex",
        }),
      ];

      // Act
      const matched = matchTransactionAgainstRules(
        "LOBLAWS #1042",
        -75,
        rules,
        categories,
      );

      // Assert
      expect(matched?.id).toBe("r_rx");
    });

    it("ignores rules with invalid regex syntax without throwing", () => {
      // Arrange
      const rules = [
        makeRule({ id: "r_bad", keyword: "[unclosed", matchType: "regex" }),
      ];

      // Act
      const matched = matchTransactionAgainstRules(
        "LOBLAWS",
        -40,
        rules,
        categories,
      );

      // Assert
      expect(matched).toBeNull();
    });

    it("ignores disabled rules", () => {
      // Arrange
      const rules = [makeRule({ id: "r_off", enabled: false })];

      // Act
      const matched = matchTransactionAgainstRules(
        "LOBLAWS",
        -40,
        rules,
        categories,
      );

      // Assert
      expect(matched).toBeNull();
    });

    it("ignores rules referencing a category id that does not exist", () => {
      // Arrange
      const rules = [makeRule({ id: "r_orphan", categoryId: "c_missing" })];

      // Act
      const matched = matchTransactionAgainstRules(
        "LOBLAWS",
        -40,
        rules,
        categories,
      );

      // Assert
      expect(matched).toBeNull();
    });

    it("ignores rules whose keyword contains only whitespace or commas", () => {
      // Arrange
      const rules = [makeRule({ id: "r_blank", keyword: " ,  , " })];

      // Act
      const matched = matchTransactionAgainstRules(
        "LOBLAWS",
        -40,
        rules,
        categories,
      );

      // Assert
      expect(matched).toBeNull();
    });
  });

  describe("previewRulesOnTransactions", () => {
    it("categorizes only uncategorized rows when overwriteExisting is false", () => {
      // Arrange
      const rules = [makeRule({ tagIds: ["tag_food"] })];
      const txs = [
        makeTx({ id: "t1", categoryId: null }),
        makeTx({ id: "t2", categoryId: "c_inc" }),
      ];

      // Act
      const preview = previewRulesOnTransactions(txs, rules, categories, false);

      // Assert
      expect(preview.matchedCount).toBe(1);
      expect(preview.updated[0].categoryId).toBe("c_groc");
      expect(preview.updated[0].tagIds).toEqual(["tag_food"]);
      expect(preview.updated[1].categoryId).toBe("c_inc");
    });

    it("recategorizes already-categorized rows when overwriteExisting is true", () => {
      // Arrange
      const rules = [makeRule()];
      const txs = [
        makeTx({ id: "t1", categoryId: null }),
        makeTx({ id: "t2", categoryId: "c_inc" }),
      ];

      // Act
      const preview = previewRulesOnTransactions(txs, rules, categories, true);

      // Assert
      expect(preview.matchedCount).toBe(2);
      expect(preview.updated[1].categoryId).toBe("c_groc");
    });

    it("merges rule tag ids with existing transaction tags without duplicating", () => {
      // Arrange
      const rules = [makeRule({ tagIds: ["tag_food", "tag_weekly", " "] })];
      const txs = [
        makeTx({ id: "t1", categoryId: null, tagIds: ["tag_food"] }),
      ];

      // Act
      const preview = previewRulesOnTransactions(txs, rules, categories, false);

      // Assert
      expect(preview.updated[0].tagIds).toEqual(["tag_food", "tag_weekly"]);
    });

    it("returns unmodified transactions when rules list is empty", () => {
      // Arrange
      const txs = [makeTx({ id: "t1", categoryId: null })];

      // Act
      const preview = previewRulesOnTransactions(txs, [], categories, true);

      // Assert
      expect(preview.matchedCount).toBe(0);
      expect(preview.updated[0].categoryId).toBeNull();
    });
  });

  describe("identifyConsolidatableRules", () => {
    it("groups rules with identical metadata and deduplicates case-insensitive keywords", () => {
      // Arrange
      const rules = [
        makeRule({ id: "r1", keyword: "loblaws", priority: 1 }),
        makeRule({ id: "r2", keyword: "LOBLAWS, no frills", priority: 2 }),
        makeRule({
          id: "r3",
          keyword: "metro",
          matchType: "startsWith",
          priority: 3,
        }),
      ];

      // Act
      const candidates = identifyConsolidatableRules(rules);

      // Assert
      expect(candidates).toHaveLength(1);
      expect(candidates[0].mergedKeywords).toEqual(["loblaws", "no frills"]);
    });

    it("does not consolidate rules that differ by tagIds", () => {
      // Arrange
      const rules = [
        makeRule({ id: "r1", keyword: "loblaws", tagIds: ["t1"] }),
        makeRule({ id: "r2", keyword: "no frills", tagIds: ["t2"] }),
      ];

      // Act
      const candidates = identifyConsolidatableRules(rules);

      // Assert
      expect(candidates).toHaveLength(0);
    });

    it("does not consolidate an enabled rule with a disabled rule", () => {
      // Arrange
      const rules = [
        makeRule({ id: "r1", keyword: "loblaws", enabled: true }),
        makeRule({ id: "r2", keyword: "no frills", enabled: false }),
      ];

      // Act
      const candidates = identifyConsolidatableRules(rules);

      // Assert
      expect(candidates).toHaveLength(0);
    });

    it("skips rules with empty keywords when identifying consolidation groups", () => {
      // Arrange
      const rules = [
        makeRule({ id: "r1", keyword: "   " }),
        makeRule({ id: "r2", keyword: "no frills" }),
      ];

      // Act
      const candidates = identifyConsolidatableRules(rules);

      // Assert
      expect(candidates).toHaveLength(0);
    });
  });
});

describe("duplicates", () => {
  describe("makeDuplicatePairKey", () => {
    it("produces the same canonical key regardless of argument order", () => {
      // Arrange
      const firstId = "tx_alpha";
      const secondId = "tx_zeta";

      // Act
      const keyAB = makeDuplicatePairKey(firstId, secondId);
      const keyBA = makeDuplicatePairKey(secondId, firstId);

      // Assert
      expect(keyAB).toBe(keyBA);
    });
  });

  describe("findDuplicateGroups", () => {
    it("groups transactions sharing date, amount, flow type, and case-insensitive trimmed account", () => {
      // Arrange
      const a = makeTx({
        id: "a",
        description: "Coffee",
        account: " Chequing ",
      });
      const b = makeTx({
        id: "b",
        description: "Coffee Shop",
        account: "chequing",
      });

      // Act
      const groups = findDuplicateGroups([a, b], new Set(), categories);

      // Assert
      expect(groups).toHaveLength(1);
      expect(groups[0].transactions.map((t) => t.id)).toEqual(["a", "b"]);
    });

    it("excludes pairs that are explicitly listed in ignoredPairs", () => {
      // Arrange
      const a = makeTx({ id: "a", description: "Coffee" });
      const b = makeTx({ id: "b", description: "Coffee Shop" });
      const ignored = new Set([makeDuplicatePairKey("a", "b")]);

      // Act
      const groups = findDuplicateGroups([a, b], ignored, categories);

      // Assert
      expect(groups).toHaveLength(0);
    });

    it("reconnects two previously ignored transactions into one group when a third matching transaction arrives", () => {
      // Arrange
      const a = makeTx({ id: "a", description: "Coffee" });
      const b = makeTx({ id: "b", description: "Coffee Shop" });
      const c = makeTx({ id: "c", description: "Coffee Copy" });
      const ignored = new Set([makeDuplicatePairKey("a", "b")]);

      // Act
      const groups = findDuplicateGroups([a, b, c], ignored, categories);

      // Assert
      expect(groups).toHaveLength(1);
      expect(groups[0].transactions).toHaveLength(3);
    });

    it("does not group transactions with different flow types even when date, amount, and account match", () => {
      // Arrange
      const expenseTx = makeTx({ id: "a", amount: -80, categoryId: "c_groc" });
      const excludedTx = makeTx({ id: "b", amount: -80, categoryId: "c_xfer" });

      // Act
      const groups = findDuplicateGroups(
        [expenseTx, excludedTx],
        new Set(),
        categories,
      );

      // Assert
      expect(groups).toHaveLength(0);
    });

    it("does not group transactions with different dates", () => {
      // Arrange
      const a = makeTx({ id: "a", date: "2026-04-01" });
      const b = makeTx({ id: "b", date: "2026-04-02" });

      // Act
      const groups = findDuplicateGroups([a, b], new Set(), categories);

      // Assert
      expect(groups).toHaveLength(0);
    });
  });
});

describe("transfers", () => {
  describe("findTransferPairs", () => {
    it("pairs opposite-sign same-day same-amount transactions from different accounts while ignoring excluded categories", () => {
      // Arrange
      const debit = makeTx({
        id: "d1",
        date: "2026-04-05",
        account: "Chequing",
        amount: -500,
      });
      const credit = makeTx({
        id: "c1",
        date: "2026-04-05",
        account: "Savings",
        amount: 500,
      });
      const excluded = makeTx({
        id: "x1",
        date: "2026-04-05",
        account: "Brokerage",
        amount: 500,
        categoryId: "c_xfer",
      });

      // Act
      const pairs = findTransferPairs([debit, credit, excluded], categories);

      // Assert
      expect(pairs).toHaveLength(1);
      expect(pairs[0].debit.id).toBe("d1");
      expect(pairs[0].credit.id).toBe("c1");
      expect(pairs[0].amount).toBe(500);
    });

    it("does not pair opposite-sign transactions occurring within the same account ignoring case and whitespace", () => {
      // Arrange
      const debit = makeTx({
        id: "d1",
        date: "2026-04-05",
        account: " Chequing ",
        amount: -250,
      });
      const credit = makeTx({
        id: "c1",
        date: "2026-04-05",
        account: "chequing",
        amount: 250,
      });

      // Act
      const pairs = findTransferPairs([debit, credit], categories);

      // Assert
      expect(pairs).toHaveLength(0);
    });

    it("ignores zero-amount transactions", () => {
      // Arrange
      const a = makeTx({ id: "z1", account: "Chequing", amount: 0 });
      const b = makeTx({ id: "z2", account: "Savings", amount: 0 });

      // Act
      const pairs = findTransferPairs([a, b], categories);

      // Assert
      expect(pairs).toHaveLength(0);
    });

    it("pairs each credit with at most one debit when multiple matching transfers occur on the same day", () => {
      // Arrange
      const d1 = makeTx({
        id: "d1",
        date: "2026-04-05",
        account: "Chequing",
        amount: -100,
      });
      const d2 = makeTx({
        id: "d2",
        date: "2026-04-05",
        account: "Chequing",
        amount: -100,
      });
      const c1 = makeTx({
        id: "c1",
        date: "2026-04-05",
        account: "Savings",
        amount: 100,
      });

      // Act
      const pairs = findTransferPairs([d1, d2, c1], categories);

      // Assert
      expect(pairs).toHaveLength(1);
    });

    it("matches amounts rounded to the nearest cent", () => {
      // Arrange
      const debit = makeTx({
        id: "d1",
        date: "2026-04-05",
        account: "Chequing",
        amount: -99.994,
      });
      const credit = makeTx({
        id: "c1",
        date: "2026-04-05",
        account: "Savings",
        amount: 99.99,
      });

      // Act
      const pairs = findTransferPairs([debit, credit], categories);

      // Assert
      expect(pairs).toHaveLength(1);
    });
  });
});

describe("mathEval", () => {
  describe("evaluateBasicArithmetic", () => {
    it("parses comma-formatted plain numbers without flagging them as expressions", () => {
      // Arrange
      const input = "1,250.50";

      // Act
      const result = evaluateBasicArithmetic(input);

      // Assert
      expect(result).toEqual({
        value: 1250.5,
        isExpression: false,
        hasUnsupportedSyntax: false,
      });
    });

    it("parses negative plain numbers without flagging them as expressions", () => {
      // Arrange
      const input = "-42.75";

      // Act
      const result = evaluateBasicArithmetic(input);

      // Assert
      expect(result).toEqual({
        value: -42.75,
        isExpression: false,
        hasUnsupportedSyntax: false,
      });
    });

    it("evaluates mixed operators respecting multiplication and division precedence", () => {
      // Arrange
      const input = "100 + 25 * 4 - 50 / 2";

      // Act
      const result = evaluateBasicArithmetic(input);

      // Assert
      expect(result).toEqual({
        value: 175,
        isExpression: true,
        hasUnsupportedSyntax: false,
      });
    });

    it("normalizes negative zero expression results to positive zero", () => {
      // Arrange
      const input = "0 * -5";

      // Act
      const result = evaluateBasicArithmetic(input);

      // Assert
      expect(Object.is(result.value, 0)).toBe(true);
    });

    it("returns null value with no unsupported syntax flag for blank input", () => {
      // Arrange
      const input = "   ";

      // Act
      const result = evaluateBasicArithmetic(input);

      // Assert
      expect(result).toEqual({
        value: null,
        isExpression: false,
        hasUnsupportedSyntax: false,
      });
    });

    it("returns incomplete null result when an expression ends with a trailing operator", () => {
      // Arrange
      const input = "50 + ";

      // Act
      const result = evaluateBasicArithmetic(input);

      // Assert
      expect(result).toEqual({
        value: null,
        isExpression: true,
        hasUnsupportedSyntax: false,
      });
    });

    it("returns incomplete null result when dividing by zero", () => {
      // Arrange
      const input = "10 / 0";

      // Act
      const result = evaluateBasicArithmetic(input);

      // Assert
      expect(result).toEqual({
        value: null,
        isExpression: true,
        hasUnsupportedSyntax: false,
      });
    });

    it("flags parentheses as unsupported syntax", () => {
      // Arrange
      const input = "(10 + 5)";

      // Act
      const result = evaluateBasicArithmetic(input);

      // Assert
      expect(result).toEqual({
        value: null,
        isExpression: true,
        hasUnsupportedSyntax: true,
      });
    });

    it("flags non-numeric characters as unsupported syntax", () => {
      // Arrange
      const input = "10 + abc";

      // Act
      const result = evaluateBasicArithmetic(input);

      // Assert
      expect(result).toEqual({
        value: null,
        isExpression: true,
        hasUnsupportedSyntax: true,
      });
    });

    it("supports double unary signs in arithmetic expressions", () => {
      // Arrange
      const input = "10 -- 5";

      // Act
      const result = evaluateBasicArithmetic(input);

      // Assert
      expect(result).toEqual({
        value: 15,
        isExpression: true,
        hasUnsupportedSyntax: false,
      });
    });

    it("rejects more than two consecutive unary signs as unsupported syntax", () => {
      // Arrange
      const input = "10 ---- 5";

      // Act
      const result = evaluateBasicArithmetic(input);

      // Assert
      expect(result.hasUnsupportedSyntax).toBe(true);
    });

    it("treats multiple decimal points inside an expression token as incomplete", () => {
      // Arrange
      const input = "1.2.3 + 4";

      // Act
      const result = evaluateBasicArithmetic(input);

      // Assert
      expect(result).toEqual({
        value: null,
        isExpression: true,
        hasUnsupportedSyntax: false,
      });
    });
  });
});
