ALTER TABLE "AlertState"
  ADD COLUMN "lastForecastGapOn" DATE,
  ADD COLUMN "lastForecastGapKobo" INTEGER,
  ADD COLUMN "lastForecastShortfallAlertAt" TIMESTAMP(3),
  ADD COLUMN "lastForecastRecoveryAlertAt" TIMESTAMP(3);

CREATE TABLE "PlanPaymentMatch" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "transactionId" TEXT NOT NULL REFERENCES "Transaction"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "planEntryId" TEXT NOT NULL REFERENCES "PlanEntry"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "occurrenceOn" DATE NOT NULL,
    "source" TEXT NOT NULL CHECK ("source" IN ('auto', 'manual')),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "PlanPaymentMatch_transactionId_key" ON "PlanPaymentMatch"("transactionId");
CREATE UNIQUE INDEX "PlanPaymentMatch_planEntryId_occurrenceOn_key" ON "PlanPaymentMatch"("planEntryId", "occurrenceOn");
CREATE INDEX "PlanPaymentMatch_userId_idx" ON "PlanPaymentMatch"("userId");

CREATE TABLE "PlanMatchSkip" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "transactionId" TEXT NOT NULL REFERENCES "Transaction"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "planEntryId" TEXT NOT NULL REFERENCES "PlanEntry"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "occurrenceOn" DATE NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "PlanMatchSkip_userId_transactionId_planEntryId_occurrenceOn_key" ON "PlanMatchSkip"("userId", "transactionId", "planEntryId", "occurrenceOn");
CREATE INDEX "PlanMatchSkip_userId_idx" ON "PlanMatchSkip"("userId");
