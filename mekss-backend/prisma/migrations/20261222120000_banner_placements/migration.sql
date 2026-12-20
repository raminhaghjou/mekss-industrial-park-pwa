-- Where a banner appears: the dashboard and/or the ad slots of the voting section.
ALTER TABLE "DashboardBanner" ADD COLUMN "placements" TEXT[] NOT NULL DEFAULT ARRAY['DASHBOARD']::TEXT[];
