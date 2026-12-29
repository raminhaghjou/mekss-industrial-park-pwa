import { Prisma } from '@prisma/client';

/**
 * Nothing is deleted without a trace: before a record is removed, what it looked like (and what
 * went with it) is copied to `ArchiveRecord`.
 */
type Actor = { id: string };
type Db = Prisma.TransactionClient;

/** Dates and decimals become strings; password hashes never leave the user table. */
const plain = (value: unknown): Prisma.InputJsonValue =>
  JSON.parse(JSON.stringify(value ?? null, (key, item) => (key === 'password' ? undefined : typeof item === 'bigint' ? item.toString() : item)));

const actorName = async (db: Db, actor: Actor) =>
  (await db.user.findUnique({ where: { id: actor.id }, select: { name: true } }))?.name ?? 'کاربر حذف‌شده';

export async function archiveFactory(db: Db, actor: Actor, factoryId: string): Promise<void> {
  if (!db.archiveRecord) return;
  const factory = await db.factory.findUnique({
    where: { id: factoryId },
    include: {
      manager: { select: { id: true, name: true, phoneNumber: true } },
      employeesList: true,
      subUsers: { select: { id: true, name: true, phoneNumber: true, nationalId: true } },
      gatePasses: true,
      invoices: { include: { items: true, adjustments: true, payments: true } },
      requests: true,
      announcements: true,
      walletTopUps: true,
      assemblyMember: true,
    },
  });
  if (!factory) return;
  await db.archiveRecord.create({
    data: {
      entity: 'Factory',
      entityId: factoryId,
      title: factory.name,
      parkId: factory.parkId,
      summary: plain({
        'مدیر واحد': factory.manager?.name,
        'برگ خروج': factory.gatePasses?.length ?? 0,
        'صورتحساب': factory.invoices?.length ?? 0,
        'درخواست': factory.requests?.length ?? 0,
        'کارمند': (factory.subUsers?.length ?? 0) + (factory.employeesList?.length ?? 0),
      }),
      snapshot: plain(factory),
      deletedById: actor.id,
      deletedByName: await actorName(db, actor),
    },
  });
}

export async function archiveAccount(db: Db, actor: Actor, userId: string): Promise<void> {
  if (!db.archiveRecord) return;
  const user = await db.user.findUnique({
    where: { id: userId },
    include: {
      employeeOfFactory: { select: { id: true, name: true } },
      employeeOfPark: { select: { id: true, name: true } },
      managedFactories: { select: { id: true, name: true } },
      managedParks: { select: { id: true, name: true } },
    },
  });
  if (!user) return;
  await db.archiveRecord.create({
    data: {
      entity: 'User',
      entityId: userId,
      title: user.name,
      parkId: user.employeeOfParkId,
      summary: plain({
        'شماره': user.contactPhone || user.phoneNumber,
        'محل کار': user.employeeOfFactory?.name ?? user.employeeOfPark?.name ?? null,
      }),
      snapshot: plain(user),
      deletedById: actor.id,
      deletedByName: await actorName(db, actor),
    },
  });
}
