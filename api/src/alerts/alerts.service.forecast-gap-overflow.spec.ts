import { AlertsService } from './alerts.service';

describe('AlertsService forecast gap larger than a 32-bit int', () => {
  const now = new Date('2027-02-01T12:00:00.000Z');
  const overIntKobo = 2_500_000_000;
  let prisma: {
    alertPreference: { findUnique: jest.Mock };
    alertState: { findUnique: jest.Mock; upsert: jest.Mock };
  };
  let notifications: { publishReadinessAlert: jest.Mock };
  let dashboard: { getStability: jest.Mock };
  let planCash: { snapshot: jest.Mock };
  let service: AlertsService;

  beforeEach(() => {
    prisma = {
      alertPreference: { findUnique: jest.fn() },
      alertState: { findUnique: jest.fn(), upsert: jest.fn() },
    };
    notifications = {
      publishReadinessAlert: jest.fn().mockResolvedValue(true),
    };
    dashboard = {
      getStability: jest.fn().mockResolvedValue({
        ok: true as const,
        balanceIssues: [],
        goal: {
          id: 'goal_1',
          name: 'School fees',
          amountTotalKobo: overIntKobo,
          dueDate: '2027-02-08T00:00:00.000Z',
        },
        metrics: {
          remainingObligationKobo: overIntKobo,
          estimatedBalanceKobo: 0,
          goalSavedKobo: 0,
          status: 'stable',
          stabilityScore: 80,
          readinessPct: 0,
          paceRequiredMonthlyKobo: 0,
        },
      }),
    };
    planCash = {
      snapshot: jest.fn().mockResolvedValue({
        horizonEnd: '2027-05-02',
        unmatchedOccurrences: [],
      }),
    };
    service = new AlertsService(
      prisma as never,
      notifications as never,
      dashboard as never,
      planCash as never,
    );
    prisma.alertPreference.findUnique.mockResolvedValue({
      weeklySummaryEnabled: false,
      riskAlertsEnabled: true,
      timeZone: 'UTC',
      weeklyDay: 1,
      weeklyHourLocal: 9,
      user: { phone: '+2348012345678' },
    });
    prisma.alertState.findUnique.mockResolvedValue(null);
    prisma.alertState.upsert.mockResolvedValue({});
  });

  it('persists a ₦25m shortfall instead of overflowing PostgreSQL integer', async () => {
    await service.evaluateUser('user_1', now);

    expect(notifications.publishReadinessAlert).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'forecast.shortfall' }),
    );
    const upsertCalls = prisma.alertState.upsert.mock.calls as Array<
      [
        {
          create: { lastForecastGapKobo: number | null };
          update: { lastForecastGapKobo: number | null };
        },
      ]
    >;
    expect(upsertCalls[0]?.[0].create.lastForecastGapKobo).toBe(overIntKobo);
    expect(upsertCalls[0]?.[0].update.lastForecastGapKobo).toBe(overIntKobo);
    expect(overIntKobo).toBeGreaterThan(2_147_483_647);
  });

  it('treats a persisted bigint gap as already known', async () => {
    prisma.alertState.findUnique.mockResolvedValue({
      lastForecastGapKobo: BigInt(overIntKobo),
      lastForecastShortfallAlertAt: now,
      lastForecastRecoveryAlertAt: null,
      lastNotifiedStatus: 'stable',
      lastNotifiedScore: 80,
    });

    await service.evaluateUser('user_1', now);

    expect(notifications.publishReadinessAlert).not.toHaveBeenCalled();
  });
});
