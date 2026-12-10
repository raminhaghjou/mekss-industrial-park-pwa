import { Transform, TransformFnParams, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  AssemblyAgendaTopic,
  AssemblyAttendanceType,
  AssemblyBoardRole,
  AssemblyCall,
  AssemblyChecklistStatus,
  AssemblyConnectionStatus,
  AssemblyDocumentKind,
  AssemblyKind,
  AssemblyOrdinaryMode,
  AssemblyVoteChoice,
} from '@prisma/client';
import { IRANIAN_MOBILE, normalizePhone, toAsciiDigits } from './assembly.types';

const opaqueId = /^[A-Za-z0-9_-]{1,128}$/;
const trim = ({ value }: TransformFnParams) => (typeof value === 'string' ? value.trim() : value);
const phone = ({ value }: TransformFnParams) => (typeof value === 'string' ? normalizePhone(value) : value);
const digits = ({ value }: TransformFnParams) => (typeof value === 'string' ? toAsciiDigits(value.trim()).replace(/[,\s٬]/g, '') : value);
const integerString = /^\d{1,18}$/;

export class AssemblyIdParamDto {
  @Matches(opaqueId) id!: string;
}
export class AssemblySubIdParamDto {
  @Matches(opaqueId) id!: string;
  @Matches(opaqueId) subId!: string;
}
export class ParkIdParamDto {
  @Matches(opaqueId) parkId!: string;
}
export class BoardRoleParamDto {
  @Matches(opaqueId) id!: string;
  @IsEnum(AssemblyBoardRole) role!: AssemblyBoardRole;
}

// ── company profile & member registry ─────────────────────────────────────────

export class UpsertCompanyProfileDto {
  @Transform(trim) @IsString() @Length(2, 200) companyName!: string;
  @Transform(trim) @IsOptional() @IsString() @MaxLength(60) registrationNumber?: string;
  @Transform(digits) @IsOptional() @IsString() @MaxLength(20) nationalId?: string;
  @Transform(trim) @IsOptional() @IsString() @MaxLength(300) noQuorumReportAuthority?: string;
  @Transform(trim) @IsOptional() @IsString() @MaxLength(300) secondCallAuthority?: string;
  @Transform(trim) @IsOptional() @IsString() @MaxLength(300) scheduleAuthority?: string;
  /** Full rules profile; validated strictly (see parseRulesProfile). Omit to keep the current one. */
  @IsOptional() @IsObject() rules?: Record<string, unknown>;
}

export class UpsertMemberDto {
  @Transform(digits) @IsString() @Length(1, 40) memberCode!: string;
  @Transform(trim) @IsString() @Length(2, 200) name!: string;
  @Transform(digits) @IsOptional() @IsString() @MaxLength(20) nationalId?: string;
  @Transform(phone) @Matches(IRANIAN_MOBILE, { message: 'شماره همراه عضو معتبر نیست' }) phoneNumber!: string;
  @IsOptional() @Matches(opaqueId) factoryId?: string;
  @Transform(digits) @Matches(/^\d{1,14}(\.\d{1,2})?$/, { message: 'مساحت تخصیصی معتبر نیست' }) allocatedArea!: string;
  @Transform(digits) @Matches(integerString, { message: 'تعداد سهام دارای حق رأی باید عدد صحیح باشد' }) votingShares!: string;
  @Transform(digits) @Matches(integerString, { message: 'آرای پایه باید عدد صحیح باشد' }) baseVotes!: string;
  @IsOptional() @IsBoolean() isActive?: boolean;
}

export class ParkQueryDto {
  @IsOptional() @Matches(opaqueId) parkId?: string;
}

// ── assembly file ─────────────────────────────────────────────────────────────

