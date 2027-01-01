import type {
  FireCustomPensionItem,
  FireEmploymentIncomeItem,
  FireIncomeWorksheet,
  FireLifeEvent,
  FirePensionPlan,
  FirePerson,
  FireWindfallIncomeItem,
} from "../types/fire";

export interface IncomeWorksheetSummary {
  primaryPerson: FirePerson | null;
  primaryAge: number;
  spousePerson: FirePerson | null;
  spouseAge: number | null;
  childrenCount: number;
  adultCount: number;
  activeEmploymentTotal: number;
  weightedEmploymentGrowthPct: number;
  activeEmploymentCount: number;
  employment5YrTotal: number;
  activeCppTotal: number;
  activeOasTotal: number;
  activeOtherPensionTotal: number;
  combinedPensionTotal: number;
  earliestPensionAge: number | null;
  windfallCount: number;
  windfallTotal: number;
  activeWindfallCurrentYearTotal: number;
}

export function calculateAgeFromBirthYear(
  birthYear: number,
  currentYear = new Date().getFullYear(),
): number {
  if (!Number.isFinite(birthYear)) return 0;
  return Math.max(0, currentYear - Math.round(birthYear));
}

export function formatYearForAge(birthYear: number, age: number): number {
  return Math.round(birthYear) + Math.round(age);
}

export type IncomeDrilldownCategory =
  | "total"
  | "employment"
  | "pensions"
  | "cpp"
  | "oas"
  | "otherPension"
  | "windfall";

export function getPersonRoleLabel(
  role: FirePerson["role"],
  name?: string,
): string {
  const trimmed = name?.trim();
  if (trimmed) return trimmed;
  if (role === "primary") return "Primary Planner";
  if (role === "spouse") return "Spouse / Partner";
  return "Child";
}

export function getPrimaryPerson(people: FirePerson[]): FirePerson | null {
  return people.find((p) => p.role === "primary") ?? people[0] ?? null;
}

export function getAdultPeople(people: FirePerson[]): FirePerson[] {
  return people.filter((p) => p.role === "primary" || p.role === "spouse");
}

export function ensureAdultPensions(
  worksheet: FireIncomeWorksheet,
): FirePensionPlan[] {
  const adults = getAdultPeople(worksheet.people);
  const byPersonId = new Map<string, FirePensionPlan>();
  for (const plan of worksheet.pensions) {
    if (!byPersonId.has(plan.personId)) {
      byPersonId.set(plan.personId, plan);
    }
  }

  return adults.map((person) => {
    const existing = byPersonId.get(person.id);
    if (existing) return existing;
    return {
      id: `pension_${person.id}`,
      personId: person.id,
      cppAnnualAmount: 0,
      cppStartAge: 65,
      oasAnnualAmount: 0,
      oasStartAge: 65,
    };
  });
}

function summarizeEmploymentStreams(
  employmentItems: FireIncomeWorksheet["employmentItems"],
  currentYear: number,
) {
  let activeEmploymentTotal = 0;
  let weightedGrowthNumerator = 0;
  let activeEmploymentCount = 0;
  let employment5YrTotal = 0;

  for (const item of employmentItems) {
    if (item.startYear != null && currentYear < item.startYear) continue;
    if (item.endYear != null && currentYear > item.endYear) continue;
    const amt = Math.max(0, item.annualAmount);
    const growth = Number.isFinite(item.annualGrowthPct)
      ? item.annualGrowthPct
      : 0;
    activeEmploymentCount += 1;
    activeEmploymentTotal += amt;
    weightedGrowthNumerator += amt * growth;
    const endsBeforeFiveYears =
      item.endYear != null && currentYear + 5 > item.endYear;
    if (!endsBeforeFiveYears) {
      employment5YrTotal += amt * (1 + growth / 100) ** 5;
    }
  }

  const weightedEmploymentGrowthPct =
    activeEmploymentTotal > 0
      ? Number((weightedGrowthNumerator / activeEmploymentTotal).toFixed(2))
      : 0;

  return {
    activeEmploymentTotal,
    weightedEmploymentGrowthPct,
    activeEmploymentCount,
    employment5YrTotal,
  };
}

