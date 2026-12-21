CREATE TABLE "CashAccount" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "name" TEXT NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'NGN' CHECK ("currency" = 'NGN'),
    "openingOn" DATE NOT NULL,
    "openingKobo" BIGINT NOT NULL,
    "checkedOn" DATE NOT NULL,
    "closingKobo" BIGINT NOT NULL,
    "coverage" TEXT NOT NULL CHECK ("coverage" IN ('complete', 'incomplete')),
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CHECK ("openingOn" <= "checkedOn")
);
CREATE UNIQUE INDEX "CashAccount_userId_id_key" ON "CashAccount"("userId","id");
CREATE UNIQUE INDEX "CashAccount_userId_name_key" ON "CashAccount"("userId","name");

-- Keep existing entries unassigned until their owner identifies the source.
ALTER TABLE "Transaction" ADD COLUMN "cashAccountId" TEXT,
    ADD COLUMN "transferRef" TEXT,
    ADD COLUMN "distinctPayment" BOOLEAN NOT NULL DEFAULT false,
    ADD CONSTRAINT "Transaction_userId_cashAccountId_fkey"
      FOREIGN KEY ("userId","cashAccountId") REFERENCES "CashAccount"("userId","id")
      ON DELETE RESTRICT ON UPDATE NO ACTION;
CREATE UNIQUE INDEX "Transaction_unassigned_import_key"
    ON "Transaction"("userId","importFingerprint") WHERE "cashAccountId" IS NULL;
CREATE UNIQUE INDEX "Transaction_userId_cashAccountId_importFingerprint_key"
    ON "Transaction"("userId","cashAccountId","importFingerprint");
DROP INDEX "Transaction_userId_importFingerprint_key";
