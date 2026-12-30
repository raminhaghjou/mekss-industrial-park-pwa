import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AdvertisementStatus, Role } from '@prisma/client';
import { extname } from 'path';
import { v4 as uuidv4 } from 'uuid';
import { FILE_UPLOAD_CONFIG } from '../shared/constants';
import { AuthenticatedUser } from './auth.guard';
import { PrismaService } from './prisma.service';
import { StorageService } from './storage.service';

export const MEDIA_DOMAINS = [
  'avatar',
  'logo',
  'document',
  'invoice',
  'gate-pass',
  'advertisement',
  'request',
  'message',
  'announcement',
  'banner',
  /** Budget file and gazette notices of a service company or the guild. */
  'organization',
] as const;

export type MediaDomain = (typeof MEDIA_DOMAINS)[number];

const DOMAIN_RULES: Record<
  MediaDomain,
  { bucket: string; maxBytes: number; mimeTypes: readonly string[]; personalOk: boolean }
> = {
  avatar: {
    bucket: 'avatars',
    maxBytes: 2 * 1024 * 1024,
    mimeTypes: FILE_UPLOAD_CONFIG.ALLOWED_IMAGE_TYPES,
    personalOk: true,
  },
  logo: {
    bucket: 'media',
    maxBytes: 2 * 1024 * 1024,
    mimeTypes: FILE_UPLOAD_CONFIG.ALLOWED_IMAGE_TYPES,
    personalOk: true,
  },
  document: {
    bucket: 'documents',
    maxBytes: FILE_UPLOAD_CONFIG.MAX_FILE_SIZE,
    mimeTypes: [...FILE_UPLOAD_CONFIG.ALLOWED_IMAGE_TYPES, ...FILE_UPLOAD_CONFIG.ALLOWED_DOCUMENT_TYPES],
    personalOk: true,
  },
  invoice: {
    bucket: 'invoices',
    maxBytes: FILE_UPLOAD_CONFIG.MAX_FILE_SIZE,
    mimeTypes: ['application/pdf', ...FILE_UPLOAD_CONFIG.ALLOWED_IMAGE_TYPES],
    personalOk: false,
  },
  'gate-pass': {
    bucket: 'gate-passes',
    maxBytes: 5 * 1024 * 1024,
    mimeTypes: FILE_UPLOAD_CONFIG.ALLOWED_IMAGE_TYPES,
    personalOk: false,
  },
  advertisement: {
    bucket: 'media',
    maxBytes: 5 * 1024 * 1024,
    mimeTypes: FILE_UPLOAD_CONFIG.ALLOWED_IMAGE_TYPES,
    personalOk: false,
  },
  request: {
    bucket: 'documents',
    maxBytes: FILE_UPLOAD_CONFIG.MAX_FILE_SIZE,
    mimeTypes: [...FILE_UPLOAD_CONFIG.ALLOWED_IMAGE_TYPES, ...FILE_UPLOAD_CONFIG.ALLOWED_DOCUMENT_TYPES],
    personalOk: false,
  },
  message: {
    bucket: 'documents',
    maxBytes: 5 * 1024 * 1024,
    mimeTypes: [...FILE_UPLOAD_CONFIG.ALLOWED_IMAGE_TYPES, ...FILE_UPLOAD_CONFIG.ALLOWED_DOCUMENT_TYPES],
    personalOk: true,
  },
  announcement: {
    bucket: 'announcements',
    maxBytes: 5 * 1024 * 1024,
    mimeTypes: [...FILE_UPLOAD_CONFIG.ALLOWED_IMAGE_TYPES, ...FILE_UPLOAD_CONFIG.ALLOWED_DOCUMENT_TYPES],
    personalOk: false,
  },
  organization: {
    bucket: 'documents',
    maxBytes: FILE_UPLOAD_CONFIG.MAX_FILE_SIZE,
    mimeTypes: ['application/pdf', ...FILE_UPLOAD_CONFIG.ALLOWED_IMAGE_TYPES],
    personalOk: true,
  },
  banner: {
    bucket: 'media',
    maxBytes: 3 * 1024 * 1024,
    mimeTypes: FILE_UPLOAD_CONFIG.ALLOWED_IMAGE_TYPES,
    personalOk: false,
  },
};