function minAge(current: number | null, candidate: number): number {
  return current === null ? candidate : Math.min(current, candidate);
}

function summarizeWorksheetPensions(
  worksheet: FireIncomeWorksheet,
  adultIds: Set<string>,
) {
  const alignedPensions = ensureAdultPensions(worksheet);
  let activeCppTotal = 0;
  let activeOasTotal = 0;
  let activeOtherPensionTotal = 0;
  let earliestPensionAge: number | null = null;

  for (const plan of alignedPensions) {
    if (!adultIds.has(plan.personId)) continue;
    const cpp = Math.max(0, plan.cppAnnualAmount);
    const oas = Math.max(0, plan.oasAnnualAmount);
    activeCppTotal += cpp;
    activeOasTotal += oas;
    if (cpp > 0)
      earliestPensionAge = minAge(earliestPensionAge, plan.cppStartAge);
    if (oas > 0)
      earliestPensionAge = minAge(earliestPensionAge, plan.oasStartAge);
  }

  for (const item of worksheet.customPensions ?? []) {
    if (item.personId && !adultIds.has(item.personId)) continue;
    const amt = Math.max(0, item.annualAmount);
    if (amt <= 0) continue;
    activeOtherPensionTotal += amt;
    earliestPensionAge = minAge(earliestPensionAge, item.startAge);
  }

  return {
    activeCppTotal,
    activeOasTotal,
    activeOtherPensionTotal,
    earliestPensionAge,
  };
}

function summarizeWorksheetWindfalls(
  windfallItems: NonNullable<FireIncomeWorksheet["windfallItems"]>,
  currentYear: number,
) {
  let windfallCount = 0;
  let windfallTotal = 0;
  let activeWindfallCurrentYearTotal = 0;

  for (const wf of windfallItems) {
    const amt = Math.max(0, wf.amount);
    if (amt <= 0) continue;
    windfallCount += 1;
    windfallTotal += amt;
    if (Math.round(wf.year) === currentYear) {
      activeWindfallCurrentYearTotal += amt;
    }
  }

  return { windfallCount, windfallTotal, activeWindfallCurrentYearTotal };
}

export function summarizeIncomeWorksheet(
  worksheet: FireIncomeWorksheet,
  currentYear = new Date().getFullYear(),
): IncomeWorksheetSummary {
  const primaryPerson = getPrimaryPerson(worksheet.people);
  const primaryAge = primaryPerson
    ? calculateAgeFromBirthYear(primaryPerson.birthYear, currentYear)
    : 35;
  const spousePerson =
    worksheet.people.find((p) => p.role === "spouse") ?? null;
  const spouseAge = spousePerson
    ? calculateAgeFromBirthYear(spousePerson.birthYear, currentYear)
    : null;
  const childrenCount = worksheet.people.filter(
    (p) => p.role === "child",
  ).length;
  const adults = getAdultPeople(worksheet.people);

  const emp = summarizeEmploymentStreams(
    worksheet.employmentItems,
    currentYear,
  );
  const pen = summarizeWorksheetPensions(
    worksheet,
    new Set(adults.map((a) => a.id)),
  );
  const wf = summarizeWorksheetWindfalls(
    worksheet.windfallItems ?? [],
    currentYear,
  );

  return {
    primaryPerson,
    primaryAge,
    spousePerson,
    spouseAge,
    childrenCount,
    adultCount: adults.length,
    ...emp,
    ...pen,
    combinedPensionTotal:
      pen.activeCppTotal + pen.activeOasTotal + pen.activeOtherPensionTotal,
    ...wf,
  };
}

