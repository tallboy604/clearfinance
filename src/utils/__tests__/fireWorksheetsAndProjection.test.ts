import { describe, expect, it } from "vitest";
import { createEmptyFireDocument } from "../fireDefaults";
import { moveAnnualExpenseToPeriodic } from "../fireExpenseWorksheet";
import {
  buildGovPensionPatch,
  parseCustomPensionDraft,
  parseEmploymentDraft,
  parseWindfallDraft,
  removePersonFromIncomeWorksheet,
} from "../fireIncomeWorksheet";
import {
  DEFAULT_FIRE_MODELING_SETTINGS,
  derivePortfolioAssetMix,
  runHistoricalBacktest,
} from "../fireModeling";
import { computeFireProjection } from "../fireProjection";

describe("fireIncomeWorksheet extracted helpers", () => {
  describe("buildGovPensionPatch", () => {
    it("clamps CPP start age below 50 up to 50 and trims notes", () => {
      // Arrange
      const rawAmount = "15000";
      const rawStartAge = "45";
      const rawNotes = " Estimate ";

      // Act
      const patch = buildGovPensionPatch(
        "cpp",
        rawAmount,
        rawStartAge,
        rawNotes,
      );

      // Assert
      expect(patch).toEqual({
        cppAnnualAmount: 15000,
        cppStartAge: 50,
        cppNotes: "Estimate",
      });
    });

    it("clamps negative OAS amount to zero, caps age at 85, and omits whitespace-only notes", () => {
      // Arrange
      const rawAmount = "-100";
      const rawStartAge = "90";
      const rawNotes = "   ";

      // Act
      const patch = buildGovPensionPatch(
        "oas",
        rawAmount,
        rawStartAge,
        rawNotes,
      );

      // Assert
      expect(patch).toEqual({
        oasAnnualAmount: 0,
        oasStartAge: 85,
        oasNotes: undefined,
      });
    });

    it("enforces a minimum start age of 55 for OAS", () => {
      // Arrange
      const rawStartAge = "40";

      // Act
      const patch = buildGovPensionPatch("oas", "8000", rawStartAge, "");

      // Assert
      expect(patch.oasStartAge).toBe(55);
    });

    it("defaults non-numeric amount to zero and non-numeric start age to 65", () => {
      // Arrange
      const rawAmount = "abc";
      const rawStartAge = "xyz";

      // Act
      const patch = buildGovPensionPatch("cpp", rawAmount, rawStartAge, "");

      // Assert
      expect(patch).toEqual({
        cppAnnualAmount: 0,
        cppStartAge: 65,
        cppNotes: undefined,
      });
    });
  });

  describe("parseEmploymentDraft", () => {
    it("returns null when the employment label is blank", () => {
      // Arrange
      const draft = {
        label: "   ",
        personId: "p1",
        amount: "100000",
        growth: "2",
        inflationIndexed: true,
        startYear: null,
        endYear: null,
        continueInRetirement: false,
        notes: "",
      };

      // Act
      const parsed = parseEmploymentDraft(draft);

      // Assert
      expect(parsed).toBeNull();
    });

    it("clamps growth above 50 percent and snaps endYear up to startYear when inverted", () => {
      // Arrange
      const draft = {
        label: " Salary ",
        personId: "",
        amount: "100000",
        growth: "99",
        inflationIndexed: true,
        startYear: 2028,
        endYear: 2025,
        continueInRetirement: false,
        notes: " Core ",
      };

      // Act
      const parsed = parseEmploymentDraft(draft);

      // Assert
      expect(parsed).toEqual({
        label: "Salary",
        personId: null,
        annualAmount: 100000,
        annualGrowthPct: 50,
        inflationIndexed: true,
        startYear: 2028,
        endYear: 2028,
        continueInRetirement: false,
        notes: "Core",
      });
    });

    it("clamps growth below negative 20 percent and negative amount to zero", () => {
      // Arrange
      const draft = {
        label: "Contract",
        personId: "p1",
        amount: "-5000",
        growth: "-50",
        inflationIndexed: false,
        startYear: null,
        endYear: null,
        continueInRetirement: true,
        notes: "",
      };

      // Act
      const parsed = parseEmploymentDraft(draft);

      // Assert
      expect(parsed?.annualAmount).toBe(0);
      expect(parsed?.annualGrowthPct).toBe(-20);
    });
  });

  describe("parseCustomPensionDraft", () => {
    it("uses fallbackPersonId when personId is empty and snaps endAge up to startAge", () => {
      // Arrange
      const draft = {
        name: "DB Plan",
        personId: "",
        fallbackPersonId: "p1",
        amount: "20000",
        startAge: "60",
        endAge: "55",
        inflationIndexed: true,
        notes: "",
      };

      // Act
      const parsed = parseCustomPensionDraft(draft);

      // Assert
      expect(parsed).toEqual({
        personId: "p1",
        name: "DB Plan",
        annualAmount: 20000,
        startAge: 60,
        endAge: 60,
        inflationIndexed: true,
        notes: undefined,
      });
    });

    it("returns null when both personId and fallbackPersonId are missing", () => {
      // Arrange
      const draft = {
        name: "DB Plan",
        personId: "",
        fallbackPersonId: "",
        amount: "20000",
        startAge: "60",
        endAge: "",
        inflationIndexed: true,
        notes: "",
      };

      // Act
      const parsed = parseCustomPensionDraft(draft);

      // Assert
      expect(parsed).toBeNull();
    });

    it("keeps endAge null when endAge text is blank and clamps startAge to minimum 18", () => {
      // Arrange
      const draft = {
        name: "Annuity",
        personId: "p1",
        fallbackPersonId: "",
        amount: "12000",
        startAge: "10",
        endAge: "   ",
        inflationIndexed: false,
        notes: "",
      };

      // Act
      const parsed = parseCustomPensionDraft(draft);

      // Assert
      expect(parsed?.startAge).toBe(18);
      expect(parsed?.endAge).toBeNull();
    });

    it("clamps endAge above 120 down to 120", () => {
      // Arrange
      const draft = {
        name: "Lifetime Plan",
        personId: "p1",
        fallbackPersonId: "",
        amount: "10000",
        startAge: "65",
        endAge: "150",
        inflationIndexed: true,
        notes: "",
      };

      // Act
      const parsed = parseCustomPensionDraft(draft);

      // Assert
      expect(parsed?.endAge).toBe(120);
    });
  });

  describe("parseWindfallDraft", () => {
    it("defaults a zero year to currentYear and trims name and notes", () => {
      // Arrange
      const draft = {
        name: " Inheritance ",
        personId: "",
        year: 0,
        amount: "50000",
        inflationIndexed: false,
        notes: "  est ",
      };

      // Act
      const parsed = parseWindfallDraft(draft, 2026);

      // Assert
      expect(parsed).toEqual({
        name: "Inheritance",
        personId: null,
        year: 2026,
        amount: 50000,
        inflationIndexed: false,
        notes: "est",
      });
    });

    it("returns null when the windfall name is empty", () => {
      // Arrange
      const draft = {
        name: "  ",
        personId: "p1",
        year: 2030,
        amount: "10000",
        inflationIndexed: true,
        notes: "",
      };

      // Act
      const parsed = parseWindfallDraft(draft, 2026);

      // Assert
      expect(parsed).toBeNull();
    });

    it("clamps windfall years outside 1950 through 2200 into the valid range", () => {
      // Arrange
      const draft = {
        name: "Future Bonus",
        personId: "p1",
        year: 2500,
        amount: "25000",
        inflationIndexed: true,
        notes: "",
      };

      // Act
      const parsed = parseWindfallDraft(draft, 2026);

      // Assert
      expect(parsed?.year).toBe(2200);
    });
  });

  describe("removePersonFromIncomeWorksheet", () => {
    it("removes the person and their pensions while nulling out their employment item owner", () => {
      // Arrange
      const worksheet = {
        portfolioGrowthPct: 6,
        people: [
          { id: "p1", name: "Alex", role: "primary" as const, birthYear: 1990 },
          { id: "p2", name: "Sam", role: "spouse" as const, birthYear: 1991 },
        ],
        pensions: [
          {
            id: "pen1",
            personId: "p1",
            cppAnnualAmount: 10000,
            cppStartAge: 65,
            oasAnnualAmount: 8000,
            oasStartAge: 65,
          },
          {
            id: "pen2",
            personId: "p2",
            cppAnnualAmount: 9000,
            cppStartAge: 65,
            oasAnnualAmount: 8000,
            oasStartAge: 65,
          },
        ],
        customPensions: [
          {
            id: "cp2",
            personId: "p2",
            name: "Work Pension",
            annualAmount: 5000,
            startAge: 65,
            endAge: null,
            inflationIndexed: true,
          },
        ],
        employmentItems: [
          {
            id: "e1",
            personId: "p2",
            label: "Consulting",
            annualAmount: 40000,
            annualGrowthPct: 0,
            inflationIndexed: true,
            startYear: null,
            endYear: null,
            continueInRetirement: false,
            notes: "",
          },
          {
            id: "e2",
            personId: "p1",
            label: "Salary",
            annualAmount: 80000,
            annualGrowthPct: 2,
            inflationIndexed: true,
            startYear: null,
            endYear: null,
            continueInRetirement: false,
            notes: "",
          },
        ],
      };

      // Act
      const next = removePersonFromIncomeWorksheet(worksheet, "p2");

      // Assert
      expect(next.people.map((p) => p.id)).toEqual(["p1"]);
      expect(next.pensions.map((p) => p.personId)).toEqual(["p1"]);
      expect(next.customPensions).toEqual([]);
      expect(next.employmentItems.map((e) => e.personId)).toEqual([null, "p1"]);
    });

    it("handles an undefined customPensions array safely", () => {
      // Arrange
      const worksheet = {
        portfolioGrowthPct: 6,
        people: [
          { id: "p1", name: "Alex", role: "primary" as const, birthYear: 1990 },
        ],
        pensions: [],
        employmentItems: [],
      };

      // Act
      const next = removePersonFromIncomeWorksheet(worksheet, "missing");

      // Assert
      expect(next.customPensions).toEqual([]);
    });
  });
});

