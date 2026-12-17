# Karoum Industrial Park Management System - Backend

A comprehensive, production-ready backend API for managing industrial parks, built with NestJS, PostgreSQL, and Prisma.

## Features

### 🔐 Authentication & Authorization
- JWT-based authentication with refresh tokens
- OTP verification via SMS (Kaveh Negar integration)
- Role-based access control (RBAC) with 5 user roles
- Multi-tenant architecture support

### 🏭 Factory & Park Management
- Complete factory CRUD operations
- Park management with multi-tenant support
- Employee management
- Service request handling

### 🚪 Gate Pass System
- Digital gate passes with QR codes
- Vehicle and personnel tracking
- Real-time status updates
- Approval workflows

### 💰 Invoice & Payment System
- Automated invoice generation
- ZarinPal payment gateway integration
- Payment tracking and notifications
- Overdue payment handling

### 📢 Communication System
- **Announcements**: Broadcast messages to specific roles/parks
- **Advertisements**: Promotional content management
- **Emergency Alerts**: Critical notifications with SMS/push
- **Internal Messaging**: User-to-user messaging

### 📊 Analytics & Reporting
- Real-time dashboard analytics
- Comprehensive reporting system
- Usage statistics and trends
- Performance metrics

### 🛡️ Security Features
- Rate limiting
- Input validation and sanitization
- SQL injection protection
- XSS protection
- CORS configuration
- Security headers

### 🚀 Performance & Scalability
- Redis caching
- Bull queue for background jobs
- Database connection pooling
- API pagination
- Optimized queries

## Technology Stack

- **Framework**: NestJS 10
- **Language**: TypeScript
- **Database**: PostgreSQL 15
- **ORM**: Prisma 5
- **Authentication**: JWT, Passport
- **Queue**: Bull (Redis)
- **Cache**: Redis
- **SMS Service**: Kaveh Negar
- **Payment Gateway**: ZarinPal
- **File Storage**: MinIO
- **Monitoring**: Health checks
- **Testing**: Jest, Supertest
- **Documentation**: Swagger/OpenAPI

## Project Structure

```
src/
├── auth/                 # Authentication & Authorization
├── factory/              # Factory management
├── gate-pass/            # Gate pass system
├── invoice/              # Invoice & payments
├── message/              # Internal messaging
├── request/              # Service requests
├── announcement/         # Announcements
├── advertisement/        # Advertisements
├── emergency/            # Emergency alerts
├── analytics/            # Analytics & reporting
├── shared/               # Shared utilities
│   ├── services/         # Shared services
│   ├── constants/        # Application constants
│   ├── utils/            # Utility functions
│   └── decorators/       # Custom decorators
└── app.module.ts         # Root module
```

## Installation

### Prerequisites

- Node.js 18+
- PostgreSQL 15+
- Redis 7+
- MinIO (for file storage)

### Setup

1. **Clone the repository**
   ```bash
   git clone <repository-url>
   cd mekss-backend
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Environment configuration**
   ```bash
   cp .env.example .env
   ```
   
   Update the `.env` file with your configuration:
   ```env
   # Application
   NODE_ENV=development
   PORT=3000
   
   # Database
   DATABASE_URL="postgresql://username:password@localhost:5432/mekss"
   
   # Redis
   REDIS_HOST=localhost
   REDIS_PORT=6379
   REDIS_PASSWORD=
   
   # JWT
   JWT_SECRET=your-jwt-secret
   JWT_REFRESH_SECRET=your-refresh-secret
   
   # SMS Service (Kaveh Negar)
   KAVEH_NEGAR_API_KEY=your-api-key
   KAVEH_NEGAR_SENDER=your-sender-number
   
   # Payment Gateway (ZarinPal)
   ZARINPAL_MERCHANT_ID=your-merchant-id
   ZARINPAL_CALLBACK_URL=http://localhost:3000/api/v1/payment/callback
   
   # File Storage (MinIO)
   MINIO_ENDPOINT=localhost
   MINIO_PORT=9000
   MINIO_ACCESS_KEY=minioadmin
   MINIO_SECRET_KEY=minioadmin
   MINIO_BUCKET_NAME=mekss-files
   
   # Email (Optional)
   SMTP_HOST=smtp.gmail.com
   SMTP_PORT=587
   SMTP_USERNAME=your-email
   SMTP_PASSWORD=your-password
   ```

4. **Database setup**
   ```bash
   npx prisma generate
   npx prisma migrate dev
   npx prisma db seed   # create-only: admin 09120000000 + demo data once; safe to re-run
   ```

5. **Run the application**
   ```bash
   # Development
   npm run start:dev
   
   # Production
   npm run build
   npm run start:prod
   ```

## API Documentation

Once the application is running, visit:
- Swagger UI: `http://localhost:3000/api`
- Health Check: `http://localhost:3000/health`