function appendGovPensionEventsForPlan(
  events: FireLifeEvent[],
  plan: FirePensionPlan,
  person: FirePerson,
  primaryBirthYear: number,
): void {
  const ageOffset = person.birthYear - primaryBirthYear;
  const personName = person.name || "Planner";

  if (plan.cppAnnualAmount > 0) {
    events.push({
      id: `evt_pension_cpp_${person.id}`,
      name: `${personName} CPP`,
      type: "income",
      amount: Math.round(plan.cppAnnualAmount),
      startAge: Math.max(1, Math.round(plan.cppStartAge + ageOffset)),
      endAge: null,
      inflationIndexed: true,
    });
  }

  if (plan.oasAnnualAmount > 0) {
    events.push({
      id: `evt_pension_oas_${person.id}`,
      name: `${personName} OAS`,
      type: "income",
      amount: Math.round(plan.oasAnnualAmount),
      startAge: Math.max(1, Math.round(plan.oasStartAge + ageOffset)),
      endAge: null,
      inflationIndexed: true,
    });
  }
}

function buildCustomPensionLifeEvent(
  item: NonNullable<FireIncomeWorksheet["customPensions"]>[number],
  person: FirePerson,
  primaryBirthYear: number,
): FireLifeEvent {
  const ageOffset = person.birthYear - primaryBirthYear;
  const personLabel =
    person.name || (person.role === "primary" ? "Planner" : "Spouse");
  return {
    id: `evt_pension_custom_${item.id}`,
    name: `${personLabel} ${item.name.trim()}`.trim(),
    type: "income",
    amount: Math.round(item.annualAmount),
    startAge: Math.max(1, Math.round(item.startAge + ageOffset)),
    endAge:
      item.endAge != null && Number.isFinite(item.endAge)
        ? Math.max(1, Math.round(item.endAge + ageOffset))
        : null,
    inflationIndexed: item.inflationIndexed,
  };
}

export function buildPensionLifeEventsFromWorksheet(
  worksheet: FireIncomeWorksheet,
  fallbackPrimaryAge = 35,
  currentYear = new Date().getFullYear(),
): FireLifeEvent[] {
  const adults = getAdultPeople(worksheet.people);
  const primary = getPrimaryPerson(worksheet.people);
  const primaryBirthYear =
    primary?.birthYear ?? currentYear - fallbackPrimaryAge;
  const adultMap = new Map(adults.map((a) => [a.id, a]));
  const events: FireLifeEvent[] = [];

  for (const plan of ensureAdultPensions(worksheet)) {
    const person = adultMap.get(plan.personId);
    if (person) {
      appendGovPensionEventsForPlan(events, plan, person, primaryBirthYear);
    }
  }

  for (const item of worksheet.customPensions ?? []) {
    if (item.annualAmount <= 0) continue;
    const person = adultMap.get(item.personId);
    if (person) {
      events.push(buildCustomPensionLifeEvent(item, person, primaryBirthYear));
    }
  }

  return events;
}

export function buildWindfallLifeEventsFromWorksheet(
  worksheet: FireIncomeWorksheet,
  fallbackPrimaryAge = 35,
  currentYear = new Date().getFullYear(),
): FireLifeEvent[] {
  const primary = getPrimaryPerson(worksheet.people);
  const primaryBirthYear =
    primary?.birthYear ?? currentYear - fallbackPrimaryAge;
  const peopleById = new Map(worksheet.people.map((p) => [p.id, p]));
  const events: FireLifeEvent[] = [];

  for (const wf of worksheet.windfallItems ?? []) {
    const amount = Math.max(0, Math.round(wf.amount));
    if (amount <= 0) continue;
    const targetAge = Math.max(
      1,
      Math.round(wf.year) - Math.round(primaryBirthYear),
    );
    const person = wf.personId ? peopleById.get(wf.personId) : null;
    const personPrefix = person?.name.trim() ? `${person.name.trim()} ` : "";
    events.push({
      id: `evt_windfall_${wf.id}`,
      name: `${personPrefix}${wf.name.trim() || "Windfall"}`.trim(),
      type: "income",
      amount,
      startAge: targetAge,
      endAge: targetAge,
      inflationIndexed: wf.inflationIndexed,
    });
  }

  return events;
}

export interface IncomeTimelineItem {
  id?: string;
  personId?: string;
  name: string;
  category: "employment" | "cpp" | "oas" | "otherPension" | "windfall";
  amount: number;
}

export interface AnnualIncomeTimelinePoint {
  year: number;
  primaryAge: number;
  employmentTotal: number;
  cppTotal: number;
  oasTotal: number;
  otherPensionTotal: number;
  windfallTotal: number;
  totalIncome: number;
  items: IncomeTimelineItem[];
}

