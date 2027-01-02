// Run production snapshot reads against the same delegates asserted by the
// dashboard unit tests. PostgreSQL isolation is exercised in finance e2e.
export function dashboardPrisma<T extends object>(
  delegates: T,
  accounts: object[] = [],
) {
  const db = {
    planEntry: { findMany: jest.fn().mockResolvedValue([]) },
    planPaymentMatch: {
      findMany: jest.fn().mockResolvedValue([]),
      createMany: jest.fn(),
      deleteMany: jest.fn(),
    },
    planMatchSkip: { findMany: jest.fn().mockResolvedValue([]) },
    ...delegates,
    cashAccount: { findMany: jest.fn().mockResolvedValue(accounts) },
  };
  return {
    ...db,
    $transaction: (read: (client: typeof db) => unknown) => read(db),
  };
}
