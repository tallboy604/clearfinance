import { describe, expect, it } from "vitest";
import { normalizeFireDocument } from "../../services/fireStorage";
import type {
  FireAccount,
  FirePortfolio,
  FirePortfolioAsset,
  FireSecurity,
} from "../../types/fire";
import {
  buildSecurityByIdMap,
  computeSecurityHoldingValue,
  resolveEffectiveAssetAllocations,
  syncPortfolioWithValuations,
} from "../firePortfolio";
import {
  computePortfolioCompareDelta,
  computePortfolioGrowthStats,
  removeAssetFromValuation,
  resolveInlineBalanceEdit,
  summarizePortfolioValuationIssues,
} from "../firePortfolioViewHelpers";
import { applyAssetEditToPortfolio } from "../portfolioAssetModalHelpers";

const xeqt: FireSecurity = {
  id: "sec_xeqt",
  symbol: "XEQT.TO",
  name: "iShares Core Equity ETF Portfolio",
  unitPrice: 32.5,
  priceAsOfDate: "2026-01-15",
  allocations: [{ assetClassId: "equities", percentage: 100 }],
  geographyAllocations: [
    { geographyId: "canada", percentage: 25 },
    { geographyId: "us", percentage: 45 },
    { geographyId: "intl_developed", percentage: 25 },
    { geographyId: "emerging", percentage: 5 },
  ],
};

function makeAsset(
  overrides: Partial<FirePortfolioAsset> = {},
): FirePortfolioAsset {
  return {
    id: "a1",
    name: "XEQT RRSP",
    institution: "Wealthsimple",
    type: "rrsp",
    ownerId: null,
    value: 3250,
    ...overrides,
  };
}

