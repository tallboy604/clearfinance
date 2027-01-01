import { describe, expect, it } from "vitest";
import {
  CPP_2026_YMPE,
  calculateStatutoryCpp,
  compareCppStartAges,
  generateDefaultCareerEarnings,
  getActuarialAdjustmentPct,
} from "../cppCalculator";
import {
  build2026ProvincialAverageTaxBrackets,
  CANADIAN_PROVINCES_2026,
  computeAnnualTax,
  normalizeTaxBrackets,
} from "../fireTax";

describe("fireTax", () => {
  describe("normalizeTaxBrackets", () => {
    it("sorts finite brackets ascending, deduplicates identical thresholds keeping the last entry, and appends an open top bracket", () => {
      // Arrange
      const raw = [
        { id: "b2", upToAmount: 100000, ratePct: 25 },
        { id: "b1", upToAmount: 50000, ratePct: 15 },
        { id: "b1_dup", upToAmount: 50000, ratePct: 18 },
      ];

      // Act
      const normalized = normalizeTaxBrackets(raw);

      // Assert
      expect(normalized).toEqual([
        { id: "b1_dup", upToAmount: 50000, ratePct: 18 },
        { id: "b2", upToAmount: 100000, ratePct: 25 },
        { id: "b2_top", upToAmount: null, ratePct: 25 },
      ]);
    });

    it("returns an empty array for undefined input", () => {
      // Arrange
      const raw = undefined;

      // Act
      const normalized = normalizeTaxBrackets(raw);

      // Assert
      expect(normalized).toEqual([]);
    });

    it("clamps negative and above-80 tax rates into the 0 to 80 percent range", () => {
      // Arrange
      const raw = [
        { id: "low", upToAmount: 40000, ratePct: -10 },
        { id: "high", upToAmount: null, ratePct: 95 },
      ];

      // Act
      const normalized = normalizeTaxBrackets(raw);

      // Assert
      expect(normalized).toEqual([
        { id: "low", upToAmount: 40000, ratePct: 0 },
        { id: "high", upToAmount: null, ratePct: 80 },
      ]);
    });

    it("clamps negative bracket thresholds to zero and preserves explicit null top bracket", () => {
      // Arrange
      const raw = [
        { id: "b1", upToAmount: -5000, ratePct: 12 },
        { id: "top", upToAmount: null, ratePct: 35 },
      ];

      // Act
      const normalized = normalizeTaxBrackets(raw);

      // Assert
      expect(normalized).toEqual([
        { id: "b1", upToAmount: 0, ratePct: 12 },
        { id: "top", upToAmount: null, ratePct: 35 },
      ]);
    });
  });

  describe("computeAnnualTax", () => {
    it("uses the higher of income or expenses when taxBaseMode is higher_of_income_or_expenses", () => {
      // Arrange
      const assumptions = {
        retirementTaxRatePct: 20,
        taxBaseMode: "higher_of_income_or_expenses" as const,
        taxBracketsEnabled: false,
      };

      // Act
      const result = computeAnnualTax(assumptions, 60000, 80000, 1);

      // Assert
      expect(result.taxableBaseReal).toBe(80000);
      expect(result.taxReal).toBe(16000);
    });

    it("uses only income when taxBaseMode is income", () => {
      // Arrange
      const assumptions = {
        retirementTaxRatePct: 20,
        taxBaseMode: "income" as const,
        taxBracketsEnabled: false,
      };

      // Act
      const result = computeAnnualTax(assumptions, 50000, 90000, 1);

      // Assert
      expect(result.taxableBaseReal).toBe(50000);
      expect(result.taxReal).toBe(10000);
    });

    it("uses only expenses when taxBaseMode is expenses", () => {
      // Arrange
      const assumptions = {
        retirementTaxRatePct: 20,
        taxBaseMode: "expenses" as const,
        taxBracketsEnabled: false,
      };

      // Act
      const result = computeAnnualTax(assumptions, 120000, 40000, 1);

      // Assert
      expect(result.taxableBaseReal).toBe(40000);
      expect(result.taxReal).toBe(8000);
    });

    it("deflates nominal taxable base to real dollars using inflationFactor when matching brackets", () => {
      // Arrange
      const assumptions = {
        retirementTaxRatePct: 20,
        taxBaseMode: "income" as const,
        taxBracketsEnabled: true,
        taxBrackets: [
          { id: "low", upToAmount: 50000, ratePct: 10 },
          { id: "high", upToAmount: null, ratePct: 30 },
        ],
      };

      // Act
      const result = computeAnnualTax(assumptions, 90000, 0, 2);

      // Assert
      expect(result.taxableBaseReal).toBe(45000);
      expect(result.effectiveRatePct).toBe(10);
      expect(result.taxReal).toBe(4500);
      expect(result.taxNominal).toBe(9000);
    });

    it("falls back to an inflationFactor of 1 when given zero", () => {
      // Arrange
      const assumptions = {
        retirementTaxRatePct: 25,
        taxBaseMode: "income" as const,
        taxBracketsEnabled: false,
      };

      // Act
      const result = computeAnnualTax(assumptions, 40000, 0, 0);

      // Assert
      expect(result.taxableBaseReal).toBe(40000);
      expect(result.taxReal).toBe(10000);
    });

    it("clamps negative income and expenses to zero", () => {
      // Arrange
      const assumptions = {
        retirementTaxRatePct: 20,
        taxBaseMode: "higher_of_income_or_expenses" as const,
        taxBracketsEnabled: false,
      };

      // Act
      const result = computeAnnualTax(assumptions, -10000, -5000, 1);

      // Assert
      expect(result.taxableBaseReal).toBe(0);
      expect(result.taxReal).toBe(0);
    });

    it("applies the lower bracket rate when taxable base equals the bracket threshold exactly", () => {
      // Arrange
      const assumptions = {
        retirementTaxRatePct: 20,
        taxBaseMode: "income" as const,
        taxBracketsEnabled: true,
        taxBrackets: [
          { id: "low", upToAmount: 50000, ratePct: 15 },
          { id: "high", upToAmount: null, ratePct: 30 },
        ],
      };

      // Act
      const result = computeAnnualTax(assumptions, 50000, 0, 1);

      // Assert
      expect(result.effectiveRatePct).toBe(15);
    });

    it("reduces effective tax rate when 50/50 income splitting places both spouses in the lower bracket", () => {
      // Arrange
      const brackets = [
        { id: "low", upToAmount: 50000, ratePct: 15 },
        { id: "high", upToAmount: null, ratePct: 30 },
      ];
      const soloAssumptions = {
        retirementTaxRatePct: 20,
        taxBaseMode: "income" as const,
        taxBracketsEnabled: true,
        taxBrackets: brackets,
        taxIncomeSplittingEnabled: false,
      };
      const splitAssumptions = {
        ...soloAssumptions,
        taxIncomeSplittingEnabled: true,
        taxSplitPrimaryPct: 50,
      };

      // Act
      const solo = computeAnnualTax(soloAssumptions, 100000, 0, 1);
      const split = computeAnnualTax(splitAssumptions, 100000, 0, 1);

      // Assert
      expect(split.effectiveRatePct).toBe(15);
      expect(split.taxReal).toBeLessThan(solo.taxReal);
    });

    it("applies uneven income splitting ratios correctly across primary and spouse shares", () => {
      // Arrange
      const assumptions = {
        retirementTaxRatePct: 20,
        taxBaseMode: "income" as const,
        taxBracketsEnabled: true,
        taxBrackets: [
          { id: "low", upToAmount: 50000, ratePct: 10 },
          { id: "high", upToAmount: null, ratePct: 30 },
        ],
        taxIncomeSplittingEnabled: true,
        taxSplitPrimaryPct: 70,
      };

      // Act
      const result = computeAnnualTax(assumptions, 100000, 0, 1);

      // Assert
      expect(result.primaryBaseReal).toBe(70000);
      expect(result.spouseBaseReal).toBe(30000);
      expect(result.taxReal).toBe(24000);
    });
  });

  describe("build2026ProvincialAverageTaxBrackets", () => {
    it("builds seven ascending tiers ending with a null top bracket for Ontario", () => {
      // Arrange
      const province = "ON" as const;

      // Act
      const brackets = build2026ProvincialAverageTaxBrackets(province);

      // Assert
      expect(brackets).toHaveLength(7);
      expect(brackets[brackets.length - 1].upToAmount).toBeNull();
      expect(brackets[brackets.length - 1].ratePct).toBeGreaterThan(
        brackets[0].ratePct,
      );
    });

    it("returns valid non-negative closed bracket schedules for all 13 Canadian provinces and territories", () => {
      // Arrange
      const codes = CANADIAN_PROVINCES_2026.map((p) => p.code);

      // Act
      const schedules = codes.map((code) =>
        build2026ProvincialAverageTaxBrackets(code),
      );

      // Assert
      expect(schedules).toHaveLength(13);
      expect(
        schedules.every(
          (tiers) =>
            tiers.length === 7 &&
            tiers[tiers.length - 1].upToAmount === null &&
            tiers.every((t) => t.ratePct >= 0 && t.ratePct <= 75),
        ),
      ).toBe(true);
    });
  });
});