## Testing

```bash
# Unit tests
npm run test

# E2E tests
npm run test:e2e

# Test coverage
npm run test:cov
```

## Docker Deployment

### Using Docker Compose

1. **Build and run**
   ```bash
   docker-compose up -d
   ```

2. **Stop services**
   ```bash
   docker-compose down
   ```

### Production Deployment

1. **Build the image**
   ```bash
   docker build -t mekss-backend .
   ```

2. **Run the container**
   ```bash
   docker run -d \
     --name mekss-backend \
     -p 3000:3000 \
     --env-file .env \
     mekss-backend
   ```

## Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `NODE_ENV` | Environment mode | `development` |
| `PORT` | Application port | `3000` |
| `DATABASE_URL` | PostgreSQL connection string | - |
| `REDIS_HOST` | Redis host | `localhost` |
| `REDIS_PORT` | Redis port | `6379` |
| `JWT_SECRET` | JWT secret key | - |
| `JWT_REFRESH_SECRET` | JWT refresh secret | - |
| `KAVEH_NEGAR_API_KEY` | SMS service API key | - |
| `ZARINPAL_MERCHANT_ID` | Payment gateway merchant ID | - |
| `ANPR_SERVICE_URL` | Python ANPR service (engine A); unset = Node engine only | - |
| `ANPR_LIVE_TIMEOUT_MS` | Per-frame timeout for engine A (min 1000; falls back to `ANPR_TIMEOUT_MS`) | `1500` |
| `ANPR_PHOTO_TIMEOUT_MS` | Timeout for still photos (multi-scale + tiled detection) | `8000` |
| `ANPR_NODE_QUEUE` | Requests waiting for a free engine-B slot before "busy" | `6` |
| `ANPR_NODE_WARMUP` | Load and warm engine B at startup | `true` |
| `ANPR_BREAKER_FAILURES` / `ANPR_BREAKER_COOLDOWN_MS` | Failover to engine B and re-probe delay | `3` / `30000` |
| `ANPR_MODEL_DIR` | ONNX models for engine B | `./models/iran-plate` |
| `ANPR_AUDIT_IMAGES` | Store plate-read frames in MinIO | `true` |
| `ANPR_AUDIT_RETENTION_DAYS` / `ANPR_AUDIT_ROW_RETENTION_DAYS` | Image / row retention | `90` / `365` |
| `ASSEMBLIES_ENABLED` | Default for the general-assemblies switch (سامانه مجامع); the super admin overrides it in Settings without a restart; off = routes 404 and UI hidden. See `docs/ASSEMBLIES.md` | `false` |
| `MELIPAYAMAK_PATTERN_<KEY>` | Optional Melipayamak pattern code (bodyId) per message; the admin panel (Settings → SMS) takes precedence. Texts and keys: `docs/SMS-TEMPLATES.md` | empty (text from the sender line) |
| `ASSEMBLY_PORTAL_TTL_HOURS` | Maximum lifetime of an assembly SMS sign-in (also ends with the session) | `12` |
| `MEKSS_ADMIN_PHONE` / `MEKSS_ADMIN_PASSWORD` / `MEKSS_ADMIN_NAME` / `MEKSS_ADMIN_EMAIL` | First-run super admin, created by `prisma/bootstrap.ts` (run by the compose `migrate` service) only while no active super admin exists; empty password = one-time temporary password in the `migrate` log. Reset: `prisma/bootstrap.ts admin` | empty (no admin created) |
| `MEKSS_SEED_DEMO` / `MEKSS_SEED_DEMO_PASSWORD` | Create the demo park, factory and users once (marker in `AppSetting` `bootstrap`); never re-seeded | `false` / generated |

## API Endpoints

### Authentication
- `POST /api/v1/auth/register` - Register new user
- `POST /api/v1/auth/login` - User login
- `POST /api/v1/auth/refresh` - Refresh token
- `POST /api/v1/auth/verify-otp` - Verify OTP
- `POST /api/v1/auth/logout` - User logout

### Factories
- `GET /api/v1/factories` - List factories
- `POST /api/v1/factories` - Create factory
- `GET /api/v1/factories/:id` - Get factory details
- `PUT /api/v1/factories/:id` - Update factory
- `DELETE /api/v1/factories/:id` - Delete factory
- `POST /api/v1/factories/:id/suspend` (`{ reason }`) / `POST /api/v1/factories/:id/unsuspend` - Suspend or reactivate a unit (super admin, or the manager of its park). A suspended unit cannot issue gate passes or submit requests; reading, paying invoices and messaging stay available.

Owners with several units send the active unit in the `X-Factory-Id` header. The auth guard accepts it only for a unit the owner actually owns (otherwise it is ignored), and every factory-scoped query is narrowed to that unit. `GET /factories` itself is never narrowed, so the unit picker always lists all owned units.