describe("firePortfolio", () => {
  describe("computeSecurityHoldingValue", () => {
    it("multiplies units by unit price for exact whole amounts", () => {
      // Arrange
      const units = 100;
      const unitPrice = 32.5;

      // Act
      const value = computeSecurityHoldingValue(units, unitPrice);

      // Assert
      expect(value).toBe(3250);
    });

    it("rounds fractional holding values to two decimal places", () => {
      // Arrange
      const units = 12.3456;
      const unitPrice = 33.33;

      // Act
      const value = computeSecurityHoldingValue(units, unitPrice);

      // Assert
      expect(value).toBe(411.48);
    });

    it("clamps negative units to zero", () => {
      // Arrange
      const units = -5;
      const unitPrice = 30;

      // Act
      const value = computeSecurityHoldingValue(units, unitPrice);

      // Assert
      expect(value).toBe(0);
    });

    it("clamps negative unit price to zero", () => {
      // Arrange
      const units = 10;
      const unitPrice = -25;

      // Act
      const value = computeSecurityHoldingValue(units, unitPrice);

      // Assert
      expect(value).toBe(0);
    });

    it("returns zero when unit price is NaN", () => {
      // Arrange
      const units = 10;
      const unitPrice = Number.NaN;

      // Act
      const value = computeSecurityHoldingValue(units, unitPrice);

      // Assert
      expect(value).toBe(0);
    });

    it("returns zero when units are infinite", () => {
      // Arrange
      const units = Number.POSITIVE_INFINITY;
      const unitPrice = 30;

      // Act
      const value = computeSecurityHoldingValue(units, unitPrice);

      // Assert
      expect(value).toBe(0);
    });
  });

  describe("resolveEffectiveAssetAllocations", () => {
    it("inherits allocations from the linked security when overrideSecurityAllocations is not enabled", () => {
      // Arrange
      const securityMap = buildSecurityByIdMap([xeqt]);
      const asset = makeAsset({
        securityId: "sec_xeqt",
        allocations: [{ assetClassId: "cash", percentage: 100 }],
      });

      // Act
      const resolved = resolveEffectiveAssetAllocations(asset, securityMap);

      // Assert
      expect(resolved.isInheritedFromSecurity).toBe(true);
      expect(resolved.allocations).toEqual([
        { assetClassId: "equities", percentage: 100 },
      ]);
    });

    it("uses asset allocations when overrideSecurityAllocations is true", () => {
      // Arrange
      const securityMap = buildSecurityByIdMap([xeqt]);
      const asset = makeAsset({
        securityId: "sec_xeqt",
        overrideSecurityAllocations: true,
        allocations: [{ assetClassId: "bonds", percentage: 100 }],
      });

      // Act
      const resolved = resolveEffectiveAssetAllocations(asset, securityMap);

      // Assert
      expect(resolved.isInheritedFromSecurity).toBe(false);
      expect(resolved.allocations).toEqual([
        { assetClassId: "bonds", percentage: 100 },
      ]);
    });

    it("falls back to asset allocations when securityId is missing from the security map", () => {
      // Arrange
      const securityMap = buildSecurityByIdMap([xeqt]);
      const asset = makeAsset({
        securityId: "sec_deleted",
        allocations: [{ assetClassId: "cash", percentage: 100 }],
      });

      // Act
      const resolved = resolveEffectiveAssetAllocations(asset, securityMap);

      // Assert
      expect(resolved.isInheritedFromSecurity).toBe(false);
      expect(resolved.security).toBeNull();
      expect(resolved.allocations).toEqual([
        { assetClassId: "cash", percentage: 100 },
      ]);
    });

    it("uses asset allocations when the asset is not linked to any security", () => {
      // Arrange
      const securityMap = buildSecurityByIdMap([xeqt]);
      const asset = makeAsset({
        securityId: null,
        allocations: [{ assetClassId: "cash", percentage: 100 }],
      });

      // Act
      const resolved = resolveEffectiveAssetAllocations(asset, securityMap);

      // Assert
      expect(resolved.isInheritedFromSecurity).toBe(false);
      expect(resolved.allocations).toEqual([
        { assetClassId: "cash", percentage: 100 },
      ]);
    });
  });

  describe("syncPortfolioWithValuations", () => {
    it("sorts valuations chronologically ascending and updates asOfDate to the latest snapshot date", () => {
      // Arrange
      const portfolio: FirePortfolio = {
        asOfDate: "2025-12-31",
        securities: [xeqt],
        assets: [makeAsset({ id: "a1", securityId: "sec_xeqt", units: 100 })],
        valuations: [
          { id: "v_new", date: "2026-06-01", values: { a1: 5250 } },
          { id: "v_old", date: "2026-01-15", values: { a1: 3250 } },
        ],
      };

      // Act
      const synced = syncPortfolioWithValuations(portfolio);

      // Assert
      expect(synced.asOfDate).toBe("2026-06-01");
      expect((synced.valuations ?? []).map((v) => v.id)).toEqual([
        "v_old",
        "v_new",
      ]);
    });

    it("syncs linked security prices and asset units from the latest snapshot", () => {
      // Arrange
      const portfolio: FirePortfolio = {
        asOfDate: "2025-12-31",
        securities: [xeqt],
        assets: [
          makeAsset({
            id: "a1",
            securityId: "sec_xeqt",
            units: 100,
            value: 3250,
          }),
        ],
        valuations: [
          {
            id: "v_new",
            date: "2026-06-01",
            values: { a1: 5250 },
            securityPrices: { sec_xeqt: 35 },
            assetUnits: { a1: 150 },
          },
        ],
      };

      // Act
      const synced = syncPortfolioWithValuations(portfolio);

      // Assert
      expect(synced.securities?.[0].unitPrice).toBe(35);
      expect(synced.securities?.[0].priceAsOfDate).toBe("2026-06-01");
      expect(synced.assets[0].units).toBe(150);
      expect(synced.assets[0].value).toBe(5250);
    });

    it("returns an empty valuations array without overwriting asOfDate when no valuations exist", () => {
      // Arrange
      const portfolio: FirePortfolio = {
        asOfDate: "2025-12-31",
        assets: [makeAsset({ id: "a1", value: 5000 })],
        valuations: [],
      };

      // Act
      const synced = syncPortfolioWithValuations(portfolio);

      // Assert
      expect(synced.asOfDate).toBe("2025-12-31");
      expect(synced.valuations).toEqual([]);
    });

    it("forces inactive account asset balances to zero when accounts with active date ranges are supplied", () => {
      // Arrange
      const closedAccount: FireAccount = {
        id: "acct_old",
        name: "Closed RRSP",
        institution: "Questrade",
        ownerId: null,
        category: "investment",
        taxType: "rrsp",
        includeInFirePortfolio: true,
        activeTo: "2026-01-31",
      };
      const portfolio: FirePortfolio = {
        asOfDate: "2026-01-15",
        assets: [makeAsset({ id: "a1", accountId: "acct_old", value: 10000 })],
        valuations: [
          { id: "v_after", date: "2026-06-01", values: { a1: 12000 } },
        ],
      };

      // Act
      const synced = syncPortfolioWithValuations(portfolio, [closedAccount]);

      // Assert
      expect(synced.assets[0].value).toBe(0);
    });

    it("clamps non-finite latest snapshot values to zero", () => {
      // Arrange
      const portfolio: FirePortfolio = {
        asOfDate: "2026-01-15",
        assets: [makeAsset({ id: "a1", value: 1000 })],
        valuations: [
          { id: "v1", date: "2026-06-01", values: { a1: Number.NaN } },
        ],
      };

      // Act
      const synced = syncPortfolioWithValuations(portfolio);

      // Assert
      expect(synced.assets[0].value).toBe(0);
    });

    it("preserves prior asset value when the latest snapshot omits an entry for that asset", () => {
      // Arrange
      const portfolio: FirePortfolio = {
        asOfDate: "2026-01-15",
        assets: [makeAsset({ id: "a1", value: 4500 })],
        valuations: [{ id: "v1", date: "2026-06-01", values: {} }],
      };

      // Act
      const synced = syncPortfolioWithValuations(portfolio);

      // Assert
      expect(synced.assets[0].value).toBe(4500);
    });
  });
});

