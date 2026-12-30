import { EmergencyStatus, FactoryStatus, GatePassStatus, InvoiceStatus, InvoiceTarget, Prisma, RequestStatus } from '@prisma/client';
import { PrismaService } from './prisma.service';

/**
 * The bottom-up picture: what happens in the units adds up to their park, and the parks add up to
 * the whole association. `parkIds: null` means every park.
 */
export type RollupTotals = {
  units: number;
  activeUnits: number;
  pendingUnits: number;
  gatePasses: number;
  pendingGatePasses: number;
  requests: number;
  pendingRequests: number;
  unpaidInvoices: number;
  unpaidAmount: number;
  openEmergencies: number;
};

const emptyTotals = (): RollupTotals => ({
  units: 0, activeUnits: 0, pendingUnits: 0, gatePasses: 0, pendingGatePasses: 0,
  requests: 0, pendingRequests: 0, unpaidInvoices: 0, unpaidAmount: 0, openEmergencies: 0,
});

const UNPAID = [InvoiceStatus.PENDING, InvoiceStatus.OVERDUE, InvoiceStatus.AWAITING_CONFIRMATION];

const add = (target: RollupTotals, source: RollupTotals) => {
  for (const key of Object.keys(target) as (keyof RollupTotals)[]) target[key] += source[key];
  return target;
};

/** Figures of each unit in the given parks; the levels above are sums of these. */
async function unitRows(prisma: PrismaService, where: Prisma.FactoryWhereInput) {
  const units = await prisma.factory.findMany({
    where,
    select: { id: true, name: true, parkId: true, status: true, manager: { select: { name: true } } },
    orderBy: { name: 'asc' },
  });
  const ids = units.map((unit) => unit.id);
  const scope = { factoryId: { in: ids } };
  const [passes, requests, invoices] = ids.length
    ? await Promise.all([
      prisma.gatePass.groupBy({ by: ['factoryId', 'status'], where: scope, _count: { _all: true } }),
      prisma.request.groupBy({ by: ['factoryId', 'status'], where: scope, _count: { _all: true } }),
      prisma.invoice.groupBy({
        by: ['factoryId'],
        where: { ...scope, targetType: InvoiceTarget.FACTORY, status: { in: UNPAID } },
        _count: { _all: true },
        _sum: { totalAmount: true },
      }),
    ])
    : [[], [], []];

  const rows = new Map(units.map((unit) => [unit.id, {
    id: unit.id,
    name: unit.name,
    parkId: unit.parkId,
    managerName: unit.manager?.name ?? null,
    status: unit.status,
    totals: {
      ...emptyTotals(),
      units: 1,
      activeUnits: unit.status === FactoryStatus.ACTIVE ? 1 : 0,
      pendingUnits: unit.status === FactoryStatus.PENDING ? 1 : 0,
    },
  }]));
  for (const item of passes) {
    const totals = rows.get(item.factoryId)?.totals;
    if (!totals) continue;
    totals.gatePasses += item._count._all;
    if (item.status === GatePassStatus.PENDING) totals.pendingGatePasses += item._count._all;
  }
  for (const item of requests) {
    const totals = rows.get(item.factoryId)?.totals;
    if (!totals) continue;
    totals.requests += item._count._all;
    if (item.status === RequestStatus.PENDING) totals.pendingRequests += item._count._all;
  }
  for (const item of invoices) {
    const totals = item.factoryId ? rows.get(item.factoryId)?.totals : undefined;
    if (!totals) continue;
    totals.unpaidInvoices = item._count._all;
    totals.unpaidAmount = Number(item._sum.totalAmount ?? 0);
  }
  return [...rows.values()];
}

export async function reportsOverview(prisma: PrismaService, parkIds: string[] | null, parkId?: string) {
  const wanted = parkId ? (parkIds && !parkIds.includes(parkId) ? [] : [parkId]) : parkIds;
  const parks = await prisma.industrialPark.findMany({
    where: wanted ? { id: { in: wanted } } : {},
    select: { id: true, name: true, province: true, city: true, ceoName: true },
    orderBy: { name: 'asc' },
  });
  const ids = parks.map((park) => park.id);
  const [units, emergencies] = await Promise.all([
    unitRows(prisma, { parkId: { in: ids } }),
    prisma.emergencyAlert.groupBy({ by: ['parkId'], where: { parkId: { in: ids }, status: { not: EmergencyStatus.RESOLVED } }, _count: { _all: true } }),
  ]);
  const parkRows = parks.map((park) => {
    const totals = units.filter((unit) => unit.parkId === park.id).reduce((sum, unit) => add(sum, unit.totals), emptyTotals());
    totals.openEmergencies = emergencies.find((item) => item.parkId === park.id)?._count._all ?? 0;
    return { ...park, totals };
  });
  return {
    generatedAt: new Date().toISOString(),
    totals: parkRows.reduce((sum, park) => add(sum, park.totals), emptyTotals()),
    parks: parkRows,
    units: parkId ? units : [],
  };
}
