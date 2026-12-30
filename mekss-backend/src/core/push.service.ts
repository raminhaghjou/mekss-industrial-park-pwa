import { BadRequestException, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as webpush from 'web-push';
import { PrismaService } from './prisma.service';
import { SecretBox } from './secret-box';

const VAPID_KEY = 'push_vapid';
const POLL_MS = 4_000;
/** A notification older than this is history, not news: it is never pushed. */
const FRESH_MS = 10 * 60_000;
const MAX_DEVICES_PER_USER = 10;

/**
 * The server posts to whatever address a browser registered, so only the browser vendors' push
 * services are accepted; anything else would let a signed-in user make the server call any host.
 */
const PUSH_HOSTS = [
  /^fcm\.googleapis\.com$/,
  /^android\.googleapis\.com$/,
  /(^|\.)push\.services\.mozilla\.com$/,
  /(^|\.)notify\.windows\.com$/,
  /(^|\.)push\.apple\.com$/,
];

export const isAllowedPushEndpoint = (endpoint: string): boolean => {
  try {
    const url = new URL(endpoint);
    return url.protocol === 'https:' && !url.username && !url.password && (!url.port || url.port === '443')
      && PUSH_HOSTS.some((host) => host.test(url.hostname));
  } catch {
    return false;
  }
};

type Vapid = { publicKey: string; privateKey: string };

/**
 * Web Push for the in-app notifications: whatever creates a Notification row, this delivers it to
 * the person's phones and browsers. Rows are picked up after they are committed, so a rolled-back
 * transaction never rings anyone's phone.
 */
@Injectable()
export class PushService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PushService.name);
  private readonly box: SecretBox;
  private vapid: Vapid | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private running = false;

  constructor(private readonly prisma: PrismaService, private readonly config: ConfigService) {
    this.box = new SecretBox(
      config.get<string>('SETTINGS_ENCRYPTION_KEY')
      || config.get<string>('JWT_ACCESS_SECRET')
      || config.get<string>('JWT_SECRET')
      || 'development-only-change-me',
    );
  }

  onModuleInit(): void {
    if (this.config.get<string>('NODE_ENV') === 'test') return;
    this.timer = setInterval(() => { void this.dispatch(); }, POLL_MS);
    this.timer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  /** The key pair that identifies this server to push services; created once and kept in the database. */
  private async keys(): Promise<Vapid> {
    if (this.vapid) return this.vapid;
    const stored = await this.prisma.appSetting.findUnique({ where: { key: VAPID_KEY } });
    const value = stored?.value as { publicKey?: string; sealed?: string } | undefined;
    const privateKey = value?.sealed ? this.box.decrypt(value.sealed) : null;
    if (value?.publicKey && privateKey) return (this.vapid = { publicKey: value.publicKey, privateKey });

    const fresh = webpush.generateVAPIDKeys();
    const next = { publicKey: fresh.publicKey, sealed: this.box.encrypt(fresh.privateKey) };
    await this.prisma.appSetting.upsert({ where: { key: VAPID_KEY }, create: { key: VAPID_KEY, value: next }, update: { value: next } });
    // Subscriptions made with a lost key can never be used again.
    await this.prisma.pushSubscription.deleteMany({});
    return (this.vapid = fresh);
  }

  async publicKey(): Promise<{ publicKey: string }> {
    return { publicKey: (await this.keys()).publicKey };
  }

  async subscribe(userId: string, input: { endpoint: string; p256dh: string; auth: string }, userAgent?: string) {
    if (!isAllowedPushEndpoint(input.endpoint)) throw new BadRequestException('سرویس اعلان این مرورگر پشتیبانی نمی‌شود');
    const data = { userId, p256dh: input.p256dh, auth: input.auth, userAgent: userAgent?.slice(0, 250) ?? null };
    // One browser has one subscription: signing in as someone else moves it to them.
    await this.prisma.pushSubscription.upsert({ where: { endpoint: input.endpoint }, create: { endpoint: input.endpoint, ...data }, update: data });
    const extra = await this.prisma.pushSubscription.findMany({ where: { userId }, orderBy: { updatedAt: 'desc' }, skip: MAX_DEVICES_PER_USER, select: { id: true } });
    if (extra.length) await this.prisma.pushSubscription.deleteMany({ where: { id: { in: extra.map((item) => item.id) } } });
    return { subscribed: true };
  }

  async unsubscribe(userId: string, endpoint: string) {
    await this.prisma.pushSubscription.deleteMany({ where: { userId, endpoint } });
    return { subscribed: false };
  }

  /** Sends every not-yet-pushed notification; safe to run on several instances at once. */
  async dispatch(): Promise<number> {
    if (this.running) return 0;
    this.running = true;
    let sent = 0;
    try {
      const pending = await this.prisma.notification.findMany({
        where: { pushedAt: null, createdAt: { gt: new Date(Date.now() - FRESH_MS) } },
        orderBy: { createdAt: 'asc' },
        take: 100,
      });
      for (const notification of pending) {
        const claimed = await this.prisma.notification.updateMany({ where: { id: notification.id, pushedAt: null }, data: { pushedAt: new Date() } });
        if (claimed.count !== 1) continue;
        // Only devices of someone who is still signed in: a disabled account, a changed password or
        // a logout ends the session and with it the right to read these on that device.
        const devices = await this.prisma.pushSubscription.findMany({
          where: {
            userId: notification.userId,
            user: { isActive: true, refreshTokens: { some: { revokedAt: null, expiresAt: { gt: new Date() } } } },
          },
        });
        if (!devices.length) continue;
        const { publicKey, privateKey } = await this.keys();
        const payload = JSON.stringify({
          id: notification.id,
          type: notification.type,
          title: notification.title,
          body: notification.body.slice(0, 900),
          url: `/messages?tab=notifications&notification=${notification.id}`,
        });
        await Promise.all(devices.map(async (device) => {
          try {
            await webpush.sendNotification(
              { endpoint: device.endpoint, keys: { p256dh: device.p256dh, auth: device.auth } },
              payload,
              {
                vapidDetails: { subject: this.config.get<string>('MEKSS_PUBLIC_URL') || this.config.get<string>('PUSH_SUBJECT') || 'https://karum.ir', publicKey, privateKey },
                TTL: 24 * 60 * 60,
                urgency: notification.type === 'EMERGENCY' ? 'high' : 'normal',
                timeout: 10_000,
              },
            );
            sent += 1;
          } catch (error) {
            const status = (error as { statusCode?: number }).statusCode;
            if (status === 404 || status === 410) await this.prisma.pushSubscription.deleteMany({ where: { id: device.id } });
            else this.logger.warn(`Push delivery failed (${status ?? (error as Error).message})`);
          }
        }));
      }
    } catch (error) {
      this.logger.warn(`Push dispatch failed: ${error instanceof Error ? error.message : 'unknown error'}`);
    } finally {
      this.running = false;
    }
    return sent;
  }
}