### Gate Passes
- `GET /api/v1/gate-passes` - List gate passes
- `POST /api/v1/gate-passes` - Create gate pass
- `GET /api/v1/gate-passes/:id` - Get gate pass details
- `PUT /api/v1/gate-passes/:id` - Update gate pass
- `POST /api/v1/gate-passes/:id/approve` - Approve gate pass
- `POST /api/v1/gate-passes/:id/reject` - Reject gate pass

### Invoices
- `GET /api/v1/invoices` - List invoices
- `POST /api/v1/invoices` - Create invoice
- `GET /api/v1/invoices/:id` - Get invoice details
- `PUT /api/v1/invoices/:id` - Update invoice
- `POST /api/v1/invoices/:id/pay` - Pay invoice
- `GET /api/v1/invoices/import/template?category=CHARGE|PLATFORM&target=FACTORY|PARK` - Excel template
- `POST /api/v1/invoices/import?target=FACTORY|PARK&dryRun=true|false` (multipart `file`) - Preview (`dryRun=true`) or commit an Excel import
- `GET /api/v1/invoices/:id/adjustments` - Change history (discount, installments, settlement, due-date extension)
- `POST /api/v1/invoices/:id/discount` | `/installments` | `/settle` | `/extend-due` - Invoice operations (super admin / park manager)

#### Invoice lines
An invoice is a list of lines (`InvoiceItem`); `totalAmount` is always the sum of its lines.
- Charge invoices (park manager → unit): water, sewage, renovation/repair share, share debt, other.
- Platform invoices (super admin → park or unit): entrance fee, monthly membership, other.
- An "other" line needs a title.

#### Excel import
1. Download the template. The units sheet is keyed by the 11-digit **national ID of the unit**; the parks sheet is keyed by the **exact park name**.
2. Fill one row per invoice:
   - Amounts in Rials. Persian digits and thousands separators are accepted.
   - Due date in the Jalali calendar, e.g. `1405/07/30`, today or later.
   - Daily late penalty is optional.
3. Upload with `dryRun=true` to get a row-by-row preview with errors.
4. Commit only when every row is valid. The whole file is written in one transaction, and the same file (by hash) cannot be imported twice.

#### Late penalty rule
The daily penalty counts calendar days after the due date. When the due date is extended, `penaltyStartsAt` keeps the original anchor if the invoice was already late. The penalty therefore keeps running, and an extension only moves the payment deadline. The unit dashboard shows the open debt, the nearest due date and the days left or overdue.

### Requests
- `GET /api/v1/requests` - List requests
- `POST /api/v1/requests` - Create request
- `GET /api/v1/requests/:id` - Get request details
- `PUT /api/v1/requests/:id` - Update request
- `POST /api/v1/requests/:id/approve` - Approve request
- `POST /api/v1/requests/:id/reject` - Reject request

### Announcements
- `GET /api/v1/announcements` - List announcements
- `POST /api/v1/announcements` - Create announcement
- `GET /api/v1/announcements/:id` - Get announcement details
- `PUT /api/v1/announcements/:id` - Update announcement
- `DELETE /api/v1/announcements/:id` - Delete announcement

### Emergency Alerts
- `GET /api/v1/emergency` - List emergency alerts
- `POST /api/v1/emergency` - Create emergency alert
- `GET /api/v1/emergency/:id` - Get emergency details
- `PUT /api/v1/emergency/:id` - Update emergency
- `POST /api/v1/emergency/:id/action` - Take action on emergency
- `POST /api/v1/emergency/:id/resolve` (`{ note? }`) - Stop the alarm for everyone. Only the reporter, a manager of the alert's park, or a super admin may do this; every alert in the API response carries `canResolve` for the current user. Guards can only acknowledge. Employees may raise alerts.

### Dashboard banners
- `GET /api/v1/banners/active` - Active banners for the caller's park (global banners have no park), filtered by schedule
- `GET|POST /api/v1/banners/managed`, `PUT|DELETE /api/v1/banners/managed/:id` - Super admin management
- `POST /api/v1/banners/:id/click` - Click counter

Each banner has a desktop image (recommended 1920×480, 4:1) and a mobile image (1080×540, 2:1), uploaded to the `banner` file domain. Links may only be `https://…` or an in-app path `/…`.

### Gate pass wallet
`GET /api/v1/settings/gate-pass-wallet` and `PATCH` (super admin only, global). When `requireWalletBalance` is off, no fee is charged and the wallet menu is hidden from park managers. Unit owners always keep the wallet page.

#### Wallet top-up endpoints
- **`POST /api/v1/factories/:id/wallet/pay`** `{ amount }` (whole Rials, 10,000 to 2,000,000,000)
  - Starts an online top-up and records a `WalletTopUp` row with status `INITIATED`.
  - Returns `paymentUrl`.
