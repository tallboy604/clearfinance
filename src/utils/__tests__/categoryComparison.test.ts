import { describe, expect, it } from "vitest";
import {
  type CategoryComparisonRow,
  computeMaxComparisonChartBar,
  filterAndSortComparisonRows,
  parsePositiveThreshold,
  rowPassesChartThresholds,
} from "../categoryComparison";

function makeRow(
  overrides: Partial<CategoryComparisonRow> & { id: string; name: string },
): CategoryComparisonRow {
  return {
    isParent: false,
    isChild: false,
    parentId: null,
    flow: "expense",
    sortOrder: 0,
    byYear: new Map(),
    focusYearAvg: 0,
    prevYearAvg: null,
    priorYearsAvg: null,
    diffVsPrevYear: null,
    percentChangeVsPrevYear: null,
    diffVsPriorYearsAvg: null,
    percentChangeVsPriorYearsAvg: null,
    hasActivityAnyYear: true,
    hasActivityFocusYear: true,
    maxMonthlyAvg: 0,
    ...overrides,
  };
}

function buildSampleHierarchyRows(): CategoryComparisonRow[] {
  return [
    makeRow({
      id: "food",
      name: "Food",
      isParent: true,
      focusYearAvg: 600,
      diffVsPrevYear: 100,
      percentChangeVsPrevYear: 20,
    }),
    makeRow({
      id: "coffee",
      name: "Coffee",
      isChild: true,
      parentId: "food",
      focusYearAvg: 120,
      diffVsPrevYear: 40,
      percentChangeVsPrevYear: 50,
    }),
    makeRow({
      id: "groceries",
      name: "Groceries",
      isChild: true,
      parentId: "food",
      focusYearAvg: 480,
      diffVsPrevYear: 60,
      percentChangeVsPrevYear: 15,
    }),
    makeRow({
      id: "housing",
      name: "Housing",
      focusYearAvg: 2000,
      diffVsPrevYear: -50,
      percentChangeVsPrevYear: -2.5,
    }),
    makeRow({
      id: "unused",
      name: "Unused",
      hasActivityAnyYear: false,
      focusYearAvg: 0,
    }),
  ];
}

