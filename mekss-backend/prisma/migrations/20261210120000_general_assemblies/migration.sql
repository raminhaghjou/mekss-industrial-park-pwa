-- General assemblies of the park service company (سامانه مجامع). Feature-flagged by ASSEMBLIES_ENABLED;
-- the tables are created unconditionally so toggling the flag never needs a schema change.

-- CreateEnum
CREATE TYPE "AssemblyKind" AS ENUM ('ORDINARY', 'EXTRAORDINARY');

-- CreateEnum
CREATE TYPE "AssemblyOrdinaryMode" AS ENUM ('ANNUAL', 'EXTRAORDINARY_SESSION');

-- CreateEnum
CREATE TYPE "AssemblyCall" AS ENUM ('FIRST', 'SECOND');

-- CreateEnum
CREATE TYPE "AssemblyStatus" AS ENUM ('DRAFT', 'ADMISSION', 'IN_SESSION', 'RECESS', 'NO_QUORUM', 'ENDED', 'PUBLISHED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "AssemblyHolding" AS ENUM ('REGULAR', 'AFTER_RECESS');

-- CreateEnum
CREATE TYPE "AssemblySessionStatus" AS ENUM ('ADMISSION', 'OPEN', 'SUSPENDED', 'RECESSED', 'NO_QUORUM', 'ENDED');

-- CreateEnum
CREATE TYPE "AssemblyAttendanceType" AS ENUM ('PRINCIPAL', 'REPRESENTATIVE', 'ATTORNEY');

-- CreateEnum
CREATE TYPE "AssemblyAttendanceStatus" AS ENUM ('AWAITING_MEMBER', 'ADMITTED', 'EXITED', 'REJECTED');

-- CreateEnum
CREATE TYPE "AssemblyObjectionStatus" AS ENUM ('NONE', 'OPEN', 'ACCEPTED', 'DISMISSED');

-- CreateEnum
CREATE TYPE "AssemblyBoardRole" AS ENUM ('CHAIR', 'OBSERVER_1', 'OBSERVER_2', 'SECRETARY');

-- CreateEnum
CREATE TYPE "AssemblyChecklistScope" AS ENUM ('CEREMONY', 'AGENDA');

-- CreateEnum
CREATE TYPE "AssemblyChecklistStatus" AS ENUM ('PENDING', 'DONE', 'DEFICIENT', 'NOT_APPLICABLE');

-- CreateEnum
CREATE TYPE "AssemblyAgendaTopic" AS ENUM ('ELECT_DIRECTORS', 'DISMISS_DIRECTORS', 'ELECT_INSPECTORS', 'DISMISS_INSPECTORS', 'ELECT_AUDITOR', 'DISMISS_AUDITOR', 'FINANCIAL_STATEMENTS', 'BUDGET_APPROVAL', 'BUDGET_ALLOCATION', 'BUDGET_AMENDMENT', 'BOARD_REPORT', 'NEWSPAPER', 'REMUNERATION', 'PROFIT_AND_RESERVE', 'PROGRAMS', 'INFRASTRUCTURE', 'COMMON_PROPERTY_CHANGE', 'REGULATIONS', 'ORDINARY_OTHER', 'ARTICLES_AMENDMENT', 'CAPITAL_CHANGE', 'DISSOLUTION', 'EXTRAORDINARY_OTHER');

-- CreateEnum
CREATE TYPE "AssemblyDecisionMode" AS ENUM ('RESOLUTION', 'ELECTION', 'NO_VOTE');

-- CreateEnum
CREATE TYPE "AssemblyAgendaStatus" AS ENUM ('PENDING', 'UNDER_REVIEW', 'REVIEWED', 'VOTING', 'VOTED', 'REMOVED', 'DEFERRED');

-- CreateEnum
CREATE TYPE "AssemblyAgendaResult" AS ENUM ('APPROVED', 'REJECTED', 'ELECTED', 'UNDECIDED', 'NOTED');

-- CreateEnum
CREATE TYPE "AssemblyRoundStatus" AS ENUM ('OPEN', 'SUSPENDED', 'CLOSED');

-- CreateEnum
CREATE TYPE "AssemblyVoteChoice" AS ENUM ('FOR', 'AGAINST');

-- CreateEnum
CREATE TYPE "AssemblyConnectionStatus" AS ENUM ('CONNECTED', 'CAMERA_OFF', 'DISCONNECTED');

-- CreateEnum
CREATE TYPE "AssemblyDecisionType" AS ENUM ('CONTROLLER', 'RESUME', 'AGENDA_REMOVE', 'RECESS', 'END_SESSION', 'OBJECTION');

-- CreateEnum
CREATE TYPE "AssemblyDecisionStatus" AS ENUM ('PENDING', 'APPLIED', 'REJECTED');

-- CreateEnum
CREATE TYPE "AssemblyMinutesStatus" AS ENUM ('DRAFT', 'BOARD_CONFIRMED', 'SIGNED', 'REGISTERED', 'REGISTRY_REJECTED', 'SUPERSEDED');

-- CreateEnum
CREATE TYPE "AssemblyDocumentKind" AS ENUM ('INVITATION', 'ADVERTISEMENT', 'AUTHORITY', 'AGENDA_ATTACHMENT', 'AUDITOR_REPORT', 'IDENTITY', 'PROXY_LETTER', 'NO_QUORUM_REPORT', 'MINUTES_DRAFT', 'MINUTES_SIGNED', 'REGISTRY_RECEIPT', 'EXTERNAL_APPROVAL', 'OTHER');

-- CreateEnum
CREATE TYPE "AssemblyOtpPurpose" AS ENUM ('PORTAL_LOGIN', 'PROXY_CONFIRM');

-- CreateTable
CREATE TABLE "AssemblyCompanyProfile" (
    "id" TEXT NOT NULL,
    "parkId" TEXT NOT NULL,
    "companyName" TEXT NOT NULL,
    "registrationNumber" TEXT,
    "nationalId" TEXT,
    "noQuorumReportAuthority" TEXT,
    "secondCallAuthority" TEXT,
    "scheduleAuthority" TEXT,
    "rules" JSONB NOT NULL,
    "rulesConfirmedAt" TIMESTAMP(3),
    "rulesConfirmedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "updatedById" TEXT,

    CONSTRAINT "AssemblyCompanyProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AssemblyMember" (
    "id" TEXT NOT NULL,
    "parkId" TEXT NOT NULL,
    "memberCode" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nationalId" TEXT,
    "phoneNumber" TEXT NOT NULL,
    "factoryId" TEXT,
    "userId" TEXT,
    "allocatedArea" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "votingShares" BIGINT NOT NULL DEFAULT 0,
    "baseVotes" BIGINT NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AssemblyMember_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Assembly" (
    "id" TEXT NOT NULL,
    "parkId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "kind" "AssemblyKind" NOT NULL,
    "ordinaryMode" "AssemblyOrdinaryMode",
    "call" "AssemblyCall" NOT NULL,
    "status" "AssemblyStatus" NOT NULL DEFAULT 'DRAFT',
    "fiscalYear" TEXT,
    "firstCallId" TEXT,
    "invitationReference" TEXT NOT NULL,
    "newspaperName" TEXT,
    "adPublishedAt" TIMESTAMP(3),
    "adText" TEXT,
    "scheduledAt" TIMESTAMP(3) NOT NULL,
    "address" TEXT NOT NULL,
    "meetingUrl" TEXT,
    "firstCallResultInAd" BOOLEAN NOT NULL DEFAULT false,
    "invitationAuthorityConfirmedAt" TIMESTAMP(3),
    "invitationAuthorityConfirmedById" TEXT,
    "lockedAt" TIMESTAMP(3),
    "rulesSnapshot" JSONB,
    "noQuorumReport" TEXT,
    "noQuorumReportedAt" TIMESTAMP(3),
    "noQuorumReportedById" TEXT,
    "endedAt" TIMESTAMP(3),
    "publishedAt" TIMESTAMP(3),
    "publishedByPhone" TEXT,
    "cancelledReason" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Assembly_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AssemblyOperator" (
    "assemblyId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "assignedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "assignedById" TEXT NOT NULL,

    CONSTRAINT "AssemblyOperator_pkey" PRIMARY KEY ("assemblyId","userId")
);

-- CreateTable
CREATE TABLE "AssemblySession" (
    "id" TEXT NOT NULL,
    "assemblyId" TEXT NOT NULL,
    "parkId" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL,
    "holding" "AssemblyHolding" NOT NULL DEFAULT 'REGULAR',
    "status" "AssemblySessionStatus" NOT NULL DEFAULT 'ADMISSION',
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "admissionClosedAt" TIMESTAMP(3),
    "totalVotingShares" BIGINT,
    "presentShares" BIGINT,
    "requiredMinShares" BIGINT,
    "quorumMet" BOOLEAN,
    "quorumNote" TEXT,
    "connectionStatus" "AssemblyConnectionStatus" NOT NULL DEFAULT 'CONNECTED',
    "connectionUpdatedAt" TIMESTAMP(3),
    "suspendedAt" TIMESTAMP(3),
    "suspensionReason" TEXT,
    "recessUntil" TIMESTAMP(3),
    "endedAt" TIMESTAMP(3),

    CONSTRAINT "AssemblySession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AssemblyAttendance" (
    "id" TEXT NOT NULL,
    "assemblyId" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "parkId" TEXT NOT NULL,
    "memberId" TEXT NOT NULL,
    "type" "AssemblyAttendanceType" NOT NULL,
    "status" "AssemblyAttendanceStatus" NOT NULL,
    "actorName" TEXT NOT NULL,
    "actorPhone" TEXT NOT NULL,
    "actorNationalId" TEXT,
    "proxyDocNumber" TEXT,
    "proxyDocDate" TIMESTAMP(3),
    "notaryOfficeNumber" TEXT,
    "identityDocumentId" TEXT,
    "proxyDocumentId" TEXT,
    "sharesSnapshot" BIGINT NOT NULL,
    "baseVotesSnapshot" BIGINT NOT NULL,
    "areaSnapshot" DECIMAL(18,2) NOT NULL,
    "memberConfirmedAt" TIMESTAMP(3),
    "detailsConfirmedAt" TIMESTAMP(3),
    "objectionText" TEXT,
    "objectionStatus" "AssemblyObjectionStatus" NOT NULL DEFAULT 'NONE',
    "objectionNote" TEXT,
    "admittedById" TEXT NOT NULL,
    "admittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "exitedAt" TIMESTAMP(3),
    "rejectedReason" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AssemblyAttendance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AssemblyBoardMember" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "parkId" TEXT NOT NULL,
    "role" "AssemblyBoardRole" NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "nationalId" TEXT,
    "attendanceId" TEXT,
    "photoFileId" TEXT,
    "appointedById" TEXT NOT NULL,
    "appointedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "confirmedAt" TIMESTAMP(3),

    CONSTRAINT "AssemblyBoardMember_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AssemblyControllerAssignment" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "parkId" TEXT NOT NULL,
    "boardRole" "AssemblyBoardRole" NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "emergencyStopRole" "AssemblyBoardRole",
    "reason" TEXT NOT NULL,
    "recordedByPhone" TEXT NOT NULL,
    "confirmedByPhone" TEXT NOT NULL,
    "activatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" TIMESTAMP(3),
    "endReason" TEXT,

    CONSTRAINT "AssemblyControllerAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AssemblyAgendaItem" (
    "id" TEXT NOT NULL,
    "assemblyId" TEXT NOT NULL,
    "parkId" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL,
    "topic" "AssemblyAgendaTopic" NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "proposalText" TEXT NOT NULL,
    "decisionMode" "AssemblyDecisionMode" NOT NULL,
    "seats" INTEGER,
    "cumulative" BOOLEAN NOT NULL DEFAULT false,
    "candidates" JSONB,
    "inAdvertisement" BOOLEAN NOT NULL DEFAULT true,
    "boardReport" TEXT,
    "expertReport" TEXT,
    "opinions" TEXT,
    "deliberationSummary" TEXT,
    "reportReadAt" TIMESTAMP(3),
    "validUntil" TIMESTAMP(3),
    "version" INTEGER NOT NULL DEFAULT 1,
    "status" "AssemblyAgendaStatus" NOT NULL DEFAULT 'PENDING',
    "reviewSessionId" TEXT,
    "outcomeReason" TEXT,
    "result" "AssemblyAgendaResult",
    "resultSummary" JSONB,
    "resolutionText" TEXT,
    "followUps" JSONB,
    "history" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AssemblyAgendaItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AssemblyChecklistItem" (
    "id" TEXT NOT NULL,
    "assemblyId" TEXT NOT NULL,
    "parkId" TEXT NOT NULL,
    "scope" "AssemblyChecklistScope" NOT NULL,
    "sessionId" TEXT,
    "agendaItemId" TEXT,
    "key" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "mandatory" BOOLEAN NOT NULL,
    "sequence" INTEGER NOT NULL,
    "status" "AssemblyChecklistStatus" NOT NULL DEFAULT 'PENDING',
    "note" TEXT,
    "documentId" TEXT,
    "recordedByPhone" TEXT,
    "recordedByName" TEXT,
    "recordedAt" TIMESTAMP(3),
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "AssemblyChecklistItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AssemblyConfirmation" (
    "id" TEXT NOT NULL,
    "assemblyId" TEXT NOT NULL,
    "parkId" TEXT NOT NULL,
    "sessionId" TEXT,
    "subject" TEXT NOT NULL,
    "subjectId" TEXT NOT NULL,
    "subjectVersion" INTEGER NOT NULL,
    "boardRole" "AssemblyBoardRole" NOT NULL,
    "actorPhone" TEXT NOT NULL,
    "actorName" TEXT NOT NULL,
    "comment" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AssemblyConfirmation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AssemblyDecision" (
    "id" TEXT NOT NULL,
    "assemblyId" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "parkId" TEXT NOT NULL,
    "type" "AssemblyDecisionType" NOT NULL,
    "payload" JSONB NOT NULL,
    "reason" TEXT NOT NULL,
    "status" "AssemblyDecisionStatus" NOT NULL DEFAULT 'PENDING',
    "recordedByPhone" TEXT NOT NULL,
    "recordedByName" TEXT NOT NULL,
    "recordedByRole" TEXT NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "confirmedByPhone" TEXT,
    "confirmedAt" TIMESTAMP(3),
    "rejectedReason" TEXT,

    CONSTRAINT "AssemblyDecision_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AssemblyVoteRound" (
    "id" TEXT NOT NULL,
    "assemblyId" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "agendaItemId" TEXT NOT NULL,
    "parkId" TEXT NOT NULL,
    "roundNo" INTEGER NOT NULL,
    "status" "AssemblyRoundStatus" NOT NULL DEFAULT 'OPEN',
    "fixedText" TEXT NOT NULL,
    "fixedTextHash" TEXT NOT NULL,
    "ballot" JSONB NOT NULL,
    "eligibleSeats" JSONB NOT NULL,
    "presentVotes" BIGINT NOT NULL,
    "presentPersons" INTEGER NOT NULL,
    "openedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "openedByPhone" TEXT NOT NULL,
    "deadlineAt" TIMESTAMP(3) NOT NULL,
    "suspendedAt" TIMESTAMP(3),
    "closedAt" TIMESTAMP(3),
    "closedByPhone" TEXT,
    "tally" JSONB,
    "resultConfirmedAt" TIMESTAMP(3),

    CONSTRAINT "AssemblyVoteRound_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AssemblyVote" (
    "id" TEXT NOT NULL,
    "roundId" TEXT NOT NULL,
    "attendanceId" TEXT NOT NULL,
    "parkId" TEXT NOT NULL,
    "choice" "AssemblyVoteChoice",
    "candidateIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "reason" TEXT,
    "castByPhone" TEXT NOT NULL,
    "lastRequestId" TEXT NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AssemblyVote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AssemblyMinutes" (
    "id" TEXT NOT NULL,
    "assemblyId" TEXT NOT NULL,
    "parkId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "status" "AssemblyMinutesStatus" NOT NULL DEFAULT 'DRAFT',
    "content" JSONB NOT NULL,
    "contentHash" TEXT NOT NULL,
    "draftFileId" TEXT,
    "signedFileId" TEXT,
    "registryReference" TEXT,
    "registryReceiptFileId" TEXT,
    "registryNote" TEXT,
    "createdByPhone" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "boardConfirmedAt" TIMESTAMP(3),
    "signedAt" TIMESTAMP(3),
    "registryUpdatedAt" TIMESTAMP(3),

    CONSTRAINT "AssemblyMinutes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AssemblyDocument" (
    "id" TEXT NOT NULL,
    "assemblyId" TEXT NOT NULL,
    "parkId" TEXT NOT NULL,
    "agendaItemId" TEXT,
    "kind" "AssemblyDocumentKind" NOT NULL,
    "title" TEXT NOT NULL,
    "fileId" TEXT NOT NULL,
    "restricted" BOOLEAN NOT NULL DEFAULT false,
    "uploadedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AssemblyDocument_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AssemblyEvent" (
    "id" TEXT NOT NULL,
    "assemblyId" TEXT NOT NULL,
    "parkId" TEXT NOT NULL,
    "sessionId" TEXT,
    "type" TEXT NOT NULL,
    "actorPhone" TEXT,
    "actorName" TEXT,
    "actorUserId" TEXT,
    "actorRole" TEXT,
    "before" JSONB,
    "after" JSONB,
    "reason" TEXT,
    "confirmerPhone" TEXT,
    "public" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AssemblyEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AssemblyOtpChallenge" (
    "id" TEXT NOT NULL,
    "phoneNumber" TEXT NOT NULL,
    "purpose" "AssemblyOtpPurpose" NOT NULL,
    "subjectId" TEXT,
    "codeHash" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AssemblyOtpChallenge_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AssemblyPortalSession" (
    "id" TEXT NOT NULL,
    "assemblyId" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),

    CONSTRAINT "AssemblyPortalSession_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AssemblyCompanyProfile_parkId_key" ON "AssemblyCompanyProfile"("parkId");

-- CreateIndex
CREATE UNIQUE INDEX "AssemblyMember_factoryId_key" ON "AssemblyMember"("factoryId");

-- CreateIndex
CREATE INDEX "AssemblyMember_parkId_isActive_idx" ON "AssemblyMember"("parkId", "isActive");

-- CreateIndex
CREATE INDEX "AssemblyMember_userId_idx" ON "AssemblyMember"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "AssemblyMember_parkId_memberCode_key" ON "AssemblyMember"("parkId", "memberCode");

-- CreateIndex
CREATE UNIQUE INDEX "Assembly_firstCallId_key" ON "Assembly"("firstCallId");

-- CreateIndex
CREATE INDEX "Assembly_parkId_status_scheduledAt_idx" ON "Assembly"("parkId", "status", "scheduledAt");

-- CreateIndex
CREATE INDEX "AssemblyOperator_userId_idx" ON "AssemblyOperator"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "AssemblySession_assemblyId_sequence_key" ON "AssemblySession"("assemblyId", "sequence");

-- CreateIndex
CREATE INDEX "AssemblyAttendance_assemblyId_actorPhone_idx" ON "AssemblyAttendance"("assemblyId", "actorPhone");

-- CreateIndex
CREATE INDEX "AssemblyAttendance_sessionId_status_idx" ON "AssemblyAttendance"("sessionId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "AssemblyAttendance_sessionId_memberId_key" ON "AssemblyAttendance"("sessionId", "memberId");

-- CreateIndex
CREATE INDEX "AssemblyBoardMember_sessionId_phone_idx" ON "AssemblyBoardMember"("sessionId", "phone");

-- CreateIndex
CREATE UNIQUE INDEX "AssemblyBoardMember_sessionId_role_key" ON "AssemblyBoardMember"("sessionId", "role");

-- CreateIndex
CREATE INDEX "AssemblyControllerAssignment_sessionId_endedAt_idx" ON "AssemblyControllerAssignment"("sessionId", "endedAt");

-- CreateIndex
CREATE UNIQUE INDEX "AssemblyAgendaItem_assemblyId_sequence_key" ON "AssemblyAgendaItem"("assemblyId", "sequence");

-- CreateIndex
CREATE INDEX "AssemblyChecklistItem_assemblyId_scope_idx" ON "AssemblyChecklistItem"("assemblyId", "scope");

-- CreateIndex
-- Ceremony rows have no agenda item and agenda rows no session: NULLs must not make duplicates distinct.
CREATE UNIQUE INDEX "AssemblyChecklistItem_sessionId_agendaItemId_key_key" ON "AssemblyChecklistItem"("sessionId", "agendaItemId", "key") NULLS NOT DISTINCT;

-- CreateIndex
CREATE INDEX "AssemblyConfirmation_assemblyId_subject_idx" ON "AssemblyConfirmation"("assemblyId", "subject");

-- CreateIndex
CREATE UNIQUE INDEX "AssemblyConfirmation_subject_subjectId_subjectVersion_board_key" ON "AssemblyConfirmation"("subject", "subjectId", "subjectVersion", "boardRole");

-- CreateIndex
CREATE INDEX "AssemblyDecision_sessionId_status_idx" ON "AssemblyDecision"("sessionId", "status");

-- CreateIndex
CREATE INDEX "AssemblyVoteRound_sessionId_status_idx" ON "AssemblyVoteRound"("sessionId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "AssemblyVoteRound_agendaItemId_roundNo_key" ON "AssemblyVoteRound"("agendaItemId", "roundNo");

-- CreateIndex
CREATE UNIQUE INDEX "AssemblyVote_roundId_attendanceId_key" ON "AssemblyVote"("roundId", "attendanceId");

-- CreateIndex
CREATE UNIQUE INDEX "AssemblyMinutes_assemblyId_version_key" ON "AssemblyMinutes"("assemblyId", "version");

-- CreateIndex
CREATE INDEX "AssemblyDocument_assemblyId_kind_idx" ON "AssemblyDocument"("assemblyId", "kind");

-- CreateIndex
CREATE INDEX "AssemblyEvent_assemblyId_createdAt_idx" ON "AssemblyEvent"("assemblyId", "createdAt");

-- CreateIndex
CREATE INDEX "AssemblyOtpChallenge_phoneNumber_purpose_consumedAt_created_idx" ON "AssemblyOtpChallenge"("phoneNumber", "purpose", "consumedAt", "createdAt");

-- CreateIndex
CREATE INDEX "AssemblyOtpChallenge_subjectId_purpose_idx" ON "AssemblyOtpChallenge"("subjectId", "purpose");

-- CreateIndex
CREATE INDEX "AssemblyPortalSession_assemblyId_phone_idx" ON "AssemblyPortalSession"("assemblyId", "phone");

-- AddForeignKey
ALTER TABLE "AssemblyCompanyProfile" ADD CONSTRAINT "AssemblyCompanyProfile_parkId_fkey" FOREIGN KEY ("parkId") REFERENCES "IndustrialPark"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssemblyMember" ADD CONSTRAINT "AssemblyMember_parkId_fkey" FOREIGN KEY ("parkId") REFERENCES "IndustrialPark"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssemblyMember" ADD CONSTRAINT "AssemblyMember_factoryId_fkey" FOREIGN KEY ("factoryId") REFERENCES "Factory"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Assembly" ADD CONSTRAINT "Assembly_parkId_fkey" FOREIGN KEY ("parkId") REFERENCES "IndustrialPark"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Assembly" ADD CONSTRAINT "Assembly_firstCallId_fkey" FOREIGN KEY ("firstCallId") REFERENCES "Assembly"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssemblyOperator" ADD CONSTRAINT "AssemblyOperator_assemblyId_fkey" FOREIGN KEY ("assemblyId") REFERENCES "Assembly"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssemblySession" ADD CONSTRAINT "AssemblySession_assemblyId_fkey" FOREIGN KEY ("assemblyId") REFERENCES "Assembly"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssemblyAttendance" ADD CONSTRAINT "AssemblyAttendance_assemblyId_fkey" FOREIGN KEY ("assemblyId") REFERENCES "Assembly"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssemblyAttendance" ADD CONSTRAINT "AssemblyAttendance_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "AssemblySession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssemblyAttendance" ADD CONSTRAINT "AssemblyAttendance_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "AssemblyMember"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssemblyBoardMember" ADD CONSTRAINT "AssemblyBoardMember_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "AssemblySession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssemblyControllerAssignment" ADD CONSTRAINT "AssemblyControllerAssignment_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "AssemblySession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssemblyAgendaItem" ADD CONSTRAINT "AssemblyAgendaItem_assemblyId_fkey" FOREIGN KEY ("assemblyId") REFERENCES "Assembly"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssemblyChecklistItem" ADD CONSTRAINT "AssemblyChecklistItem_assemblyId_fkey" FOREIGN KEY ("assemblyId") REFERENCES "Assembly"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssemblyChecklistItem" ADD CONSTRAINT "AssemblyChecklistItem_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "AssemblySession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssemblyChecklistItem" ADD CONSTRAINT "AssemblyChecklistItem_agendaItemId_fkey" FOREIGN KEY ("agendaItemId") REFERENCES "AssemblyAgendaItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssemblyConfirmation" ADD CONSTRAINT "AssemblyConfirmation_assemblyId_fkey" FOREIGN KEY ("assemblyId") REFERENCES "Assembly"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssemblyDecision" ADD CONSTRAINT "AssemblyDecision_assemblyId_fkey" FOREIGN KEY ("assemblyId") REFERENCES "Assembly"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssemblyDecision" ADD CONSTRAINT "AssemblyDecision_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "AssemblySession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssemblyVoteRound" ADD CONSTRAINT "AssemblyVoteRound_assemblyId_fkey" FOREIGN KEY ("assemblyId") REFERENCES "Assembly"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssemblyVoteRound" ADD CONSTRAINT "AssemblyVoteRound_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "AssemblySession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssemblyVoteRound" ADD CONSTRAINT "AssemblyVoteRound_agendaItemId_fkey" FOREIGN KEY ("agendaItemId") REFERENCES "AssemblyAgendaItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssemblyVote" ADD CONSTRAINT "AssemblyVote_roundId_fkey" FOREIGN KEY ("roundId") REFERENCES "AssemblyVoteRound"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssemblyVote" ADD CONSTRAINT "AssemblyVote_attendanceId_fkey" FOREIGN KEY ("attendanceId") REFERENCES "AssemblyAttendance"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssemblyMinutes" ADD CONSTRAINT "AssemblyMinutes_assemblyId_fkey" FOREIGN KEY ("assemblyId") REFERENCES "Assembly"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssemblyDocument" ADD CONSTRAINT "AssemblyDocument_assemblyId_fkey" FOREIGN KEY ("assemblyId") REFERENCES "Assembly"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssemblyEvent" ADD CONSTRAINT "AssemblyEvent_assemblyId_fkey" FOREIGN KEY ("assemblyId") REFERENCES "Assembly"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssemblyPortalSession" ADD CONSTRAINT "AssemblyPortalSession_assemblyId_fkey" FOREIGN KEY ("assemblyId") REFERENCES "Assembly"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- ── Invariants the application relies on, enforced by the database as well ──

-- «عادی» carries a mode (annual / held extraordinarily); «فوق‌العاده» never does.
ALTER TABLE "Assembly" ADD CONSTRAINT "Assembly_kind_mode_check"
  CHECK (("kind" = 'ORDINARY' AND "ordinaryMode" IS NOT NULL) OR ("kind" = 'EXTRAORDINARY' AND "ordinaryMode" IS NULL));
-- A second call always points at its first call, and only a second call does.
ALTER TABLE "Assembly" ADD CONSTRAINT "Assembly_call_link_check"
  CHECK (("call" = 'SECOND') = ("firstCallId" IS NOT NULL));

ALTER TABLE "AssemblyMember" ADD CONSTRAINT "AssemblyMember_nonnegative_check"
  CHECK ("votingShares" >= 0 AND "baseVotes" >= 0 AND "allocatedArea" >= 0);

-- Only one controller can be active in a session at any moment.
CREATE UNIQUE INDEX "AssemblyControllerAssignment_one_active_idx"
  ON "AssemblyControllerAssignment"("sessionId") WHERE "endedAt" IS NULL;

-- At most one ballot per agenda item is open or suspended at a time.
CREATE UNIQUE INDEX "AssemblyVoteRound_one_live_idx"
  ON "AssemblyVoteRound"("agendaItemId") WHERE "status" <> 'CLOSED';

-- Votes carry either a for/against choice or an election selection, never neither.
ALTER TABLE "AssemblyVote" ADD CONSTRAINT "AssemblyVote_payload_check"
  CHECK ("choice" IS NOT NULL OR cardinality("candidateIds") > 0);

-- The assembly timeline is append-only: rows can be inserted, never changed or removed
-- (deleting a whole assembly still cascades, which only happens for unused drafts).
CREATE FUNCTION "assembly_event_append_only"() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    RAISE EXCEPTION 'AssemblyEvent rows are immutable';
  END IF;
  IF TG_OP = 'DELETE' AND EXISTS (SELECT 1 FROM "Assembly" WHERE "id" = OLD."assemblyId") THEN
    RAISE EXCEPTION 'AssemblyEvent rows are immutable';
  END IF;
  RETURN OLD;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "AssemblyEvent_append_only"
  BEFORE UPDATE OR DELETE ON "AssemblyEvent"
  FOR EACH ROW EXECUTE FUNCTION "assembly_event_append_only"();