export class CreateAssemblyDto {
  @Matches(opaqueId) parkId!: string;
  @Transform(trim) @IsOptional() @IsString() @MaxLength(200) title?: string;
  @IsEnum(AssemblyKind) kind!: AssemblyKind;
  @IsOptional() @IsEnum(AssemblyOrdinaryMode) ordinaryMode?: AssemblyOrdinaryMode;
  @IsEnum(AssemblyCall) call!: AssemblyCall;
  @IsOptional() @Matches(opaqueId) firstCallId?: string;
  @Transform(trim) @IsOptional() @IsString() @MaxLength(20) fiscalYear?: string;
  @Transform(trim) @IsString() @Length(2, 300) invitationReference!: string;
  @Transform(trim) @IsOptional() @IsString() @MaxLength(120) newspaperName?: string;
  @IsOptional() @IsDateString() adPublishedAt?: string;
  @Transform(trim) @IsOptional() @IsString() @MaxLength(8000) adText?: string;
  @IsDateString() scheduledAt!: string;
  @Transform(trim) @IsString() @Length(3, 400) address!: string;
  @Transform(trim) @IsOptional() @IsString() @MaxLength(500) meetingUrl?: string;
  @IsOptional() @IsBoolean() firstCallResultInAd?: boolean;
}

/**
 * Kind, mode and call are accepted only to answer with a clear error: they never change by a
 * simple edit (a different type needs a new file).
 */
export class UpdateAssemblyDto {
  @IsOptional() @IsEnum(AssemblyKind) kind?: AssemblyKind;
  @IsOptional() @IsEnum(AssemblyOrdinaryMode) ordinaryMode?: AssemblyOrdinaryMode;
  @IsOptional() @IsEnum(AssemblyCall) call?: AssemblyCall;
  @Transform(trim) @IsOptional() @IsString() @MaxLength(200) title?: string;
  @Transform(trim) @IsOptional() @IsString() @MaxLength(20) fiscalYear?: string;
  @Transform(trim) @IsOptional() @IsString() @Length(2, 300) invitationReference?: string;
  @Transform(trim) @IsOptional() @IsString() @MaxLength(120) newspaperName?: string;
  @IsOptional() @IsDateString() adPublishedAt?: string;
  @Transform(trim) @IsOptional() @IsString() @MaxLength(8000) adText?: string;
  @IsOptional() @IsDateString() scheduledAt?: string;
  @Transform(trim) @IsOptional() @IsString() @Length(3, 400) address?: string;
  @Transform(trim) @IsOptional() @IsString() @MaxLength(500) meetingUrl?: string;
  @IsOptional() @IsBoolean() firstCallResultInAd?: boolean;
}

export class SetOperatorsDto {
  @IsArray() @ArrayMaxSize(20) @Matches(opaqueId, { each: true }) userIds!: string[];
}

export class ReasonBodyDto {
  @Transform(trim) @IsString() @Length(3, 2000) reason!: string;
}

export class AttachDocumentDto {
  @Matches(opaqueId) fileId!: string;
  @IsEnum(AssemblyDocumentKind) kind!: AssemblyDocumentKind;
  @Transform(trim) @IsString() @Length(2, 200) title!: string;
  @IsOptional() @Matches(opaqueId) agendaItemId?: string;
}

export class CandidateDto {
  @Transform(trim) @IsString() @Length(2, 200) name!: string;
  @IsOptional() @Matches(opaqueId) memberId?: string;
}

export class AgendaItemDto {
  @IsEnum(AssemblyAgendaTopic) topic!: AssemblyAgendaTopic;
  @Transform(trim) @IsOptional() @IsString() @MaxLength(300) title?: string;
  @Transform(trim) @IsOptional() @IsString() @MaxLength(4000) description?: string;
  @Transform(trim) @IsString() @Length(3, 20000) proposalText!: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(50) seats?: number;
  @IsOptional() @IsBoolean() cumulative?: boolean;
  @IsOptional() @IsArray() @ArrayMaxSize(100) @ValidateNested({ each: true }) @Type(() => CandidateDto) candidates?: CandidateDto[];
  @IsOptional() @IsBoolean() inAdvertisement?: boolean;
  @IsOptional() @IsDateString() validUntil?: string;
}

