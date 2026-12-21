# راه‌اندازی سایت پشت Cloudflare با HTTPS

خطای **525 (SSL handshake failed)** یعنی Cloudflare با پورت 443 سرور ارتباط گرفته اما ارتباط رمزنگاری‌شده
(TLS) برقرار نشده است. یعنی روی سرور گواهی معتبری برای دامنه نیست، یا روی پورت 443 برنامه‌ای با HTTP
ساده جواب می‌دهد. کانتینر frontend پروژه به‌تنهایی فقط HTTP (پورت 80) دارد. این راهنما HTTPS را با گواهی
رایگان **Cloudflare Origin Certificate** (اعتبار ۱۵ ساله) روی همان کانتینر فعال می‌کند.

## ۱. ساخت گواهی در Cloudflare

1. در داشبورد Cloudflare، دامنه را باز کنید و به **SSL/TLS ← Origin Server** بروید و **Create Certificate** را بزنید.
2. گزینه پیش‌فرض (RSA، دامنه‌های `karum.ir` و `*.karum.ir`، اعتبار ۱۵ سال) را تایید کنید.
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
MEKSS_PUBLIC_URL=https://karum.ir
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
- **DNS:** رکورد `A` دامنه `karum.ir` (و `www` در صورت استفاده) به IP سرور با ابر نارنجی (Proxied) باشد.
- **Network:** گزینه **WebSockets** روشن باشد (برای پلاک‌خوانی زنده).
- پس از عوض شدن لوگو یک بار **Caching ← Configuration ← Purge Everything** بزنید.

## ۶. بررسی

```bash
docker compose -f docker-compose.yml -f docker-compose.ssl.yml ps
curl -k --resolve karum.ir:443:127.0.0.1 https://karum.ir/healthz      # باید ok برگرداند
docker compose -f docker-compose.yml -f docker-compose.ssl.yml logs --tail=50 frontend
```

سپس `https://karum.ir` را در مرورگر باز کنید.

## وقتی سایت دیگری روی سرور پورت 80 و 443 را دارد (مثلاً Caddy)

اگر `docker compose ... up` با خطای `Bind for :::80 failed: port is already allocated` متوقف شد، یعنی
وب‌سرور یک سایت دیگر روی سرور این پورت‌ها را گرفته است. آن را متوقف نکنید. در این حالت همان وب‌سرور
دامنه کاروم را هم سرو می‌کند و کانتینر frontend کاروم به شبکه Docker آن وصل می‌شود
(`docker-compose.proxy.yml`)؛ فایل `docker-compose.ssl.yml` استفاده نمی‌شود. مثال برای Caddy:

```bash
docker ps --format 'table {{.Names}}\t{{.Ports}}' | grep -E ':(80|443)->'          # نام کانتینر، مثلاً my_caddy
docker inspect my_caddy --format '{{range $k, $v := .NetworkSettings.Networks}}{{$k}}{{"\n"}}{{end}}'   # نام شبکه
docker inspect my_caddy --format '{{range .Mounts}}{{.Source}} -> {{.Destination}}{{"\n"}}{{end}}'      # محل Caddyfile
```

1. گواهی را به Caddy بدهید (پوشه `/data` در Caddy یک volume است و با ری‌استارت حفظ می‌شود):
   ```bash
   docker exec my_caddy mkdir -p /data/karoum
   docker cp /etc/ssl/karoum/origin.pem my_caddy:/data/karoum/origin.pem
   docker cp /etc/ssl/karoum/origin.key my_caddy:/data/karoum/origin.key
   ```
2. به انتهای Caddyfile (فایلی روی سرور که به `/etc/caddy/Caddyfile` وصل است) اضافه کنید:
   ```
   karum.ir, www.karum.ir {
   	tls /data/karoum/origin.pem /data/karoum/origin.key
   	reverse_proxy karoum-frontend:80
   }
   ```
3. در `mekss-backend/.env`:
   ```
   MEKSS_PROXY_NETWORK=<نام شبکه Caddy>
   MEKSS_PUBLIC_URL=https://karum.ir
   MEKSS_LOCAL_FRONTEND_PORT=127.0.0.1:5173
   MEKSS_LOCAL_BACKEND_PORT=127.0.0.1:3000
   ```
