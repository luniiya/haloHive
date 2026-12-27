-- AlterTable
ALTER TABLE "Account" ADD COLUMN "email" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "Account_email_key" ON "Account"("email");