/** Secretary's record during review. Changing the proposal text needs a reason and resets confirmations. */
export class AgendaDeliberationDto {
  @Transform(trim) @IsOptional() @IsString() @MaxLength(20000) proposalText?: string;
  @Transform(trim) @IsOptional() @IsString() @MaxLength(20000) boardReport?: string;
  @Transform(trim) @IsOptional() @IsString() @MaxLength(20000) expertReport?: string;
  @Transform(trim) @IsOptional() @IsString() @MaxLength(20000) opinions?: string;
  @Transform(trim) @IsOptional() @IsString() @MaxLength(20000) deliberationSummary?: string;
  @IsOptional() @IsBoolean() markReportRead?: boolean;
  @Transform(trim) @IsOptional() @IsString() @Length(3, 2000) reason?: string;
}

export class FollowUpDto {
  @Transform(trim) @IsString() @Length(2, 300) title!: string;
  @IsIn(['PENDING', 'OBTAINED', 'REFUSED']) status!: 'PENDING' | 'OBTAINED' | 'REFUSED';
  @IsOptional() @Matches(opaqueId) fileId?: string;
  @Transform(trim) @IsOptional() @IsString() @MaxLength(1000) note?: string;
}

export class FollowUpsDto {
  @IsArray() @ArrayMaxSize(30) @ValidateNested({ each: true }) @Type(() => FollowUpDto) followUps!: FollowUpDto[];
}

// ── admission ─────────────────────────────────────────────────────────────────

export class AdmitDto {
  @Matches(opaqueId) memberId!: string;
  @IsEnum(AssemblyAttendanceType) type!: AssemblyAttendanceType;
  @Transform(trim) @IsOptional() @IsString() @Length(2, 200) actorName?: string;
  @Transform(phone) @IsOptional() @Matches(IRANIAN_MOBILE, { message: 'شماره همراه حاضر معتبر نیست' }) actorPhone?: string;
  @Transform(digits) @IsOptional() @IsString() @MaxLength(20) actorNationalId?: string;
  @Transform(trim) @IsOptional() @IsString() @MaxLength(60) proxyDocNumber?: string;
  @IsOptional() @IsDateString() proxyDocDate?: string;
  @Transform(trim) @IsOptional() @IsString() @MaxLength(40) notaryOfficeNumber?: string;
  @IsOptional() @Matches(opaqueId) identityDocumentId?: string;
  @IsOptional() @Matches(opaqueId) proxyDocumentId?: string;
  /** The operator's attestation that identity, document and scope of authority were checked. */
  @IsBoolean() identityVerified!: boolean;
  @IsBoolean() authorityVerified!: boolean;
}

export class CodeDto {
  @Transform(digits) @Matches(/^\d{4,8}$/) code!: string;
}

export class ObjectionDto {
  @Transform(trim) @IsString() @Length(5, 2000) text!: string;
}

// ── board, controller, decisions ──────────────────────────────────────────────

export class BoardMemberDto {
  @Transform(trim) @IsOptional() @IsString() @Length(2, 200) name?: string;
  @Transform(phone) @IsOptional() @Matches(IRANIAN_MOBILE) phone?: string;
  @Transform(digits) @IsOptional() @IsString() @MaxLength(20) nationalId?: string;
  /** Observers must be chosen from the people present: pass their seat. */
  @IsOptional() @Matches(opaqueId) attendanceId?: string;
  @IsOptional() @Matches(opaqueId) photoFileId?: string;
}

export class ConfirmDto {
  @Transform(trim) @IsOptional() @IsString() @MaxLength(2000) comment?: string;
}

export class ChecklistUpdateDto {
  @IsEnum(AssemblyChecklistStatus) status!: AssemblyChecklistStatus;
  @Transform(trim) @IsOptional() @IsString() @MaxLength(2000) note?: string;
  @IsOptional() @Matches(opaqueId) documentId?: string;
}