4. اجرا و بارگذاری دوباره Caddy (اگر پیکربندی خطا داشته باشد، Caddy با همان پیکربندی قبلی می‌ماند):
   ```bash
   cd mekss-backend && docker compose -f docker-compose.yml -f docker-compose.proxy.yml up -d
   docker exec my_caddy caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
   docker exec my_caddy caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile
   ```
5. بررسی: `docker exec my_caddy wget -qO- http://karoum-frontend/healthz` باید `ok` بدهد و
   `curl -k --resolve karum.ir:443:127.0.0.1 https://karum.ir/healthz` هم `ok`. سپس Cloudflare را روی
   **Full (strict)** بگذارید. برای به‌روزرسانی‌های بعدی هم از همین دو فایل compose استفاده کنید.

## بدون Cloudflare: DNS هاست ایران و گواهی رایگان Let's Encrypt

وقتی NS دامنه روی هاست ایران است (مثلاً `ns1.hostiran.net`)، ترافیک از Cloudflare رد نمی‌شود و گواهی Origin کلادفلر
در مرورگر معتبر نیست. Caddy خودش گواهی رایگان Let's Encrypt می‌گیرد و تمدید می‌کند:

1. در پنل DNS هاست ایران، رکورد `A` برای `karum.ir` و `www` (یا CNAME به `karum.ir`) را روی IP سرور بگذارید.
   IP سرور: `curl -4 ifconfig.me` روی خود سرور.
2. پورت‌های 80 و 443 سرور باید از اینترنت (از جمله خارج از ایران) باز باشند؛ Let's Encrypt از خارج بررسی می‌کند.
3. در Caddyfile بلوک دامنه بدون خط `tls` باشد:
   ```
   karum.ir, www.karum.ir {
   	reverse_proxy karoum-frontend:80
   }
   ```
4. بارگذاری دوباره و دیدن نتیجه گرفتن گواهی:
   ```bash
   docker exec my_caddy caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
   docker exec my_caddy caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile
   docker logs --since 5m my_caddy 2>&1 | grep -iE "karum|certificate|acme|error"
   ```
   پیام `certificate obtained successfully` یعنی گواهی گرفته شد. اگر خطای `timeout` یا `connection refused` آمد،
   IP رکورد `A` یا باز بودن پورت‌ها (فایروال سرور و دیتاسنتر) را بررسی کنید.
5. اگر دسترسی بین‌الملل سرور محدود است و Let's Encrypt کار نکرد، یک گواهی SSL معتبر (مثلاً از همان هاست ایران) بگیرید
   و مثل بخش قبل با `tls /مسیر/cert.pem /مسیر/key.pem` به Caddy بدهید.

## اولین ورود: ساخت سوپر ادمین

سرویس `migrate` بعد از migrationها `prisma/bootstrap.ts` را اجرا می‌کند که فقط در اولین اجرا سوپر ادمین
(و در صورت `MEKSS_SEED_DEMO=true` داده‌های دمو) را می‌سازد و در به‌روزرسانی‌های بعدی به دیتا دست نمی‌زند.
در `mekss-backend/.env` بگذارید:

```bash
MEKSS_ADMIN_PHONE=09121234567
MEKSS_ADMIN_PASSWORD=YourStrongPass2026
```

سپس دستور همیشگی `up -d --build` را بزنید و نتیجه را در `docker compose -f docker-compose.yml -f docker-compose.proxy.yml logs migrate`
ببینید. برای ریست پسورد یا وقتی ادمین قبلاً وجود دارد، بخش «ساخت یا ریست دستی سوپر ادمین» در `README.md` ریشه را ببینید.

## راه موقت (بدون گواهی)

اگر فوری به سایت نیاز دارید و گواهی هنوز آماده نیست، در Cloudflare حالت SSL را روی **Flexible**
بگذارید و فقط `MEKSS_LOCAL_FRONTEND_PORT=80` را تنظیم کنید و با دستور معمول (`docker compose up -d --build`)
اجرا کنید. در این حالت مسیر Cloudflare تا سرور رمزنگاری نمی‌شود؛ پس از آماده شدن گواهی به Full (strict)
برگردید.
