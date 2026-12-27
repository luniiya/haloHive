-- AlterTable
ALTER TABLE `Account` ADD COLUMN `email` VARCHAR(191) NULL;

-- CreateIndex
CREATE UNIQUE INDEX `Account_email_key` ON `Account`(`email`);
