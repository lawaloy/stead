export type StabilityStatus = 'stable' | 'warning' | 'critical';

export interface StabilityInputs {
  goalTotalKobo: number;
  goalSavedKobo: number;
  dueDate: Date;
  today: Date;
  estimatedBalanceKobo: number;
  monthlyIncomeKobo?: number | null;
}

export interface StabilityOutput {
  daysRemaining: number;
  remainingObligationKobo: number;
  readinessPct: number;
  paceRequiredMonthlyKobo: number;
  safeToSpendKobo: number;
  cashShortfallKobo: number;
  stabilityScore: number;
  status: StabilityStatus;
}

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

const STABLE_THRESHOLD = 70;
const UTC_DAY_MS = 24 * 60 * 60 * 1000;
const utcDay = (date: Date) => Math.floor(date.getTime() / UTC_DAY_MS);

export function computeStability(input: StabilityInputs): StabilityOutput {
  const goalTotal = Math.max(0, input.goalTotalKobo);
  const balance = input.estimatedBalanceKobo;
  // Linked transactions are already part of the balance. An unlinked
  // withdrawal can use up cash that was previously assigned to this goal.
  const saved = clamp(input.goalSavedKobo, 0, Math.max(0, balance));

  // Dates entered in the app are calendar days, including on the due date.
  const daysRemaining = Math.max(
    0,
    utcDay(input.dueDate) - utcDay(input.today),
  );
  const remainingObligationKobo = Math.max(0, goalTotal - saved);

  const readinessRatio = goalTotal > 0 ? clamp(saved / goalTotal, 0, 1) : 0;
  const readinessPct =
    readinessRatio === 1
      ? 100
      : Math.min(99.9, Number((readinessRatio * 100).toFixed(1)));

  const paceRequiredMonthlyKobo =
    daysRemaining > 0
      ? Math.ceil(
          remainingObligationKobo / Math.max(daysRemaining / 30, 1 / 30),
        )
      : remainingObligationKobo;

  // Protect the full target exactly once, regardless of how cash was tagged.
  // Monthly income is a planning input, never cash available to spend.
  const safeToSpendKobo = Math.max(0, balance - goalTotal);
  const cashShortfallKobo = Math.max(0, goalTotal - balance);
  const coverageRatio = goalTotal > 0 ? clamp(balance / goalTotal, 0, 1) : 1;
  const incomeSupportRatio =
    goalTotal > 0 && remainingObligationKobo === 0
      ? 1
      : daysRemaining > 0 &&
          input.monthlyIncomeKobo &&
          paceRequiredMonthlyKobo > 0
        ? clamp(input.monthlyIncomeKobo / paceRequiredMonthlyKobo, 0, 1)
        : 0;
  const bufferRatio =
    goalTotal > 0 ? clamp(safeToSpendKobo / goalTotal, 0, 1) : 1;

  const roundedScore = Math.round(
    readinessRatio * 40 +
      coverageRatio * 30 +
      incomeSupportRatio * 20 +
      bufferRatio * 10,
  );
  // A shortfall on the due date must not round up to a recovery alert.
  const stabilityScore =
    daysRemaining === 0 && cashShortfallKobo > 0
      ? Math.min(roundedScore, STABLE_THRESHOLD - 1)
      : roundedScore;

  const status: StabilityStatus =
    stabilityScore >= STABLE_THRESHOLD
      ? 'stable'
      : stabilityScore >= 40
        ? 'warning'
        : 'critical';

  return {
    daysRemaining,
    remainingObligationKobo,
    readinessPct,
    paceRequiredMonthlyKobo,
    safeToSpendKobo,
    cashShortfallKobo,
    stabilityScore,
    status,
  };
}