describe("fireExpenseWorksheet extracted helpers", () => {
  describe("moveAnnualExpenseToPeriodic", () => {
    it("removes the annual item and appends a one-time periodic item using projectedAnnualAmount", () => {
      // Arrange
      const item = {
        id: "ann_1",
        categoryId: null,
        name: "Roof Reserve",
        historical12mAmount: 12000,
        projectedAnnualAmount: 15000,
        notes: "Major repair",
      };

      // Act
      const next = moveAnnualExpenseToPeriodic(
        { annualItems: [item], periodicItems: [] },
        item,
        2028,
      );

      // Assert
      expect(next.annualItems).toEqual([]);
      expect(next.periodicItems[0]).toMatchObject({
        name: "Roof Reserve",
        estimatedCost: 15000,
        isRecurring: false,
        frequencyYears: 1,
        startingYear: 2028,
        occurrences: 1,
        notes: "Major repair",
      });
    });

    it("falls back to historical12mAmount when projectedAnnualAmount is zero", () => {
      // Arrange
      const item = {
        id: "ann_1",
        categoryId: null,
        name: "Appliance",
        historical12mAmount: 2499.6,
        projectedAnnualAmount: 0,
        notes: "",
      };

      // Act
      const next = moveAnnualExpenseToPeriodic(
        { annualItems: [item], periodicItems: [] },
        item,
        2029,
      );

      // Assert
      expect(next.periodicItems[0].estimatedCost).toBe(2500);
    });

    it("clamps negative fallback amounts to zero", () => {
      // Arrange
      const item = {
        id: "ann_1",
        categoryId: null,
        name: "Refund",
        historical12mAmount: -500,
        projectedAnnualAmount: 0,
        notes: "",
      };

      // Act
      const next = moveAnnualExpenseToPeriodic(
        { annualItems: [item], periodicItems: [] },
        item,
        2029,
      );

      // Assert
      expect(next.periodicItems[0].estimatedCost).toBe(0);
    });
  });
});