export interface AnnualIncomeTimelineOptions {
  currentAge: number;
  inflationRatePct: number;
  retirementAge?: number;
}

function resolvePersonDisplayName(person: FirePerson): string {
  const trimmed = person.name.trim();
  if (trimmed) return trimmed;
  return person.role === "primary" ? "Primary Planner" : "Spouse";
}

function computeEmploymentYearRealAmount(
  item: FireIncomeWorksheet["employmentItems"][number],
  year: number,
  yearIndex: number,
  primaryAge: number,
  inflationFactor: number,
  retirementAge: number | undefined,
): number {
  if (item.annualAmount <= 0) return 0;
  if (item.startYear != null && year < item.startYear) return 0;
  if (item.endYear != null && year > item.endYear) return 0;
  const retired = retirementAge != null && primaryAge >= retirementAge;
  if (retired && !item.continueInRetirement) return 0;

  const growthRate = Number.isFinite(item.annualGrowthPct)
    ? item.annualGrowthPct / 100
    : 0;
  const grownAmount = item.annualAmount * (1 + growthRate) ** yearIndex;
  return item.inflationIndexed !== false
    ? grownAmount
    : grownAmount / inflationFactor;
}

function collectEmploymentForYear(
  employmentItems: FireIncomeWorksheet["employmentItems"],
  year: number,
  yearIndex: number,
  primaryAge: number,
  inflationFactor: number,
  retirementAge: number | undefined,
  items: IncomeTimelineItem[],
): number {
  let employmentTotal = 0;

  for (const item of employmentItems) {
    const realAmount = computeEmploymentYearRealAmount(
      item,
      year,
      yearIndex,
      primaryAge,
      inflationFactor,
      retirementAge,
    );
    if (realAmount <= 0) continue;
    employmentTotal += realAmount;
    items.push({
      id: item.id,
      personId: item.personId ?? undefined,
      name: item.label.trim() || "Employment",
      category: "employment",
      amount: realAmount,
    });
  }

  return employmentTotal;
}

function collectGovPensionsForYear(
  alignedPensions: FirePensionPlan[],
  adultMap: Map<string, FirePerson>,
  year: number,
  items: IncomeTimelineItem[],
): { cppTotal: number; oasTotal: number } {
  let cppTotal = 0;
  let oasTotal = 0;

  for (const plan of alignedPensions) {
    const person = adultMap.get(plan.personId);
    if (!person) continue;
    const personAge = year - Math.round(person.birthYear);
    const displayName = resolvePersonDisplayName(person);

    if (plan.cppAnnualAmount > 0 && personAge >= plan.cppStartAge) {
      const amt = Math.max(0, plan.cppAnnualAmount);
      cppTotal += amt;
      items.push({
        personId: person.id,
        name: `${displayName} CPP`,
        category: "cpp",
        amount: amt,
      });
    }
    if (plan.oasAnnualAmount > 0 && personAge >= plan.oasStartAge) {
      const amt = Math.max(0, plan.oasAnnualAmount);
      oasTotal += amt;
      items.push({
        personId: person.id,
        name: `${displayName} OAS`,
        category: "oas",
        amount: amt,
      });
    }
  }

  return { cppTotal, oasTotal };
}

function collectCustomPensionsForYear(
  customPensions: NonNullable<FireIncomeWorksheet["customPensions"]>,
  adultMap: Map<string, FirePerson>,
  year: number,
  inflationFactor: number,
  items: IncomeTimelineItem[],
): number {
  let otherPensionTotal = 0;

  for (const cp of customPensions) {
    if (cp.annualAmount <= 0) continue;
    const person = adultMap.get(cp.personId);
    if (!person) continue;
    const personAge = year - Math.round(person.birthYear);
    if (personAge < cp.startAge) continue;
    if (cp.endAge != null && personAge > cp.endAge) continue;
    const baseAmt = Math.max(0, cp.annualAmount);
    const realAmount = cp.inflationIndexed
      ? baseAmt
      : baseAmt / inflationFactor;
    if (realAmount <= 0) continue;
    otherPensionTotal += realAmount;
    items.push({
      id: cp.id,
      personId: person.id,
      name: `${resolvePersonDisplayName(person)} ${cp.name.trim() || "Pension"}`.trim(),
      category: "otherPension",
      amount: realAmount,
    });
  }

  return otherPensionTotal;
}