describe("cppCalculator", () => {
  describe("getActuarialAdjustmentPct", () => {
    it("applies a negative 36 percent adjustment at age 60", () => {
      // Arrange
      const age = 60;

      // Act
      const adjustment = getActuarialAdjustmentPct(age);

      // Assert
      expect(adjustment).toBeCloseTo(-36, 5);
    });

    it("applies zero adjustment at age 65", () => {
      // Arrange
      const age = 65;

      // Act
      const adjustment = getActuarialAdjustmentPct(age);

      // Assert
      expect(adjustment).toBe(0);
    });

    it("applies a positive 42 percent adjustment at age 70", () => {
      // Arrange
      const age = 70;

      // Act
      const adjustment = getActuarialAdjustmentPct(age);

      // Assert
      expect(adjustment).toBeCloseTo(42, 5);
    });

    it("clamps start ages below 60 to the age-60 adjustment", () => {
      // Arrange
      const age = 55;

      // Act
      const adjustment = getActuarialAdjustmentPct(age);

      // Assert
      expect(adjustment).toBeCloseTo(-36, 5);
    });

    it("clamps start ages above 70 to the age-70 adjustment", () => {
      // Arrange
      const age = 75;

      // Act
      const adjustment = getActuarialAdjustmentPct(age);

      // Assert
      expect(adjustment).toBeCloseTo(42, 5);
    });

    it("rounds fractional start ages before calculating adjustment", () => {
      // Arrange
      const age = 65.6;

      // Act
      const adjustment = getActuarialAdjustmentPct(age);

      // Assert
      expect(adjustment).toBeCloseTo(8.4, 5);
    });
  });

  describe("calculateStatutoryCpp", () => {
    it("computes a full base ratio of 1.0 for a full-YMPE career starting at age 65", () => {
      // Arrange
      const earningsByYear = generateDefaultCareerEarnings({
        birthYear: 1985,
        workStartAge: 18,
        stopWorkingAge: 65,
        annualEarnings: CPP_2026_YMPE,
      });

      // Act
      const result = calculateStatutoryCpp({
        birthYear: 1985,
        cppStartAge: 65,
        childRearingYears: 0,
        earningsBasis: "todays_dollars",
        earningsByYear,
      });

      // Assert
      expect(result.avgBaseRatio).toBeCloseTo(1, 4);
      expect(result.adjustedAnnual).toBeCloseTo(result.adjustedMonthly * 12, 5);
    });

    it("returns zero pension when career earnings are all zero", () => {
      // Arrange
      const earningsByYear: Record<number, number> = {};

      // Act
      const result = calculateStatutoryCpp({
        birthYear: 1985,
        cppStartAge: 65,
        childRearingYears: 0,
        earningsBasis: "todays_dollars",
        earningsByYear,
      });

      // Assert
      expect(result.adjustedMonthly).toBe(0);
      expect(result.avgBaseRatio).toBe(0);
    });

    it("excludes annual earnings below the Year Basic Exemption", () => {
      // Arrange
      const earningsByYear = generateDefaultCareerEarnings({
        birthYear: 1985,
        workStartAge: 18,
        stopWorkingAge: 65,
        annualEarnings: 3000,
      });

      // Act
      const result = calculateStatutoryCpp({
        birthYear: 1985,
        cppStartAge: 65,
        childRearingYears: 0,
        earningsBasis: "todays_dollars",
        earningsByYear,
      });

      // Assert
      expect(result.workingYearsCount).toBe(0);
      expect(result.adjustedMonthly).toBe(0);
    });

    it("drops child-rearing months while preserving at least 120 contributory months", () => {
      // Arrange
      const earningsByYear = generateDefaultCareerEarnings({
        birthYear: 1985,
        workStartAge: 25,
        stopWorkingAge: 65,
        annualEarnings: CPP_2026_YMPE,
      });

      // Act
      const result = calculateStatutoryCpp({
        birthYear: 1985,
        cppStartAge: 65,
        childRearingYears: 50,
        earningsBasis: "todays_dollars",
        earningsByYear,
      });

      // Assert
      expect(result.keptBaseMonths).toBeGreaterThanOrEqual(120);
      expect(result.childRearingMonthsDropped).toBe(
        result.totalContributoryMonthsBase - 120,
      );
    });
  });

  describe("compareCppStartAges", () => {
    it("returns eleven rows covering ages 60 through 70 with monotonically rising monthly payouts", () => {
      // Arrange
      const earningsByYear = generateDefaultCareerEarnings({
        birthYear: 1985,
        workStartAge: 18,
        stopWorkingAge: 65,
        annualEarnings: CPP_2026_YMPE,
      });

      // Act
      const comparison = compareCppStartAges({
        birthYear: 1985,
        childRearingYears: 0,
        earningsBasis: "todays_dollars",
        earningsByYear,
      });

      // Assert
      expect(comparison).toHaveLength(11);
      expect(comparison[0].age).toBe(60);
      expect(comparison[10].age).toBe(70);
      expect(comparison[10].monthly).toBeGreaterThan(comparison[5].monthly);
      expect(comparison[5].monthly).toBeGreaterThan(comparison[0].monthly);
    });

    it("sets breakevenVs60Age to null at age 60 and populates it for later ages", () => {
      // Arrange
      const earningsByYear = generateDefaultCareerEarnings({
        birthYear: 1985,
        workStartAge: 18,
        stopWorkingAge: 65,
        annualEarnings: CPP_2026_YMPE,
      });

      // Act
      const comparison = compareCppStartAges({
        birthYear: 1985,
        childRearingYears: 0,
        earningsBasis: "todays_dollars",
        earningsByYear,
      });

      // Assert
      expect(comparison[0].breakevenVs60Age).toBeNull();
      expect(comparison[5].breakevenVs60Age).not.toBeNull();
    });

    it("sets breakevenVs65Age to null through age 65 and populates it at age 70", () => {
      // Arrange
      const earningsByYear = generateDefaultCareerEarnings({
        birthYear: 1985,
        workStartAge: 18,
        stopWorkingAge: 65,
        annualEarnings: CPP_2026_YMPE,
      });

      // Act
      const comparison = compareCppStartAges({
        birthYear: 1985,
        childRearingYears: 0,
        earningsBasis: "todays_dollars",
        earningsByYear,
      });

      // Assert
      expect(comparison[5].breakevenVs65Age).toBeNull();
      expect(comparison[10].breakevenVs65Age).not.toBeNull();
    });
  });
});