describe("firePortfolioViewHelpers", () => {
  describe("computePortfolioGrowthStats", () => {
    it("computes total growth amount and percentage between the first and latest points", () => {
      // Arrange
      const timeline = [
        { id: "v1", totalBalance: 100000 },
        { id: "v2", totalBalance: 125000 },
      ];

      // Act
      const stats = computePortfolioGrowthStats(timeline);

      // Assert
      expect(stats).toEqual({
        firstPoint: timeline[0],
        totalGrowthAmount: 25000,
        totalGrowthPct: 25,
      });
    });

    it("returns null growth amount and percentage when only one point exists", () => {
      // Arrange
      const timeline = [{ id: "v1", totalBalance: 100000 }];

      // Act
      const stats = computePortfolioGrowthStats(timeline);

      // Assert
      expect(stats.totalGrowthAmount).toBeNull();
      expect(stats.totalGrowthPct).toBeNull();
    });

    it("returns null firstPoint when timeline is empty", () => {
      // Arrange
      const timeline: Array<{ id: string; totalBalance: number }> = [];

      // Act
      const stats = computePortfolioGrowthStats(timeline);

      // Assert
      expect(stats).toEqual({
        firstPoint: null,
        totalGrowthAmount: null,
        totalGrowthPct: null,
      });
    });

    it("returns null growth percentage when the starting balance is zero", () => {
      // Arrange
      const timeline = [
        { id: "v1", totalBalance: 0 },
        { id: "v2", totalBalance: 5000 },
      ];

      // Act
      const stats = computePortfolioGrowthStats(timeline);

      // Assert
      expect(stats.totalGrowthAmount).toBe(5000);
      expect(stats.totalGrowthPct).toBeNull();
    });
  });

  describe("computePortfolioCompareDelta", () => {
    it("computes delta amount and percentage and marks isComparingToPrior true when comparing to prev", () => {
      // Arrange
      const selected = { totalBalance: 125000 };
      const prev = { id: "v1", totalBalance: 100000 };

      // Act
      const delta = computePortfolioCompareDelta(selected, prev, prev);

      // Assert
      expect(delta).toEqual({
        isComparingToPrior: true,
        selectedCompareDeltaAmount: 25000,
        selectedCompareDeltaPct: 25,
        compareSelectValue: "v1",
      });
    });

    it("uses __none__ as compareSelectValue when no comparison snapshot is selected", () => {
      // Arrange
      const selected = { totalBalance: 125000 };
      const prev = { id: "v1" };

      // Act
      const delta = computePortfolioCompareDelta(selected, null, prev);

      // Assert
      expect(delta.compareSelectValue).toBe("__none__");
      expect(delta.selectedCompareDeltaAmount).toBeNull();
    });

    it("returns null percentage when the comparison balance is zero", () => {
      // Arrange
      const selected = { totalBalance: 10000 };
      const compare = { id: "v0", totalBalance: 0 };

      // Act
      const delta = computePortfolioCompareDelta(selected, compare, null);

      // Assert
      expect(delta.selectedCompareDeltaAmount).toBe(10000);
      expect(delta.selectedCompareDeltaPct).toBeNull();
    });
  });

  describe("resolveInlineBalanceEdit", () => {
    it("computes value using the snapshot security price when a linked security is edited by units", () => {
      // Arrange
      const valuation = {
        id: "v1",
        date: "2026-06-01",
        values: { a1: 3250 },
        securityPrices: { sec_xeqt: 40 },
      };

      // Act
      const result = resolveInlineBalanceEdit({
        rawValue: 25,
        linkedSecurity: xeqt,
        valuation,
      });

      // Assert
      expect(result).toEqual({ nextUnits: 25, nextVal: 1000 });
    });

    it("falls back to the security default unitPrice when snapshot securityPrices omits it", () => {
      // Arrange
      const valuation = {
        id: "v1",
        date: "2026-06-01",
        values: { a1: 3250 },
      };

      // Act
      const result = resolveInlineBalanceEdit({
        rawValue: 10,
        linkedSecurity: xeqt,
        valuation,
      });

      // Assert
      expect(result).toEqual({ nextUnits: 10, nextVal: 325 });
    });

    it("rounds linked security units to six decimal places", () => {
      // Arrange
      const valuation = {
        id: "v1",
        date: "2026-06-01",
        values: { a1: 0 },
        securityPrices: { sec_xeqt: 10 },
      };

      // Act
      const result = resolveInlineBalanceEdit({
        rawValue: 1.2345678,
        linkedSecurity: xeqt,
        valuation,
      });

      // Assert
      expect(result.nextUnits).toBe(1.234568);
    });

    it("rounds plain asset balances to the nearest integer with undefined units", () => {
      // Arrange
      const valuation = {
        id: "v1",
        date: "2026-06-01",
        values: { a2: 5000 },
      };

      // Act
      const result = resolveInlineBalanceEdit({
        rawValue: 7499.6,
        linkedSecurity: null,
        valuation,
      });

      // Assert
      expect(result).toEqual({ nextUnits: undefined, nextVal: 7500 });
    });

    it("clamps negative plain asset edits to zero", () => {
      // Arrange
      const valuation = {
        id: "v1",
        date: "2026-06-01",
        values: { a2: 5000 },
      };

      // Act
      const result = resolveInlineBalanceEdit({
        rawValue: -1200,
        linkedSecurity: null,
        valuation,
      });

      // Assert
      expect(result).toEqual({ nextUnits: undefined, nextVal: 0 });
    });

    it("clamps NaN linked security unit edits to zero", () => {
      // Arrange
      const valuation = {
        id: "v1",
        date: "2026-06-01",
        values: { a1: 1000 },
        securityPrices: { sec_xeqt: 40 },
      };

      // Act
      const result = resolveInlineBalanceEdit({
        rawValue: Number.NaN,
        linkedSecurity: xeqt,
        valuation,
      });

      // Assert
      expect(result).toEqual({ nextUnits: 0, nextVal: 0 });
    });
  });

  describe("removeAssetFromValuation and JSON persistence", () => {
    it("removes values, assetDates, and assetUnits for an asset and omits emptied optional maps", () => {
      // Arrange
      const valuation = {
        id: "v1",
        date: "2026-06-01",
        values: { a_out: 5000, a_keep: 10000 },
        assetDates: { a_out: "2026-06-01" },
        assetUnits: { a_out: 100 },
        securityPrices: { sec_xeqt: 32.5 },
        note: "Mid-year",
      };

      // Act
      const updated = removeAssetFromValuation(valuation, "a_out");

      // Assert
      expect(updated.values).toEqual({ a_keep: 10000 });
      expect("assetDates" in updated).toBe(false);
      expect("assetUnits" in updated).toBe(false);
      expect(updated.securityPrices).toEqual({ sec_xeqt: 32.5 });
      expect(updated.note).toBe("Mid-year");
    });

    it("cleans up orphaned assetDates and assetUnits keys even when values no longer contains the asset", () => {
      // Arrange
      const valuation = {
        id: "v1",
        date: "2026-06-01",
        values: { a_keep: 10000 },
        assetDates: { a_out: "2026-06-01", a_keep: "2026-06-01" },
        assetUnits: { a_out: 50 },
      };

      // Act
      const updated = removeAssetFromValuation(valuation, "a_out");

      // Assert
      expect(updated.assetDates).toEqual({ a_keep: "2026-06-01" });
      expect("assetUnits" in updated).toBe(false);
    });

    it("persists deleted out-of-range valuation removal through JSON serialization and normalizeFireDocument", () => {
      // Arrange
      const closedAccount: FireAccount = {
        id: "acct_closed",
        name: "Closed RRSP",
        institution: "Questrade",
        ownerId: null,
        category: "investment",
        taxType: "rrsp",
        includeInFirePortfolio: true,
        activeTo: "2026-01-31",
      };
      const outAsset = makeAsset({
        id: "a_out",
        accountId: "acct_closed",
        securityId: "sec_xeqt",
        units: 100,
        value: 3250,
      });
      const keepAsset = makeAsset({
        id: "a_keep",
        name: "Cash",
        value: 10000,
      });
      const portfolio: FirePortfolio = {
        asOfDate: "2026-06-01",
        securities: [xeqt],
        assets: [outAsset, keepAsset],
        valuations: [
          {
            id: "v_after",
            date: "2026-06-01",
            values: { a_out: 3250, a_keep: 10000 },
            assetDates: { a_out: "2026-06-01", a_keep: "2026-06-01" },
            assetUnits: { a_out: 100 },
          },
        ],
      };

      // Act
      const synced = syncPortfolioWithValuations(
        {
          ...portfolio,
          valuations: (portfolio.valuations ?? []).map((v) =>
            v.id === "v_after" ? removeAssetFromValuation(v, "a_out") : v,
          ),
        },
        [closedAccount],
      );
      const serialized = JSON.stringify({
        version: 3,
        currency: "CAD",
        accounts: [closedAccount],
        portfolio: synced,
      });
      const reloaded = normalizeFireDocument(JSON.parse(serialized));

      // Assert
      const reloadedVal = reloaded.portfolio.valuations?.[0];
      expect(reloadedVal?.values).toEqual({ a_keep: 10000 });
      expect(reloadedVal?.assetDates).toEqual({ a_keep: "2026-06-01" });
      expect(reloadedVal?.assetUnits).toBeUndefined();
      expect(
        reloaded.portfolio.assets.find((a) => a.id === "a_out")?.value,
      ).toBe(0);
    });

    it("persists out-of-range valuation deleted from edit modal through JSON round-trip", () => {
      // Arrange
      const closedAccount: FireAccount = {
        id: "acct_closed",
        name: "Closed RRSP",
        institution: "Questrade",
        ownerId: null,
        category: "investment",
        taxType: "rrsp",
        includeInFirePortfolio: true,
        activeTo: "2026-01-31",
      };
      const outAsset = makeAsset({
        id: "a_out",
        accountId: "acct_closed",
        value: 5000,
      });
      const portfolio: FirePortfolio = {
        asOfDate: "2026-06-01",
        assets: [outAsset],
        valuations: [
          {
            id: "v_ok",
            date: "2026-01-15",
            values: { a_out: 4800 },
            assetDates: { a_out: "2026-01-15" },
          },
          {
            id: "v_after",
            date: "2026-06-01",
            values: { a_out: 5000 },
            assetDates: { a_out: "2026-06-01" },
          },
        ],
      };

      // Act
      const updated = applyAssetEditToPortfolio({
        prev: portfolio,
        editingAssetId: "a_out",
        selectedAccount: closedAccount,
        trimmedName: outAsset.name,
        allocations: [],
        geographyAllocations: [],
        draftAssetValuations: [
          {
            key: "v_after",
            valuationId: "v_after",
            date: "2026-06-01",
            amount: "5000",
            initialAmount: "5000",
            units: "",
            initialUnits: "",
            unitPriceOnDate: null,
            isRecorded: true,
            staleSourceDate: null,
            isNew: false,
            isDeleted: true,
          },
        ],
        accounts: [closedAccount],
      });
      const reloaded = normalizeFireDocument(
        JSON.parse(
          JSON.stringify({
            version: 3,
            currency: "CAD",
            accounts: [closedAccount],
            portfolio: updated,
          }),
        ),
      );

      // Assert
      const afterVal = reloaded.portfolio.valuations?.find(
        (v) => v.id === "v_after",
      );
      const okVal = reloaded.portfolio.valuations?.find((v) => v.id === "v_ok");
      expect(afterVal?.values).toEqual({});
      expect(afterVal?.assetDates).toBeUndefined();
      expect(okVal?.values).toEqual({ a_out: 4800 });
    });

    it("prunes orphaned assetDates and assetUnits on load while retaining entries with value zero", () => {
      // Arrange
      const rawDoc = {
        version: 3,
        currency: "CAD",
        accounts: [],
        portfolio: {
          asOfDate: "2026-06-01",
          assets: [
            makeAsset({ id: "a_zero", value: 0 }),
            makeAsset({ id: "a_deleted", value: 0 }),
          ],
          valuations: [
            {
              id: "v1",
              date: "2026-06-01",
              values: { a_zero: 0 },
              assetDates: { a_zero: "2026-06-01", a_deleted: "2026-06-01" },
              assetUnits: { a_zero: 0, a_deleted: 25 },
            },
          ],
        },
      };

      // Act
      const normalized = normalizeFireDocument(rawDoc);

      // Assert
      const val = normalized.portfolio.valuations?.[0];
      expect(val?.values).toEqual({ a_zero: 0 });
      expect(val?.assetDates).toEqual({ a_zero: "2026-06-01" });
      expect(val?.assetUnits).toEqual({ a_zero: 0 });
    });
  });

  describe("summarizePortfolioValuationIssues", () => {
    it("returns no issues when there are no valuations", () => {
      // Arrange
      const portfolio: FirePortfolio = {
        asOfDate: "2026-06-01",
        assets: [makeAsset({ id: "a1", value: 1000 })],
        valuations: [],
      };

      // Act
      const summary = summarizePortfolioValuationIssues(portfolio, []);

      // Assert
      expect(summary).toEqual({
        staleCount: 0,
        outOfRangeCount: 0,
        hasIssues: false,
        tone: null,
        label: null,
      });
    });

    it("returns amber marker when valuations are out of date only", () => {
      // Arrange
      const portfolio: FirePortfolio = {
        asOfDate: "2026-06-01",
        assets: [
          makeAsset({ id: "a1", value: 1000 }),
          makeAsset({ id: "a2", name: "Cash", value: 2000 }),
        ],
        valuations: [
          {
            id: "v1",
            date: "2026-06-01",
            values: { a1: 1000 },
            assetDates: { a1: "2026-05-01" },
          },
        ],
      };

      // Act
      const summary = summarizePortfolioValuationIssues(portfolio, []);

      // Assert
      expect(summary).toEqual({
        staleCount: 2,
        outOfRangeCount: 0,
        hasIssues: true,
        tone: "amber",
        label: "2 out-of-date valuations",
      });
    });

    it("returns rose marker when an out-of-range valuation exists", () => {
      // Arrange
      const closedAccount: FireAccount = {
        id: "acct_closed",
        name: "Closed RRSP",
        institution: "Questrade",
        ownerId: null,
        category: "investment",
        taxType: "rrsp",
        includeInFirePortfolio: true,
        activeTo: "2026-01-31",
      };
      const portfolio: FirePortfolio = {
        asOfDate: "2026-06-01",
        assets: [
          makeAsset({ id: "a1", accountId: "acct_closed", value: 5000 }),
        ],
        valuations: [
          {
            id: "v1",
            date: "2026-06-01",
            values: { a1: 5000 },
            assetDates: { a1: "2026-06-01" },
          },
        ],
      };

      // Act
      const summary = summarizePortfolioValuationIssues(portfolio, [
        closedAccount,
      ]);

      // Assert
      expect(summary).toEqual({
        staleCount: 0,
        outOfRangeCount: 1,
        hasIssues: true,
        tone: "rose",
        label: "1 out-of-range valuation",
      });
    });

    it("prioritizes rose tone and combines counts when both stale and out-of-range exist", () => {
      // Arrange
      const closedAccount: FireAccount = {
        id: "acct_closed",
        name: "Closed RRSP",
        institution: "Questrade",
        ownerId: null,
        category: "investment",
        taxType: "rrsp",
        includeInFirePortfolio: true,
        activeTo: "2026-01-31",
      };
      const portfolio: FirePortfolio = {
        asOfDate: "2026-06-01",
        assets: [
          makeAsset({ id: "a_closed", accountId: "acct_closed", value: 5000 }),
          makeAsset({ id: "a_open", name: "Cash", value: 2000 }),
        ],
        valuations: [
          {
            id: "v1",
            date: "2026-06-01",
            values: { a_closed: 5000 },
          },
        ],
      };

      // Act
      const summary = summarizePortfolioValuationIssues(portfolio, [
        closedAccount,
      ]);

      // Assert
      expect(summary).toEqual({
        staleCount: 1,
        outOfRangeCount: 1,
        hasIssues: true,
        tone: "rose",
        label: "1 out of date, 1 out of range",
      });
    });

    it("returns clean summary when all active assets are up to date and no out-of-range entries exist", () => {
      // Arrange
      const portfolio: FirePortfolio = {
        asOfDate: "2026-06-01",
        assets: [makeAsset({ id: "a1", value: 5000 })],
        valuations: [
          {
            id: "v1",
            date: "2026-06-01",
            values: { a1: 5000 },
            assetDates: { a1: "2026-06-01" },
          },
        ],
      };

      // Act
      const summary = summarizePortfolioValuationIssues(portfolio, []);

      // Assert
      expect(summary).toEqual({
        staleCount: 0,
        outOfRangeCount: 0,
        hasIssues: false,
        tone: null,
        label: null,
      });
    });
  });
});