export class ConnectionDto {
  @IsEnum(AssemblyConnectionStatus) status!: AssemblyConnectionStatus;
  @Transform(trim) @IsOptional() @IsString() @MaxLength(500) note?: string;
}

export const DECISION_TYPES = ['CONTROLLER', 'RESUME', 'AGENDA_REMOVE', 'RECESS', 'END_SESSION', 'OBJECTION'] as const;

export class DecisionDto {
  @IsIn(DECISION_TYPES) type!: (typeof DECISION_TYPES)[number];
  @Transform(trim) @IsString() @Length(3, 2000) reason!: string;
  // CONTROLLER
  @IsOptional() @IsEnum(AssemblyBoardRole) boardRole?: AssemblyBoardRole;
  @IsOptional() @IsEnum(AssemblyBoardRole) emergencyStopRole?: AssemblyBoardRole;
  // RESUME
  @IsOptional() @IsBoolean() connectionRetested?: boolean;
  @IsOptional() @IsIn(['CONTINUE', 'CLOSE_BALLOTS']) resumeAction?: 'CONTINUE' | 'CLOSE_BALLOTS';
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(240) extendMinutes?: number;
  // AGENDA_REMOVE
  @IsOptional() @Matches(opaqueId) agendaItemId?: string;
  // RECESS
  @IsOptional() @IsDateString() resumeAt?: string;
  @IsOptional() @IsArray() @Matches(opaqueId, { each: true }) deferItemIds?: string[];
  // OBJECTION
  @IsOptional() @Matches(opaqueId) attendanceId?: string;
  @IsOptional() @IsBoolean() accept?: boolean;
  @Transform(digits) @IsOptional() @Matches(integerString) votingShares?: string;
  @Transform(digits) @IsOptional() @Matches(integerString) baseVotes?: string;
}

export class DecisionRejectDto {
  @Transform(trim) @IsString() @Length(3, 2000) reason!: string;
}

// ── voting ────────────────────────────────────────────────────────────────────

export class OpenRoundDto {
  @Type(() => Number) @IsInt() @Min(1) @Max(240) durationMinutes!: number;
}

export class CastVoteDto {
  @Matches(opaqueId) attendanceId!: string;
  @IsOptional() @IsEnum(AssemblyVoteChoice) choice?: AssemblyVoteChoice;
  @IsOptional() @IsArray() @ArrayMinSize(1) @ArrayMaxSize(50) @Matches(opaqueId, { each: true }) candidateIds?: string[];
  @Transform(trim) @IsOptional() @IsString() @MaxLength(1000) reason?: string;
  /** Client-generated id: repeating the same request never creates or changes a second vote. */
  @Matches(/^[A-Za-z0-9_-]{8,64}$/) requestId!: string;
}

// ── minutes ───────────────────────────────────────────────────────────────────

export class MinutesDraftDto {
  @IsOptional() @Matches(opaqueId) draftFileId?: string;
}

export class MinutesSignedDto {
  @Matches(opaqueId) signedFileId!: string;
}

export class MinutesRegistryDto {
  @IsIn(['REGISTERED', 'REGISTRY_REJECTED']) status!: 'REGISTERED' | 'REGISTRY_REJECTED';
  @Transform(trim) @IsOptional() @IsString() @MaxLength(120) registryReference?: string;
  @IsOptional() @Matches(opaqueId) receiptFileId?: string;
  @Transform(trim) @IsOptional() @IsString() @MaxLength(2000) note?: string;
}

// ── portal ────────────────────────────────────────────────────────────────────

export class PortalRequestDto {
  @Transform(phone) @Matches(IRANIAN_MOBILE, { message: 'شماره همراه معتبر نیست' }) phone!: string;
}

export class PortalVerifyDto {
  @Transform(phone) @Matches(IRANIAN_MOBILE, { message: 'شماره همراه معتبر نیست' }) phone!: string;
  @Transform(digits) @Matches(/^\d{6}$/) code!: string;
  @IsOptional() @Matches(opaqueId) assemblyId?: string;
}
