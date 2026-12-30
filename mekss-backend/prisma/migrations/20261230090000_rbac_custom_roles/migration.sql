-- Custom roles created by the super admin.
CREATE TABLE "AccessRole" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "baseRole" "Role" NOT NULL,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "AccessRole_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "AccessRole_name_key" ON "AccessRole"("name");
ALTER TABLE "User" ADD COLUMN "accessRoleId" TEXT;
ALTER TABLE "User" ADD CONSTRAINT "User_accessRoleId_fkey" FOREIGN KEY ("accessRoleId") REFERENCES "AccessRole"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Permissions are now module.action: carry over what the super admin had already changed.
CREATE TEMPORARY TABLE "permission_rename" ("old" TEXT, "new" TEXT);
INSERT INTO "permission_rename" VALUES
  ('messages.send', 'messages.create'),
  ('factories.edit', 'factories.update'),
  ('registrations.decide', 'registrations.view'), ('registrations.decide', 'registrations.approve'),
  ('staff.factory', 'factoryStaff.view'), ('staff.factory', 'factoryStaff.create'), ('staff.factory', 'factoryStaff.update'), ('staff.factory', 'factoryStaff.delete'),
  ('staff.park', 'parkStaff.view'), ('staff.park', 'parkStaff.create'), ('staff.park', 'parkStaff.update'), ('staff.park', 'parkStaff.delete'),
  ('gatepass.create', 'gatepass.update'),
  ('gatepass.cancel', 'gatepass.delete'),
  ('invoices.manage', 'invoices.create'), ('invoices.manage', 'invoices.update'), ('invoices.manage', 'invoices.delete'),
  ('requests.decide', 'requests.approve'),
  ('announcements.manage', 'announcements.create'), ('announcements.manage', 'announcements.update'), ('announcements.manage', 'announcements.delete'),
  ('ads.create', 'ads.update'),
  ('ads.moderate', 'ads.approve'),
  ('emergency.report', 'emergency.create'),
  ('company.manage', 'company.create'), ('company.manage', 'company.update'), ('company.manage', 'company.delete'),
  ('guild.parks.view', 'parks.view'),
  ('guild.board.manage', 'guild.create'), ('guild.board.manage', 'guild.update'), ('guild.board.manage', 'guild.delete'),
  ('guild.users.manage', 'guildUsers.view'), ('guild.users.manage', 'guildUsers.create'), ('guild.users.manage', 'guildUsers.update'), ('guild.users.manage', 'guildUsers.delete');

INSERT INTO "PermissionOverride" ("subjectType", "subjectId", "permission", "allowed", "updatedAt", "updatedById")
SELECT o."subjectType", o."subjectId", r."new", o."allowed", o."updatedAt", o."updatedById"
FROM "PermissionOverride" o JOIN "permission_rename" r ON r."old" = o."permission"
ON CONFLICT DO NOTHING;

DELETE FROM "PermissionOverride" WHERE "permission" IN
  ('messages.send', 'factories.edit', 'registrations.decide', 'staff.factory', 'staff.park', 'gatepass.cancel', 'invoices.manage',
   'requests.decide', 'announcements.manage', 'ads.moderate', 'emergency.report', 'company.manage', 'guild.parks.view',
   'guild.board.manage', 'guild.users.manage');
DROP TABLE "permission_rename";
