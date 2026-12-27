-- CreateTable
CREATE TABLE "PublicHiveShare" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "tokenHash" BYTEA NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PublicHiveShare_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PublicHiveShare_accountId_key" ON "PublicHiveShare"("accountId");

-- CreateIndex
CREATE UNIQUE INDEX "PublicHiveShare_tokenHash_key" ON "PublicHiveShare"("tokenHash");

-- CreateIndex
CREATE INDEX "PublicHiveShare_tokenHash_idx" ON "PublicHiveShare"("tokenHash");

-- AddForeignKey
ALTER TABLE "PublicHiveShare" ADD CONSTRAINT "PublicHiveShare_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE CASCADE ON UPDATE CASCADE;
