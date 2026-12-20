-- Optional mobile numbers of the tenant running a factory unit.
ALTER TABLE "Factory" ADD COLUMN "tenantPhones" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
