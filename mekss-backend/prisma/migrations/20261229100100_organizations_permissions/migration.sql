-- CreateEnum
CREATE TYPE "GuildPosition" AS ENUM ('PRESIDENT', 'SECRETARY', 'BOARD_MEMBER', 'INSPECTOR', 'STAFF', 'SERVICE_COMPANY_OFFICER');

-- CreateEnum
CREATE TYPE "OfficerPosition" AS ENUM ('CEO', 'CHAIRMAN', 'VICE_CHAIRMAN', 'BOARD_MEMBER', 'ALTERNATE_FIRST', 'ALTERNATE_SECOND', 'INSPECTOR_MAIN', 'INSPECTOR_ALTERNATE');

-- AlterTable
ALTER TABLE "Message" ADD COLUMN     "addressee" TEXT;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "contactPhone" TEXT,
ADD COLUMN     "deletedAt" TIMESTAMP(3),
ADD COLUMN     "guildPosition" "GuildPosition";

-- CreateTable
CREATE TABLE "OrganizationProfile" (
    "orgKey" TEXT NOT NULL,
    "newspaperName" TEXT,
    "fiscalYear" TEXT,
    "budgetAmount" DECIMAL(20,0),
    "budgetFileId" TEXT,
    "electionNoticeFileIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "updatedById" TEXT,

    CONSTRAINT "OrganizationProfile_pkey" PRIMARY KEY ("orgKey")
);

-- CreateTable
CREATE TABLE "OrganizationOfficer" (
    "id" TEXT NOT NULL,
    "orgKey" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "nationalId" TEXT NOT NULL,
    "mobile" TEXT NOT NULL,
    "position" "OfficerPosition" NOT NULL,
    "termStart" TIMESTAMP(3) NOT NULL,
    "termEnd" TIMESTAMP(3) NOT NULL,
    "userId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OrganizationOfficer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PermissionOverride" (
    "subjectType" TEXT NOT NULL,
    "subjectId" TEXT NOT NULL,
    "permission" TEXT NOT NULL,
    "allowed" BOOLEAN NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "updatedById" TEXT,

    CONSTRAINT "PermissionOverride_pkey" PRIMARY KEY ("subjectType","subjectId","permission")
);

-- CreateIndex
CREATE INDEX "OrganizationOfficer_orgKey_position_idx" ON "OrganizationOfficer"("orgKey", "position");

-- CreateIndex
CREATE INDEX "OrganizationOfficer_userId_idx" ON "OrganizationOfficer"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "OrganizationOfficer_orgKey_nationalId_position_key" ON "OrganizationOfficer"("orgKey", "nationalId", "position");

