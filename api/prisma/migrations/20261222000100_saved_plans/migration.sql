CREATE TYPE "PlanEntryKind" AS ENUM ('income', 'essential', 'repayment', 'goal');
CREATE TYPE "PlanCadence" AS ENUM ('one_off', 'biweekly', 'monthly');

CREATE TABLE "Plan" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "currency" TEXT NOT NULL DEFAULT 'NGN' CHECK ("currency" = 'NGN'),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE UNIQUE INDEX "Plan_userId_key" ON "Plan"("userId");

CREATE TABLE "PlanEntry" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "planId" TEXT NOT NULL REFERENCES "Plan"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "kind" "PlanEntryKind" NOT NULL,
    "name" TEXT NOT NULL,
    "amountKobo" BIGINT NOT NULL CHECK ("amountKobo" > 0),
    "startsOn" DATE NOT NULL,
    "dueOn" DATE NOT NULL,
    "cadence" "PlanCadence" NOT NULL,
    "endsOn" DATE,
    "goalId" TEXT REFERENCES "Goal"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CHECK ("endsOn" IS NULL OR "endsOn" >= "startsOn")
);
CREATE INDEX "PlanEntry_userId_idx" ON "PlanEntry"("userId");
CREATE INDEX "PlanEntry_planId_idx" ON "PlanEntry"("planId");
CREATE INDEX "PlanEntry_goalId_idx" ON "PlanEntry"("goalId");