describe("fireProjection", () => {
  describe("computeFireProjection", () => {
    it("generates one projection row per year inclusively from currentAge through lifeExpectancyAge", () => {
      // Arrange
      const doc = createEmptyFireDocument("CAD");
      const assumptions = {
        ...doc.assumptions,
        currentAge: 40,
        targetRetirementAge: 60,
        lifeExpectancyAge: 90,
      };

      // Act
      const summary = computeFireProjection(assumptions, 500000, [], {}, 2026);

      // Assert
      expect(summary.rows).toHaveLength(51);
      expect(summary.rows[0].year).toBe(2026);
      expect(summary.rows[50].year).toBe(2076);
    });

    it("computes FI target from post-tax retirement need divided by safe withdrawal rate", () => {
      // Arrange
      const doc = createEmptyFireDocument("CAD");
      const assumptions = {
        ...doc.assumptions,
        currentAge: 40,
        targetRetirementAge: 60,
        lifeExpectancyAge: 90,
        annualExpenses: 60000,
        safeWithdrawalRatePct: 4,
        retirementExpenseRatioPct: 100,
        retirementTaxRatePct: 20,
        taxBaseMode: "expenses" as const,
        taxBracketsEnabled: false,
      };

      // Act
      const summary = computeFireProjection(assumptions, 500000, [], {}, 2026);

      // Assert
      expect(summary.fiTargetToday).toBeCloseTo(1800000, 0);
    });

    it("applies a year override annualIncome in real dollars for the matching calendar year", () => {
      // Arrange
      const doc = createEmptyFireDocument("CAD");
      const assumptions = {
        ...doc.assumptions,
        currentAge: 40,
        targetRetirementAge: 60,
        lifeExpectancyAge: 90,
        annualIncome: 120000,
      };

      // Act
      const summary = computeFireProjection(
        assumptions,
        500000,
        [],
        { 2026: { year: 2026, annualIncome: 140000 } },
        2026,
      );

      // Assert
      expect(summary.rows[0].incomeReal).toBe(140000);
      expect(summary.rows[0].hasOverride).toBe(true);
    });

    it("records depletionAge when expenses exceed zero starting portfolio with no income", () => {
      // Arrange
      const doc = createEmptyFireDocument("CAD");
      const assumptions = {
        ...doc.assumptions,
        currentAge: 50,
        targetRetirementAge: 50,
        lifeExpectancyAge: 60,
        annualIncome: 0,
        annualExpenses: 50000,
      };

      // Act
      const summary = computeFireProjection(assumptions, 0, [], {}, 2026);

      // Assert
      expect(summary.depletionAge).toBe(50);
    });

    it("clamps safe withdrawal rate below 0.5 percent to prevent division by zero", () => {
      // Arrange
      const doc = createEmptyFireDocument("CAD");
      const assumptions = {
        ...doc.assumptions,
        annualExpenses: 50000,
        retirementExpenseRatioPct: 100,
        retirementTaxRatePct: 0,
        safeWithdrawalRatePct: 0,
        taxBaseMode: "expenses" as const,
        taxBracketsEnabled: false,
      };

      // Act
      const summary = computeFireProjection(assumptions, 0, [], {}, 2026);

      // Assert
      expect(summary.fiTargetToday).toBeCloseTo(10000000, 0);
    });
  });
});

