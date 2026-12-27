-- CreateTable
CREATE TABLE "PublicHiveShare" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "accountId" TEXT NOT NULL,
    "tokenHash" BLOB NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "PublicHiveShare_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "PublicHiveShare_accountId_key" ON "PublicHiveShare"("accountId");

-- CreateIndex
CREATE UNIQUE INDEX "PublicHiveShare_tokenHash_key" ON "PublicHiveShare"("tokenHash");

-- CreateIndex
CREATE INDEX "PublicHiveShare_tokenHash_idx" ON "PublicHiveShare"("tokenHash");
