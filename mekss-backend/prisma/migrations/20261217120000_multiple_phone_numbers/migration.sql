-- Several contact numbers per park / factory. The old single columns stay (first entry).
ALTER TABLE "IndustrialPark"
  ADD COLUMN "phoneNumbers" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "guardPhones" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "ceoName" TEXT,
  ADD COLUMN "ceoPhones" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

ALTER TABLE "Factory"
  ADD COLUMN "phoneNumbers" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "landlines" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "ceoPhones" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

-- Existing numbers become the first entries of the new lists.
UPDATE "IndustrialPark" SET
  "phoneNumbers" = CASE WHEN COALESCE("phoneNumber", '') = '' THEN ARRAY[]::TEXT[] ELSE ARRAY["phoneNumber"] END,
  "guardPhones" = CASE WHEN COALESCE("guardPhone", '') = '' THEN ARRAY[]::TEXT[] ELSE ARRAY["guardPhone"] END;

UPDATE "Factory" SET
  "phoneNumbers" = ARRAY_REMOVE(ARRAY[NULLIF("phoneNumber", ''), CASE WHEN "phoneNumber2" = "phoneNumber" THEN NULL ELSE NULLIF("phoneNumber2", '') END], NULL),
  "landlines" = CASE WHEN COALESCE("landline", '') = '' THEN ARRAY[]::TEXT[] ELSE ARRAY["landline"] END;