describe("categoryComparison extracted helpers", () => {
  describe("parsePositiveThreshold", () => {
    it("returns a parsed positive decimal number when input has surrounding whitespace", () => {
      // Arrange
      const raw = " 125.5 ";

      // Act
      const parsed = parsePositiveThreshold(raw);

      // Assert
      expect(parsed).toBe(125.5);
    });

    it("returns zero for an empty string", () => {
      // Arrange
      const raw = "";

      // Act
      const parsed = parsePositiveThreshold(raw);

      // Assert
      expect(parsed).toBe(0);
    });

    it("returns zero for negative numbers", () => {
      // Arrange
      const raw = " -50 ";

      // Act
      const parsed = parsePositiveThreshold(raw);

      // Assert
      expect(parsed).toBe(0);
    });

    it("returns zero for zero text input", () => {
      // Arrange
      const raw = "0";

      // Act
      const parsed = parsePositiveThreshold(raw);

      // Assert
      expect(parsed).toBe(0);
    });

    it("returns zero for non-numeric text", () => {
      // Arrange
      const raw = "abc";

      // Act
      const parsed = parsePositiveThreshold(raw);

      // Assert
      expect(parsed).toBe(0);
    });

    it("returns zero for Infinity", () => {
      // Arrange
      const raw = "Infinity";

      // Act
      const parsed = parsePositiveThreshold(raw);

      // Assert
      expect(parsed).toBe(0);
    });
  });

  describe("filterAndSortComparisonRows", () => {
    it("keeps a parent row visible when a child category matches the search query case-insensitively", () => {
      // Arrange
      const rows = buildSampleHierarchyRows();

      // Act
      const result = filterAndSortComparisonRows(rows, {
        showInactive: false,
        searchQuery: "COFF",
        collapsedParents: new Set(),
        sortBy: "spend",
        immediatePrior: 2025,
        tableMinDiff: 0,
        tableMinPct: 0,
      });

      // Assert
      expect(result.map((r) => r.id)).toEqual(["food", "coffee"]);
    });

    it("hides child rows when their parent id is in collapsedParents", () => {
      // Arrange
      const rows = buildSampleHierarchyRows();

      // Act
      const result = filterAndSortComparisonRows(rows, {
        showInactive: false,
        searchQuery: "",
        collapsedParents: new Set(["food"]),
        sortBy: "diff_desc",
        immediatePrior: 2025,
        tableMinDiff: 0,
        tableMinPct: 0,
      });

      // Assert
      expect(result.map((r) => r.id)).toEqual(["food", "housing"]);
    });

    it("includes inactive rows only when showInactive is true", () => {
      // Arrange
      const rows = buildSampleHierarchyRows();

      // Act
      const result = filterAndSortComparisonRows(rows, {
        showInactive: true,
        searchQuery: "",
        collapsedParents: new Set(["food"]),
        sortBy: "name",
        immediatePrior: 2025,
        tableMinDiff: 0,
        tableMinPct: 0,
      });

      // Assert
      expect(result.map((r) => r.id)).toContain("unused");
    });

    it("sorts top-level rows by ascending diffVsPrevYear when sortBy is diff_asc", () => {
      // Arrange
      const rows = buildSampleHierarchyRows();

      // Act
      const result = filterAndSortComparisonRows(rows, {
        showInactive: false,
        searchQuery: "",
        collapsedParents: new Set(["food"]),
        sortBy: "diff_asc",
        immediatePrior: 2025,
        tableMinDiff: 0,
        tableMinPct: 0,
      });

      // Assert
      expect(result.map((r) => r.id)).toEqual(["housing", "food"]);
    });

    it("preserves a parent row when a child meets tableMinPct threshold even if the parent does not", () => {
      // Arrange
      const rows = buildSampleHierarchyRows();

      // Act
      const result = filterAndSortComparisonRows(rows, {
        showInactive: false,
        searchQuery: "",
        collapsedParents: new Set(),
        sortBy: "spend",
        immediatePrior: 2025,
        tableMinDiff: 0,
        tableMinPct: 40,
      });

      // Assert
      expect(result.map((r) => r.id)).toEqual(["food", "coffee"]);
    });

    it("skips table dollar and percentage thresholds when immediatePrior is null", () => {
      // Arrange
      const rows = buildSampleHierarchyRows();

      // Act
      const result = filterAndSortComparisonRows(rows, {
        showInactive: false,
        searchQuery: "",
        collapsedParents: new Set(["food"]),
        sortBy: "spend",
        immediatePrior: null,
        tableMinDiff: 9999,
        tableMinPct: 999,
      });

      // Assert
      expect(result.map((r) => r.id)).toEqual(["housing", "food"]);
    });

    it("returns an empty array when the search query matches no rows", () => {
      // Arrange
      const rows = buildSampleHierarchyRows();

      // Act
      const result = filterAndSortComparisonRows(rows, {
        showInactive: false,
        searchQuery: "nonexistent",
        collapsedParents: new Set(),
        sortBy: "spend",
        immediatePrior: 2025,
        tableMinDiff: 0,
        tableMinPct: 0,
      });

      // Assert
      expect(result).toEqual([]);
    });
  });

  describe("rowPassesChartThresholds", () => {
    it("returns true regardless of threshold values when immediatePrior is null", () => {
      // Arrange
      const row = makeRow({
        id: "travel",
        name: "Travel",
        diffVsPrevYear: 10,
        percentChangeVsPrevYear: 1,
      });

      // Act
      const passes = rowPassesChartThresholds(row, null, 500, 50);

      // Assert
      expect(passes).toBe(true);
    });

    it("returns true when absolute diff and percentage change strictly exceed both thresholds", () => {
      // Arrange
      const row = makeRow({
        id: "travel",
        name: "Travel",
        diffVsPrevYear: 250,
        percentChangeVsPrevYear: 25,
      });

      // Act
      const passes = rowPassesChartThresholds(row, 2025, 200, 20);

      // Assert
      expect(passes).toBe(true);
    });

    it("returns false when absolute diff exactly equals the dollar threshold", () => {
      // Arrange
      const row = makeRow({
        id: "travel",
        name: "Travel",
        diffVsPrevYear: 200,
        percentChangeVsPrevYear: 25,
      });

      // Act
      const passes = rowPassesChartThresholds(row, 2025, 200, 20);

      // Assert
      expect(passes).toBe(false);
    });

    it("returns false when absolute percentage change fails to exceed the percentage threshold", () => {
      // Arrange
      const row = makeRow({
        id: "travel",
        name: "Travel",
        diffVsPrevYear: 250,
        percentChangeVsPrevYear: 20,
      });

      // Act
      const passes = rowPassesChartThresholds(row, 2025, 200, 20);

      // Assert
      expect(passes).toBe(false);
    });

    it("passes the percentage threshold for new categories with null percentChangeVsPrevYear and positive diff", () => {
      // Arrange
      const row = makeRow({
        id: "new_cat",
        name: "New Category",
        diffVsPrevYear: 150,
        percentChangeVsPrevYear: null,
      });

      // Act
      const passes = rowPassesChartThresholds(row, 2025, 100, 50);

      // Assert
      expect(passes).toBe(true);
    });
  });

  describe("computeMaxComparisonChartBar", () => {
    it("returns the largest monthly average when isAnnual is false", () => {
      // Arrange
      const row = makeRow({
        id: "travel",
        name: "Travel",
        byYear: new Map([
          [
            2025,
            {
              year: 2025,
              total: 12000,
              monthlyAvg: 1000,
              activeMonths: 12,
              txCount: 5,
            },
          ],
          [
            2026,
            {
              year: 2026,
              total: 15000,
              monthlyAvg: 1250,
              activeMonths: 12,
              txCount: 6,
            },
          ],
        ]),
      });

      // Act
      const maxBar = computeMaxComparisonChartBar([row], [2025, 2026], false);

      // Assert
      expect(maxBar).toBe(1250);
    });

    it("returns the largest annual total when isAnnual is true", () => {
      // Arrange
      const row = makeRow({
        id: "travel",
        name: "Travel",
        byYear: new Map([
          [
            2025,
            {
              year: 2025,
              total: 12000,
              monthlyAvg: 1000,
              activeMonths: 12,
              txCount: 5,
            },
          ],
          [
            2026,
            {
              year: 2026,
              total: 15000,
              monthlyAvg: 1250,
              activeMonths: 12,
              txCount: 6,
            },
          ],
        ]),
      });

      // Act
      const maxBar = computeMaxComparisonChartBar([row], [2025, 2026], true);

      // Assert
      expect(maxBar).toBe(15000);
    });

    it("returns the minimum floor of 100 when rows are empty", () => {
      // Arrange
      const rows: CategoryComparisonRow[] = [];

      // Act
      const maxBar = computeMaxComparisonChartBar(rows, [2026], false);

      // Assert
      expect(maxBar).toBe(100);
    });

    it("returns the minimum floor of 100 when all category values are below 100", () => {
      // Arrange
      const row = makeRow({
        id: "tiny",
        name: "Tiny",
        byYear: new Map([
          [
            2026,
            {
              year: 2026,
              total: 40,
              monthlyAvg: 10,
              activeMonths: 4,
              txCount: 2,
            },
          ],
        ]),
      });

      // Act
      const maxBar = computeMaxComparisonChartBar([row], [2026], true);

      // Assert
      expect(maxBar).toBe(100);
    });
  });
});