function collectWindfallsForYear(
  windfallItems: NonNullable<FireIncomeWorksheet["windfallItems"]>,
  peopleById: Map<string, FirePerson>,
  year: number,
  inflationFactor: number,
  items: IncomeTimelineItem[],
): number {
  let windfallTotal = 0;

  for (const wf of windfallItems) {
    if (wf.amount <= 0 || Math.round(wf.year) !== year) continue;
    const baseAmt = Math.max(0, wf.amount);
    const realAmount = wf.inflationIndexed
      ? baseAmt
      : baseAmt / inflationFactor;
    if (realAmount <= 0) continue;
    const person = wf.personId ? peopleById.get(wf.personId) : null;
    const personPrefix = person?.name.trim() ? `${person.name.trim()} ` : "";
    windfallTotal += realAmount;
    items.push({
      id: wf.id,
      personId: wf.personId ?? undefined,
      name: `${personPrefix}${wf.name.trim() || "Windfall"}`.trim(),
      category: "windfall",
      amount: realAmount,
    });
  }

  return windfallTotal;
}

export function buildAnnualIncomeTimeline(
  worksheet: FireIncomeWorksheet,
  startYear: number,
  horizonYears: number,
  options: AnnualIncomeTimelineOptions,
): AnnualIncomeTimelinePoint[] {
  const safeHorizon = Math.max(1, Math.round(horizonYears));
  const currentAge = Math.max(1, Math.round(options.currentAge));
  const inflationRate =
    Math.max(
      -2,
      Number.isFinite(options.inflationRatePct) ? options.inflationRatePct : 0,
    ) / 100;

  const adultMap = new Map(
    getAdultPeople(worksheet.people).map((a) => [a.id, a]),
  );
  const peopleById = new Map(worksheet.people.map((p) => [p.id, p]));
  const alignedPensions = ensureAdultPensions(worksheet);
  const customPensions = worksheet.customPensions ?? [];
  const windfallItems = worksheet.windfallItems ?? [];
  const points: AnnualIncomeTimelinePoint[] = [];

  for (let yearIndex = 0; yearIndex < safeHorizon; yearIndex += 1) {
    const year = startYear + yearIndex;
    const primaryAge = currentAge + yearIndex;
    const inflationFactor = (1 + inflationRate) ** yearIndex;
    const items: IncomeTimelineItem[] = [];

    const employmentTotal = collectEmploymentForYear(
      worksheet.employmentItems,
      year,
      yearIndex,
      primaryAge,
      inflationFactor,
      options.retirementAge,
      items,
    );
    const { cppTotal, oasTotal } = collectGovPensionsForYear(
      alignedPensions,
      adultMap,
      year,
      items,
    );
    const otherPensionTotal = collectCustomPensionsForYear(
      customPensions,
      adultMap,
      year,
      inflationFactor,
      items,
    );
    const windfallTotal = collectWindfallsForYear(
      windfallItems,
      peopleById,
      year,
      inflationFactor,
      items,
    );

    items.sort((a, b) => b.amount - a.amount);

    points.push({
      year,
      primaryAge,
      employmentTotal,
      cppTotal,
      oasTotal,
      otherPensionTotal,
      windfallTotal,
      totalIncome:
        employmentTotal +
        cppTotal +
        oasTotal +
        otherPensionTotal +
        windfallTotal,
      items,
    });
  }

  return points;
}

export function removePersonFromIncomeWorksheet(
  prev: FireIncomeWorksheet,
  personId: string,
): FireIncomeWorksheet {
  return {
    ...prev,
    people: prev.people.filter((p) => p.id !== personId),
    pensions: prev.pensions.filter((pen) => pen.personId !== personId),
    customPensions: (prev.customPensions ?? []).filter(
      (cp) => cp.personId !== personId,
    ),
    employmentItems: prev.employmentItems.map((item) =>
      item.personId === personId ? { ...item, personId: null } : item,
    ),
  };
}

