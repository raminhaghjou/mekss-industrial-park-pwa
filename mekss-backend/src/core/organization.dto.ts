import { GuildPosition, OfficerEndReason, OfficerPosition, OrganizationDocumentKind, Role } from '@prisma/client';
import { Transform, TransformFnParams, Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsDateString, IsEnum, IsOptional, IsString, Length, Matches, MaxLength, ValidateIf, ValidateNested, MinLength } from 'class-validator';
import { MAX_ELECTION_NOTICES } from './organization';

const opaqueId = /^[A-Za-z0-9_-]{1,128}$/;
const mobile = /^09\d{9}$/;
const usernamePattern = /^[a-z0-9._-]{3,64}$/;
const strongPassword = /^(?=.*[A-Za-z])(?=.*\d).{10,128}$/;
const toAsciiDigits = (value: string) =>
  value
    .replace(/[۰-۹]/g, (digit) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)))
    .replace(/[٠-٩]/g, (digit) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)));
const trim = ({ value }: TransformFnParams) => (typeof value === 'string' ? value.trim() : value);
const digits = ({ value }: TransformFnParams) => (typeof value === 'string' ? toAsciiDigits(value).replace(/[\s,٬-]/g, '') : value);
const nullableTrim = ({ value }: TransformFnParams) => (typeof value === 'string' ? value.trim() || null : value);
const lowercase = ({ value }: TransformFnParams) => (typeof value === 'string' ? value.trim().toLowerCase() : value);

export class OfficerDto {
  @Transform(trim) @IsString() @Length(2, 120) fullName!: string;
  @Transform(digits) @Matches(/^\d{10}$/, { message: 'کد ملی باید ۱۰ رقم باشد.' }) nationalId!: string;
  @Transform(digits) @Matches(mobile, { message: 'تلفن همراه باید با ۰۹ شروع شود و ۱۱ رقم باشد.' }) mobile!: string;
  @IsEnum(OfficerPosition) position!: OfficerPosition;
  @IsDateString() termStart!: string;
  @IsDateString() termEnd!: string;
  /** Sign-in of the seat, separate from any personal account. */
  @Transform(lowercase) @IsOptional() @Matches(usernamePattern, { message: 'نام کاربری فقط حروف کوچک انگلیسی، عدد و . _ - (۳ تا ۶۴ کاراکتر).' }) username?: string;
  @IsOptional() @IsString() @Matches(strongPassword, { message: 'password must be 10-128 characters and contain letters and numbers' }) password?: string;
}

export class EndOfficerDto {
  @IsEnum(OfficerEndReason) reason!: OfficerEndReason;
  @Transform(trim) @IsOptional() @IsString() @MaxLength(500) note?: string;
}

export class OrganizationDocumentDto {
  @IsEnum(OrganizationDocumentKind) kind!: OrganizationDocumentKind;
  @Transform(trim) @IsString() @Length(2, 200) title!: string;
  @Transform(trim) @IsOptional() @IsString() @MaxLength(20) fiscalYear?: string;
  @Matches(opaqueId) fileId!: string;
}

export class OrganizationProfileDto {
  @Transform(nullableTrim) @IsOptional() @ValidateIf((_, value) => value !== null) @IsString() @MaxLength(200) newspaperName?: string | null;
  @Transform(nullableTrim) @IsOptional() @ValidateIf((_, value) => value !== null) @IsString() @MaxLength(20) fiscalYear?: string | null;
  /** Rials, as a digit string so large budgets keep every digit. */
  @Transform(({ value }) => (typeof value === 'number' ? String(value) : typeof value === 'string' ? toAsciiDigits(value).replace(/[\s,٬]/g, '') || null : value))
  @IsOptional() @ValidateIf((_, value) => value !== null) @Matches(/^\d{1,20}$/, { message: 'بودجه باید عدد (ریال) باشد.' }) budgetAmount?: string | null;
  @IsOptional() @ValidateIf((_, value) => value !== null) @Matches(opaqueId) budgetFileId?: string | null;
  @IsOptional() @IsArray() @ArrayMaxSize(MAX_ELECTION_NOTICES, { message: 'حداکثر ۴ آگهی قابل بارگذاری است.' }) @Matches(opaqueId, { each: true }) electionNoticeFileIds?: string[];
}

export class CreateGuildUserDto {
  @Transform(trim) @IsString() @Length(2, 120) name!: string;
  @Transform(lowercase) @Matches(usernamePattern, { message: 'نام کاربری فقط حروف کوچک انگلیسی، عدد و . _ - (۳ تا ۶۴ کاراکتر).' }) username!: string;
  @IsString() @Matches(strongPassword, { message: 'password must be 10-128 characters and contain letters and numbers' }) password!: string;
  @Transform(digits) @Matches(mobile, { message: 'تلفن همراه باید با ۰۹ شروع شود و ۱۱ رقم باشد.' }) mobile!: string;
  @IsEnum(GuildPosition) guildPosition!: GuildPosition;
}

export class UpdateGuildUserDto {
  @Transform(trim) @IsOptional() @IsString() @Length(2, 120) name?: string;
  @Transform(lowercase) @IsOptional() @Matches(usernamePattern, { message: 'نام کاربری فقط حروف کوچک انگلیسی، عدد و . _ - (۳ تا ۶۴ کاراکتر).' }) username?: string;
  @IsOptional() @IsString() @Matches(strongPassword, { message: 'password must be 10-128 characters and contain letters and numbers' }) password?: string;
  @Transform(digits) @IsOptional() @Matches(mobile, { message: 'تلفن همراه باید با ۰۹ شروع شود و ۱۱ رقم باشد.' }) mobile?: string;
  @IsOptional() @IsEnum(GuildPosition) guildPosition?: GuildPosition;
  @IsOptional() @IsBoolean() isActive?: boolean;
}

export class PermissionChangeDto {
  @IsString() @MaxLength(80) permission!: string;
  /** null = back to the inherited value. */
  @ValidateIf((_, value) => value !== null) @IsBoolean() allowed!: boolean | null;
}

export class PermissionChangesDto {
  @IsArray() @ArrayMaxSize(200) @ValidateNested({ each: true }) @Type(() => PermissionChangeDto) changes!: PermissionChangeDto[];
}

export class RoleParamDto {
  /** A system role, or GUILD_PRESIDENT. */
  @IsString() @MaxLength(40) role!: string;
}

export class CustomRoleDto {
  @IsString() @MinLength(2) @MaxLength(60) name!: string;
  @IsOptional() @IsString() @MaxLength(300) description?: string;
  @IsEnum(Role) baseRole!: Role;
  @IsOptional() @IsString() @MaxLength(128) copyFrom?: string;
}

export class UpdateCustomRoleDto {
  @IsOptional() @IsString() @MinLength(2) @MaxLength(60) name?: string;
  @IsOptional() @IsString() @MaxLength(300) description?: string;
}

export class AssignRoleDto {
  @ValidateIf((_, value) => value !== null) @IsString() @MaxLength(128) accessRoleId!: string | null;
}
