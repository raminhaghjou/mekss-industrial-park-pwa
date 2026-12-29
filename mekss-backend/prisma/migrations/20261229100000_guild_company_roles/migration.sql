-- Enum values are added in their own migration: PostgreSQL cannot use a new value in the
-- transaction that created it.
ALTER TYPE "Role" ADD VALUE IF NOT EXISTS 'GUILD';
ALTER TYPE "Role" ADD VALUE IF NOT EXISTS 'COMPANY_OFFICER';