export function buildGovPensionPatch(
  type: "cpp" | "oas",
  rawAmount: string,
  rawStartAge: string,
  rawNotes: string,
): Partial<FirePensionPlan> {
  const amount = Math.max(0, Number(rawAmount) || 0);
  const trimmedNotes = rawNotes.trim();
  const parsedAge = Math.round(Number(rawStartAge) || 65);
  if (type === "cpp") {
    return {
      cppAnnualAmount: amount,
      cppStartAge: Math.min(85, Math.max(50, parsedAge)),
      cppNotes: trimmedNotes || undefined,
    };
  }
  return {
    oasAnnualAmount: amount,
    oasStartAge: Math.min(85, Math.max(55, parsedAge)),
    oasNotes: trimmedNotes || undefined,
  };
}

export function parseEmploymentDraft(fields: {
  label: string;
  personId: string;
  amount: string;
  growth: string;
  inflationIndexed: boolean;
  startYear: number | null;
  endYear: number | null;
  continueInRetirement: boolean;
  notes: string;
}): Omit<FireEmploymentIncomeItem, "id"> | null {
  const label = fields.label.trim();
  if (!label) return null;
  const parsedAmount = Number(fields.amount);
  const annualAmount = Number.isFinite(parsedAmount)
    ? Math.max(0, parsedAmount)
    : 0;
  const parsedGrowth = Number(fields.growth);
  const annualGrowthPct = Number.isFinite(parsedGrowth)
    ? Math.min(50, Math.max(-20, parsedGrowth))
    : 0;
  const startYear = fields.startYear;
  const endYear =
    fields.endYear != null && startYear != null && fields.endYear < startYear
      ? startYear
      : fields.endYear;
  return {
    label,
    personId: fields.personId || null,
    annualAmount,
    annualGrowthPct,
    inflationIndexed: fields.inflationIndexed,
    startYear,
    endYear,
    continueInRetirement: fields.continueInRetirement,
    notes: fields.notes.trim(),
  };
}

export function parseCustomPensionDraft(fields: {
  name: string;
  personId: string;
  fallbackPersonId: string;
  amount: string;
  startAge: string;
  endAge: string;
  inflationIndexed: boolean;
  notes: string;
}): Omit<FireCustomPensionItem, "id"> | null {
  const name = fields.name.trim();
  const personId = fields.personId || fields.fallbackPersonId;
  if (!name || !personId) return null;
  const annualAmount = Math.max(0, Number(fields.amount) || 0);
  const startAge = Math.min(
    100,
    Math.max(18, Math.round(Number(fields.startAge) || 65)),
  );
  const trimmedEnd = fields.endAge.trim();
  const parsedEnd = trimmedEnd === "" ? null : Number(trimmedEnd);
  const endAge =
    parsedEnd !== null && Number.isFinite(parsedEnd)
      ? Math.min(120, Math.max(startAge, Math.round(parsedEnd)))
      : null;
  const notes = fields.notes.trim();
  return {
    personId,
    name,
    annualAmount,
    startAge,
    endAge,
    inflationIndexed: fields.inflationIndexed,
    notes: notes || undefined,
  };
}

export function parseWindfallDraft(
  fields: {
    name: string;
    personId: string;
    year: number;
    amount: string;
    inflationIndexed: boolean;
    notes: string;
  },
  currentYear: number,
): Omit<FireWindfallIncomeItem, "id"> | null {
  const name = fields.name.trim();
  if (!name) return null;
  const parsedAmount = Number(fields.amount);
  const amount = Number.isFinite(parsedAmount) ? Math.max(0, parsedAmount) : 0;
  const year = Math.min(
    2200,
    Math.max(1950, Math.round(fields.year || currentYear)),
  );
  const notes = fields.notes.trim();
  return {
    name,
    personId: fields.personId || null,
    year,
    amount,
    inflationIndexed: fields.inflationIndexed,
    notes: notes || undefined,
  };
}