- **`GET /api/v1/wallet/payment/callback`** (public gateway callback)
  - Verifies the payment and credits the wallet exactly once.
  - Redirects to `${FRONTEND_URL}/factory/wallet?topup=success|failed`.
  - The callback URL is `ZARINPAL_WALLET_CALLBACK_URL`. If that is unset, it is derived from the origin of `ZARINPAL_CALLBACK_URL`.
  - The mock provider is refused when `NODE_ENV=production`, unless `PAYMENT_ALLOW_MOCK=true`.
- **`POST /api/v1/factories/:id/wallet/top-up`** (park manager or super admin)
  - Records a manual credit as a `MANUAL` / `VERIFIED` top-up.
- **`GET /api/v1/factories/:id/wallet`**
  - Returns the balance, fee, `passesRemaining` and the latest 30 top-ups.

### Analytics
- `GET /api/v1/analytics/dashboard` - Get dashboard data
- `GET /api/v1/analytics/factories` - Factory analytics
- `GET /api/v1/analytics/gate-passes` - Gate pass analytics
- `GET /api/v1/analytics/invoices` - Invoice analytics
- `GET /api/v1/analytics/reports` - Generate reports

### Live plate recognition (ANPR)
Guards, park managers and super admins only.

- Socket.IO namespace `/anpr` (JWT in `auth.token`, `sessionId` in handshake auth)
  - `frame` `{ seq, image: <JPEG bytes> }` → ack `{ seq, state, candidates, fused, decision? }` (or `{ dropped: true }` when a newer frame superseded it)
  - `session:reset`, `read:confirm`; server events `frame:result`, `plate:candidate`, `plate:locked`, `error`
  - Limits: 8 fps and 400 KB per frame; the newest frame always wins
- REST fallback (same semantics, used when WebSockets are blocked):
  - `POST /api/v1/anpr/recognize?sessionId=&mode=live|photo` (raw `image/jpeg` body, ≤2 MB)
  - `POST /api/v1/anpr/sessions/:sessionId/reset`
  - `POST /api/v1/anpr/match` (plate read on-device or typed by the guard)
  - `POST /api/v1/anpr/reads/:id/confirm` (guard confirmation / correction for the audit log)
  - `GET /api/v1/anpr/status`

Engines: `ANPR_SERVICE_URL` (Python `mekss-anpr`, default) with automatic failover to the in-process
`onnxruntime-node` engine after `ANPR_BREAKER_FAILURES` consecutive failures; engine A is re-probed after
`ANPR_BREAKER_COOLDOWN_MS`. Engine B needs the ONNX models in `ANPR_MODEL_DIR` (the compose file shares the
`anpr-models` volume). Its recogniser input is an exact TypeScript port of the Python `prep_crnn`
(`src/anpr/engines/crnn-prep.ts`, tested against `shared/anpr/crnn-prep.opencv.json`), so both engines read
plates the same way. A plate locks after multi-frame agreement (≥3 frames at fused confidence ≥0.97), then
it is matched against open gate passes (exact → N-best → confusable-weighted fuzzy). Every decision is written
to `PlateReadEvent`; frames and plate crops go to the MinIO bucket `plate-reads` and are purged after
`ANPR_AUDIT_RETENTION_DAYS`.

## User Roles & Permissions

### Admin
- Full system access
- User management
- System configuration
- Analytics and reporting

### Park Manager
- Park-specific management
- Factory oversight
- Service request approval
- Emergency management

### Factory Owner
- Factory management
- Employee management
- Gate pass requests
- Invoice viewing

### Security Guard
- Gate pass verification
- Emergency alerts
- Announcement viewing

### Government Official
- Read-only access to all data
- Analytics and reporting
- Compliance monitoring

## Monitoring & Logging

The application includes:
- Health check endpoints
- Request logging
- Error tracking
- Performance monitoring
- Security event logging

## Security Best Practices

1. **Authentication**
   - Strong password requirements
   - JWT token rotation
   - OTP verification
   - Session management

2. **Authorization**
   - Role-based access control
   - Resource-level permissions
   - API endpoint protection

3. **Data Protection**
   - Input validation
   - SQL injection prevention
   - XSS protection
   - Sensitive data encryption

4. **Infrastructure**
   - HTTPS enforcement
   - Rate limiting
   - CORS configuration
   - Security headers

## Contributing

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add some amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## License

This project is licensed under the MIT License - see the LICENSE file for details.

## Support

For support and questions:
- Create an issue in the GitHub repository
- Contact the development team
- Check the documentation

## Roadmap

- [ ] Mobile app API optimization
- [ ] Advanced analytics features
- [ ] AI-powered insights
- [ ] Integration with IoT devices
- [ ] Multi-language support
- [ ] Advanced reporting tools

---

**Karoum Industrial Park Management System** - Empowering industrial parks with modern technology.
