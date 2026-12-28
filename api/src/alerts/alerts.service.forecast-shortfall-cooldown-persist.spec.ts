import { AlertsService } from './alerts.service';

describe('AlertsService forecast shortfall cooldown persistence', () => {
  const now = new Date('2027-02-01T12:00:00.000Z');
  const afterCooldown = new Date('2027-02-02T02:00:00.000Z');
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

  const gapSnapshot = {
    horizonEnd: '2027-05-02',
    unmatchedOccurrences: [
      {
        entryId: 'loan',
        kind: 'repayment' as const,
        name: 'Loan',
        amountKobo: 20_000_000,
        date: '2027-02-16',
        occurrenceOn: '2027-02-16',
        overdue: false,
      },
    ],
  };

  const recoveredState = {
    lastForecastGapKobo: 0,
    lastForecastShortfallAlertAt: new Date('2027-02-01T01:00:00.000Z'),
    lastForecastRecoveryAlertAt: new Date('2027-02-01T02:00:00.000Z'),
    lastNotifiedStatus: 'stable',
    lastNotifiedScore: 80,
  };

  const upsertUpdate = () => {
    const calls = prisma.alertState.upsert.mock.calls as Array<
      [
        {
          update: {
            lastForecastGapKobo?: number | null;
            lastForecastGapOn?: Date | null;
            lastForecastShortfallAlertAt?: Date;
            lastForecastRecoveryAlertAt?: Date;
          };
        },
      ]
    >;
    return calls[0]?.[0].update;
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
    planCash = { snapshot: jest.fn().mockResolvedValue(gapSnapshot) };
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

  it('does not persist a suppressed reappearance so a later tick can still alert', async () => {
    prisma.alertState.findUnique.mockResolvedValue(recoveredState);

    await service.evaluateUser('user_1', now);
    expect(notifications.publishReadinessAlert).not.toHaveBeenCalled();
    expect(upsertUpdate()?.lastForecastGapKobo).toBeUndefined();
    expect(upsertUpdate()?.lastForecastGapOn).toBeUndefined();
    expect(upsertUpdate()?.lastForecastShortfallAlertAt).toBeUndefined();

    notifications.publishReadinessAlert.mockClear();
    prisma.alertState.upsert.mockClear();
    prisma.alertState.findUnique.mockResolvedValue(recoveredState);
    await service.evaluateUser('user_1', afterCooldown);

    expect(notifications.publishReadinessAlert).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'forecast.shortfall' }),
    );
    expect(upsertUpdate()?.lastForecastGapKobo).toBeGreaterThan(0);
    expect(upsertUpdate()?.lastForecastShortfallAlertAt).toEqual(afterCooldown);
  });

  it('does not send recovery when a suppressed reappearance clears before cooldown ends', async () => {
    prisma.alertState.findUnique.mockResolvedValue(recoveredState);
    await service.evaluateUser('user_1', now);
    expect(notifications.publishReadinessAlert).not.toHaveBeenCalled();
    expect(upsertUpdate()?.lastForecastGapKobo).toBeUndefined();

    notifications.publishReadinessAlert.mockClear();
    prisma.alertState.upsert.mockClear();
    prisma.alertState.findUnique.mockResolvedValue(recoveredState);
    planCash.snapshot.mockResolvedValue({
      horizonEnd: '2027-05-02',
      unmatchedOccurrences: [],
    });
    await service.evaluateUser('user_1', new Date('2027-02-01T13:00:00.000Z'));

    expect(notifications.publishReadinessAlert).not.toHaveBeenCalled();
    expect(upsertUpdate()?.lastForecastRecoveryAlertAt).toBeUndefined();
  });
});