/** Domains any signed-in user may read regardless of upload scope. */
const PUBLIC_READ_DOMAINS: readonly string[] = ['avatar', 'banner'];

const SAFE_NAME = /[^a-zA-Z0-9._\u0600-\u06FF-]+/g;

@Injectable()
export class FilesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  isDomain(value: string): value is MediaDomain {
    return (MEDIA_DOMAINS as readonly string[]).includes(value);
  }

  private sanitizeFilename(name: string): string {
    const base = (name || 'file').split(/[/\\]/).pop() || 'file';
    const cleaned = base.replace(SAFE_NAME, '_').slice(0, 180);
    return cleaned || 'file';
  }

  private extensionFor(originalName: string, contentType: string): string {
    const fromName = extname(originalName || '').toLowerCase();
    if (fromName && fromName.length <= 8) return fromName;
    const map: Record<string, string> = {
      'image/jpeg': '.jpg',
      'image/png': '.png',
      'image/gif': '.gif',
      'image/webp': '.webp',
      'application/pdf': '.pdf',
    };
    return map[contentType] || '';
  }

  private assertFile(domain: MediaDomain, file: Express.Multer.File) {
    const rules = DOMAIN_RULES[domain];
    if (!file?.buffer?.length) throw new BadRequestException('فایل خالی است');
    if (file.size > rules.maxBytes) {
      throw new BadRequestException(`حداکثر حجم مجاز برای این نوع فایل ${Math.round(rules.maxBytes / (1024 * 1024))} مگابایت است`);
    }
    if (!rules.mimeTypes.includes(file.mimetype)) {
      throw new BadRequestException('نوع فایل مجاز نیست');
    }
  }

  private async assertScopeAccess(
    actor: AuthenticatedUser,
    parkId?: string | null,
    factoryId?: string | null,
  ) {
    if (!parkId && !factoryId) return;
    if (actor.role === Role.SUPER_ADMIN || actor.role === Role.GUILD) return;

    if (factoryId) {
      const factory = await this.prisma.factory.findUnique({
        where: { id: factoryId },
        select: { id: true, parkId: true, managerId: true },
      });
      if (!factory) throw new BadRequestException('واحد صنعتی معتبر نیست');
      if (parkId && parkId !== factory.parkId) throw new BadRequestException('شهرک و واحد صنعتی هم‌خوان نیستند');

      if (actor.role === Role.FACTORY_OWNER && factory.managerId === actor.id) return;
      if (actor.role === Role.PARK_MANAGER) {
        const allowed = await this.prisma.industrialPark.count({
          where: { id: factory.parkId, managers: { some: { id: actor.id } } },
        });
        if (allowed) return;
      }
      if (actor.role === Role.EMPLOYEE) {
        const user = await this.prisma.user.findUnique({
          where: { id: actor.id },
          select: { employeeOfFactoryId: true },
        });
        if (user?.employeeOfFactoryId === factory.id) return;
      }
      throw new ForbiddenException('دسترسی به این واحد صنعتی ندارید');
    }

    if (parkId && actor.role === Role.PARK_MANAGER) {
      const allowed = await this.prisma.industrialPark.count({
        where: { id: parkId, managers: { some: { id: actor.id } } },
      });
      if (allowed) return;
      throw new ForbiddenException('دسترسی به این شهرک ندارید');
    }
  }

  private async canRead(actor: AuthenticatedUser, asset: { uploadedById: string; parkId: string | null; factoryId: string | null; domain: string }) {
    if (actor.role === Role.SUPER_ADMIN) return true;
    if (asset.uploadedById === actor.id) return true;
    if (PUBLIC_READ_DOMAINS.includes(asset.domain)) return true;
    if (asset.domain === 'organization') return this.canReadOrganizationFile(actor, asset.parkId);
    try {
      await this.assertScopeAccess(actor, asset.parkId, asset.factoryId);
      return true;
    } catch {
      return false;
    }
  }

  /** Guild papers belong to the guild; a company's papers to the people running that company. */
  private async canReadOrganizationFile(actor: AuthenticatedUser, parkId: string | null): Promise<boolean> {
    if (!parkId) return actor.role === Role.GUILD;
    if (actor.role === Role.PARK_MANAGER) {
      return (await this.prisma.industrialPark.count({ where: { id: parkId, managers: { some: { id: actor.id } } } })) > 0;
    }
    if (actor.role === Role.COMPANY_OFFICER || actor.role === Role.EMPLOYEE) {
      return (await this.prisma.user.count({ where: { id: actor.id, employeeOfParkId: parkId } })) > 0
        || (await this.prisma.organizationOfficer.count({ where: { userId: actor.id, orgKey: parkId } })) > 0;
    }
    return false;
  }

  async upload(
    actor: AuthenticatedUser,
    file: Express.Multer.File,
    input: { domain: string; parkId?: string; factoryId?: string },
  ) {
    if (!this.isDomain(input.domain)) {
      throw new BadRequestException(`دامنه فایل نامعتبر است. مجاز: ${MEDIA_DOMAINS.join(', ')}`);
    }
    const domain = input.domain;
    const rules = DOMAIN_RULES[domain];
    if (domain === 'banner' && actor.role !== Role.SUPER_ADMIN) {
      throw new ForbiddenException('فقط مدیر سامانه می‌تواند تصویر بنر بارگذاری کند');
    }
    this.assertFile(domain, file);
    if (domain === 'organization') {
      const uploaders: Role[] = [Role.SUPER_ADMIN, Role.PARK_MANAGER, Role.GUILD, Role.COMPANY_OFFICER, Role.EMPLOYEE];
      if (!uploaders.includes(actor.role) || (input.parkId && actor.role !== Role.SUPER_ADMIN && !(await this.canReadOrganizationFile(actor, input.parkId)))) {
        throw new ForbiddenException('بارگذاری این فایل برای شما مجاز نیست');
      }
    }

    if (!rules.personalOk && !input.factoryId && !input.parkId && actor.role !== Role.SUPER_ADMIN) {
      throw new BadRequestException('برای این نوع فایل باید شهرک یا واحد صنعتی مشخص شود');
    }

    if (domain !== 'organization') await this.assertScopeAccess(actor, input.parkId, input.factoryId);

    const id = uuidv4().replace(/-/g, '').slice(0, 24);
    const originalName = this.sanitizeFilename(file.originalname);
    const ext = this.extensionFor(originalName, file.mimetype);
    const objectKey = [
      domain,
      actor.id,
      input.parkId || 'personal',
      input.factoryId || 'none',
      `${id}${ext}`,
    ].join('/');

    await this.storage.putObject({
      bucket: rules.bucket,
      objectKey,
      body: file.buffer,
      contentType: file.mimetype,
      meta: {
        'x-amz-meta-original-name': encodeURIComponent(originalName),
        'x-amz-meta-uploader': actor.id,
        'x-amz-meta-domain': domain,
      },
    });

    const asset = await this.prisma.mediaAsset.create({
      data: {
        id,
        objectKey,
        bucket: rules.bucket,
        domain,
        originalName,
        contentType: file.mimetype,
        byteSize: file.size,
        parkId: input.parkId || null,
        factoryId: input.factoryId || null,
        uploadedById: actor.id,
      },
    });

    return this.toDto(asset);
  }

  async getMetadata(actor: AuthenticatedUser, id: string) {
    const asset = await this.prisma.mediaAsset.findUnique({ where: { id } });
    if (!asset) throw new NotFoundException('فایل یافت نشد');
    if (!(await this.canRead(actor, asset))) throw new ForbiddenException('دسترسی به این فایل ندارید');
    return this.toDto(asset);
  }

  async getContent(actor: AuthenticatedUser, id: string) {
    const asset = await this.prisma.mediaAsset.findUnique({ where: { id } });
    if (!asset) throw new NotFoundException('فایل یافت نشد');
    if (!(await this.canRead(actor, asset))) throw new ForbiddenException('دسترسی به این فایل ندارید');
    const buffer = await this.storage.getObjectBuffer(asset.bucket, asset.objectKey);
    return {
      buffer,
      contentType: asset.contentType,
      originalName: asset.originalName,
      byteSize: asset.byteSize,
    };
  }

  /** Guests browse the ads wall, so images of approved ads (and only those) are served without a session. */
  async getPublicAdvertisementImage(id: string) {
    const asset = await this.prisma.mediaAsset.findUnique({ where: { id } });
    if (!asset || asset.domain !== 'advertisement') throw new NotFoundException('فایل یافت نشد');
    const published = await this.prisma.advertisement.count({
      where: { status: AdvertisementStatus.APPROVED, images: { has: id } },
    });
    if (!published) throw new NotFoundException('فایل یافت نشد');
    const buffer = await this.storage.getObjectBuffer(asset.bucket, asset.objectKey);
    return {
      buffer,
      contentType: asset.contentType,
      originalName: asset.originalName,
      byteSize: asset.byteSize,
    };
  }

  /** Image of a banner currently shown in one of the given (enabled) voting-section ad slots. */
  async getPublicAdImage(id: string, slots: string[]) {
    if (!slots.length) throw new NotFoundException('فایل یافت نشد');
    const asset = await this.prisma.mediaAsset.findUnique({ where: { id } });
    if (!asset || asset.domain !== 'banner') throw new NotFoundException('فایل یافت نشد');
    const now = new Date();
    const shown = await this.prisma.dashboardBanner.count({
      where: {
        isActive: true,
        placements: { hasSome: slots },
        OR: [{ desktopImageId: id }, { mobileImageId: id }],
        AND: [
          { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
          { OR: [{ endsAt: null }, { endsAt: { gte: now } }] },
        ],
      },
    });
    if (!shown) throw new NotFoundException('فایل یافت نشد');
    const buffer = await this.storage.getObjectBuffer(asset.bucket, asset.objectKey);
    return { buffer, contentType: asset.contentType, originalName: asset.originalName, byteSize: asset.byteSize };
  }

  async remove(actor: AuthenticatedUser, id: string) {
    const asset = await this.prisma.mediaAsset.findUnique({ where: { id } });
    if (!asset) throw new NotFoundException('فایل یافت نشد');
    const owner = asset.uploadedById === actor.id;
    // The guild sits right under the super admin and reads what the parks and units attach.
    let allowed = owner || actor.role === Role.SUPER_ADMIN || actor.role === Role.GUILD;
    // Park managers may clean up files of their own parks/units only — never banner images or personal files.
    if (!allowed && actor.role === Role.PARK_MANAGER && asset.domain !== 'banner' && (asset.parkId || asset.factoryId)) {
      allowed = await this.assertScopeAccess(actor, asset.parkId, asset.factoryId).then(() => true, () => false);
    }
    if (!allowed) throw new ForbiddenException('حذف این فایل مجاز نیست');

    try {
      await this.storage.removeObject(asset.bucket, asset.objectKey);
    } catch {
      // continue DB cleanup even if object already gone
    }
    await this.prisma.mediaAsset.delete({ where: { id } });
    return { message: 'فایل حذف شد' };
  }

  toDto(asset: {
    id: string;
    domain: string;
    originalName: string;
    contentType: string;
    byteSize: number;
    bucket: string;
    objectKey: string;
    parkId: string | null;
    factoryId: string | null;
    uploadedById: string;
    createdAt: Date;
  }) {
    return {
      id: asset.id,
      domain: asset.domain,
      originalName: asset.originalName,
      contentType: asset.contentType,
      byteSize: asset.byteSize,
      parkId: asset.parkId,
      factoryId: asset.factoryId,
      uploadedById: asset.uploadedById,
      createdAt: asset.createdAt,
      contentPath: `/api/v1/files/${asset.id}/content`,
      url: `/api/v1/files/${asset.id}/content`,
    };
  }
}
