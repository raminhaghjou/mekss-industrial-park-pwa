# راه‌اندازی سایت پشت Cloudflare با HTTPS

خطای **525 (SSL handshake failed)** یعنی Cloudflare با پورت 443 سرور ارتباط گرفته اما ارتباط رمزنگاری‌شده
(TLS) برقرار نشده است. یعنی روی سرور گواهی معتبری برای دامنه نیست، یا روی پورت 443 برنامه‌ای با HTTP
ساده جواب می‌دهد. کانتینر frontend پروژه به‌تنهایی فقط HTTP (پورت 80) دارد. این راهنما HTTPS را با گواهی
رایگان **Cloudflare Origin Certificate** (اعتبار ۱۵ ساله) روی همان کانتینر فعال می‌کند.

## ۱. ساخت گواهی در Cloudflare

1. در داشبورد Cloudflare، دامنه را باز کنید و به **SSL/TLS ← Origin Server** بروید و **Create Certificate** را بزنید.
2. گزینه پیش‌فرض (RSA، دامنه‌های `karoum.ir` و `*.karoum.ir`، اعتبار ۱۵ سال) را تایید کنید.
3. دو متن نمایش داده می‌شود. **Origin Certificate** را در فایل `origin.pem` و **Private Key** را در
   فایل `origin.key` ذخیره کنید. کلید خصوصی فقط همین یک بار نمایش داده می‌شود.

## ۲. قرار دادن گواهی روی سرور

```bash
sudo mkdir -p /etc/ssl/karoum
sudo nano /etc/ssl/karoum/origin.pem   # متن Origin Certificate را بچسبانید
sudo nano /etc/ssl/karoum/origin.key   # متن Private Key را بچسبانید
sudo chmod 644 /etc/ssl/karoum/origin.pem && sudo chmod 600 /etc/ssl/karoum/origin.key
```

اگر این دو فایل نباشند، nginx بالا نمی‌آید و کل سایت از دسترس خارج می‌شود. پیش از اجرای مرحله ۴ مطمئن
شوید هر دو وجود دارند. مسیر دیگری را می‌توان با `MEKSS_SSL_CERT_DIR` در `.env` تعیین کرد.

## ۳. تنظیم `.env` (در پوشه `mekss-backend`)

```
MEKSS_LOCAL_FRONTEND_PORT=80
MEKSS_PUBLIC_URL=https://karoum.ir
```

## ۴. آزاد بودن پورت‌های 80 و 443 و اجرا

اگر روی سرور برنامه دیگری (nginx یا Apache خود سرور، پنل میزبانی و ...) پورت 80 یا 443 را گرفته باشد،
کانتینر بالا نمی‌آید:

```bash
sudo ss -ltnp | grep -E ':(80|443) '
```

اگر چیزی غیر از `docker-proxy` دیده شد، آن را متوقف کنید (مثلاً `sudo systemctl disable --now nginx`).
سپس:

```bash
cd mekss-backend
docker compose -f docker-compose.yml -f docker-compose.ssl.yml up -d --build
```

از این به بعد برای هر به‌روزرسانی هم همین دستور را بزنید (با هر دو فایل).

## ۵. تنظیم Cloudflare

- **SSL/TLS ← Overview:** حالت را روی **Full (strict)** بگذارید.
- **SSL/TLS ← Edge Certificates:** گزینه **Always Use HTTPS** را روشن کنید.
- **DNS:** رکورد `A` دامنه `karoum.ir` (و `www` در صورت استفاده) به IP سرور با ابر نارنجی (Proxied) باشد.
- **Network:** گزینه **WebSockets** روشن باشد (برای پلاک‌خوانی زنده).
- پس از عوض شدن لوگو یک بار **Caching ← Configuration ← Purge Everything** بزنید.

## ۶. بررسی

```bash
docker compose -f docker-compose.yml -f docker-compose.ssl.yml ps
curl -k --resolve karoum.ir:443:127.0.0.1 https://karoum.ir/healthz      # باید ok برگرداند
docker compose -f docker-compose.yml -f docker-compose.ssl.yml logs --tail=50 frontend
```

سپس `https://karoum.ir` را در مرورگر باز کنید.

## راه موقت (بدون گواهی)

اگر فوری به سایت نیاز دارید و گواهی هنوز آماده نیست، در Cloudflare حالت SSL را روی **Flexible**
بگذارید و فقط `MEKSS_LOCAL_FRONTEND_PORT=80` را تنظیم کنید و با دستور معمول (`docker compose up -d --build`)
اجرا کنید. در این حالت مسیر Cloudflare تا سرور رمزنگاری نمی‌شود؛ پس از آماده شدن گواهی به Full (strict)
برگردید.