describe("fireModeling", () => {
  describe("derivePortfolioAssetMix", () => {
    it("derives equity and bond percentages from linked security allocations", () => {
      // Arrange
      const doc = createEmptyFireDocument("CAD");
      doc.portfolio = {
        asOfDate: "2026-01-01",
        securities: [
          {
            id: "s1",
            symbol: "VBAL",
            name: "Balanced ETF",
            unitPrice: 30,
            priceAsOfDate: "2026-01-01",
            allocations: [
              { assetClassId: "equities", percentage: 60 },
              { assetClassId: "bonds", percentage: 40 },
            ],
          },
        ],
        assets: [
          {
            id: "a1",
            name: "VBAL TFSA",
            institution: "Questrade",
            type: "tfsa",
            ownerId: null,
            securityId: "s1",
            units: 1000,
            value: 30000,
          },
        ],
        valuations: [],
      };

      // Act
      const mix = derivePortfolioAssetMix(doc.portfolio);

      // Assert
      expect(mix.equityPct).toBeCloseTo(60, 1);
      expect(mix.bondPct).toBeCloseTo(40, 1);
    });

    it("falls back to the default 75/20/5 mix when the portfolio has no positive-value assets", () => {
      // Arrange
      const doc = createEmptyFireDocument("CAD");
      doc.portfolio = { asOfDate: "2026-01-01", assets: [], valuations: [] };

      // Act
      const mix = derivePortfolioAssetMix(doc.portfolio);

      // Assert
      expect(mix.hasPortfolioData).toBe(false);
      expect(mix.equityPct).toBe(75);
      expect(mix.bondPct).toBe(20);
      expect(mix.cashPct).toBe(5);
    });

    it("falls back to account type classification when an asset has no allocations configured", () => {
      // Arrange
      const doc = createEmptyFireDocument("CAD");
      doc.portfolio = {
        asOfDate: "2026-01-01",
        assets: [
          {
            id: "c1",
            name: "Checking",
            institution: "Bank",
            type: "cash_savings",
            ownerId: null,
            value: 10000,
          },
          {
            id: "g1",
            name: "GIC",
            institution: "Bank",
            type: "term_deposit",
            ownerId: null,
            value: 10000,
          },
        ],
        valuations: [],
      };

      // Act
      const mix = derivePortfolioAssetMix(doc.portfolio);

      // Assert
      expect(mix.cashPct).toBe(50);
      expect(mix.bondPct).toBe(50);
    });
  });

  describe("runHistoricalBacktest", () => {
    it("produces cohorts with a bounded success rate between 0 and 100 percent", () => {
      // Arrange
      const doc = createEmptyFireDocument("CAD");
      const mix = derivePortfolioAssetMix(undefined);

      // Act
      const backtest = runHistoricalBacktest(
        doc,
        1000000,
        DEFAULT_FIRE_MODELING_SETTINGS,
        mix,
        2026,
      );

      // Assert
      expect(backtest.cohorts.length).toBeGreaterThan(0);
      expect(backtest.successRatePct).toBeGreaterThanOrEqual(0);
      expect(backtest.successRatePct).toBeLessThanOrEqual(100);
    });
  });
});
