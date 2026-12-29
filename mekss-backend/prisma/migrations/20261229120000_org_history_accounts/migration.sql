CREATE TYPE "OfficerEndReason" AS ENUM ('TERM_ENDED', 'RESIGNED', 'DISMISSED', 'DECEASED', 'MISTAKE', 'OTHER');
CREATE TYPE "OrganizationDocumentKind" AS ENUM ('ASSEMBLY_NOTICE', 'ASSEMBLY_MINUTES', 'BOARD_MINUTES', 'FINANCIAL_STATEMENT', 'INSPECTOR_REPORT', 'OTHER');

-- A person may hold the same seat again after a re-election, so every term is its own row.
DROP INDEX "OrganizationOfficer_orgKey_nationalId_position_key";

ALTER TABLE "OrganizationOfficer"
  ADD COLUMN "endedAt" TIMESTAMP(3),
  ADD COLUMN "endReason" "OfficerEndReason",
  ADD COLUMN "endNote" TEXT,
  ADD COLUMN "endedByName" TEXT;

CREATE TABLE "OrganizationEvent" (
  "id" TEXT NOT NULL,
  "orgKey" TEXT NOT NULL,
  "type" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "details" JSONB,
  "actorId" TEXT,
  "actorName" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "OrganizationEvent_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "OrganizationEvent_orgKey_createdAt_idx" ON "OrganizationEvent"("orgKey", "createdAt");

CREATE TABLE "OrganizationDocument" (
  "id" TEXT NOT NULL,
  "orgKey" TEXT NOT NULL,
  "kind" "OrganizationDocumentKind" NOT NULL,
  "title" TEXT NOT NULL,
  "fiscalYear" TEXT,
  "fileId" TEXT NOT NULL,
  "uploadedById" TEXT,
  "uploadedByName" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "OrganizationDocument_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "OrganizationDocument_orgKey_createdAt_idx" ON "OrganizationDocument"("orgKey", "createdAt");

CREATE TABLE "ArchiveRecord" (
  "id" TEXT NOT NULL,
  "entity" TEXT NOT NULL,
  "entityId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "parkId" TEXT,
  "summary" JSONB,
  "snapshot" JSONB NOT NULL,
  "deletedById" TEXT,
  "deletedByName" TEXT NOT NULL,
  "deletedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ArchiveRecord_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "ArchiveRecord_entity_deletedAt_idx" ON "ArchiveRecord"("entity", "deletedAt");

-- Seats are now operated through their own accounts, never through somebody's personal one.
UPDATE "OrganizationOfficer" o SET "userId" = NULL
  FROM "User" u WHERE o."userId" = u."id" AND u."role" <> 'COMPANY_OFFICER';
UPDATE "User" SET "contactPhone" = "phoneNumber", "phoneNumber" = 'company-' || "id"
  WHERE "role" = 'COMPANY_OFFICER' AND "phoneNumber" LIKE '09%';
