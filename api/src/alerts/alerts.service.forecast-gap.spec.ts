import { AlertsService } from './alerts.service';

describe('AlertsService forecast shortfall and recovery', () => {
  const now = new Date('2027-02-01T12:00:00.000Z');
  let prisma: {
    alertPreference: { findUnique: jest.Mock };
    alertState: { findUnique: jest.Mock; upsert: jest.Mock };
  };
  let notifications: { publishReadinessAlert: jest.Mock };
  let dashboard: { getStability: jest.Mock };
  let planCash: { snapshot: jest.Mock };
  let service: AlertsService;

  const snapshot = {
    ok: true as const,
    balanceIssues: [],
    goal: {
      id: 'goal_1',
      name: 'School fees',
      amountTotalKobo: 9_000_000,
      dueDate: '2027-02-08T00:00:00.000Z',
    },
    metrics: {
      remainingObligationKobo: 9_000_000,
      estimatedBalanceKobo: 24_000_000,
      goalSavedKobo: 0,
      status: 'stable',
      stabilityScore: 80,
      readinessPct: 100,
      paceRequiredMonthlyKobo: 0,
    },
  };

  beforeEach(() => {
    prisma = {
      alertPreference: { findUnique: jest.fn() },
      alertState: { findUnique: jest.fn(), upsert: jest.fn() },
    };
    notifications = {
      publishReadinessAlert: jest.fn().mockResolvedValue(true),
    };
    dashboard = { getStability: jest.fn().mockResolvedValue(snapshot) };
    planCash = { snapshot: jest.fn() };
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
    prisma.alertState.upsert.mockResolvedValue({});
  });

  it('alerts when a projected gap appears and again when it clears', async () => {
    prisma.alertState.findUnique.mockResolvedValue(null);
    planCash.snapshot.mockResolvedValue({
      horizonEnd: '2027-05-02',
      unmatchedOccurrences: [
        {
          entryId: 'loan',
          kind: 'repayment',
          name: 'Loan',
          amountKobo: 20_000_000,
          date: '2027-02-16',
          occurrenceOn: '2027-02-16',
          overdue: false,
        },
      ],
    });

    await service.evaluateUser('user_1', now);
    expect(notifications.publishReadinessAlert).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'forecast.shortfall' }),
    );

    notifications.publishReadinessAlert.mockClear();
    prisma.alertState.findUnique.mockResolvedValue({
      lastForecastGapKobo: 5_000_000,
      lastForecastShortfallAlertAt: now,
      lastForecastRecoveryAlertAt: null,
      lastNotifiedStatus: 'stable',
      lastNotifiedScore: 80,
    });
    planCash.snapshot.mockResolvedValue({
      horizonEnd: '2027-05-02',
      unmatchedOccurrences: [],
    });
    await service.evaluateUser('user_1', now);
    expect(notifications.publishReadinessAlert).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'forecast.recovery' }),
    );
  });
});
