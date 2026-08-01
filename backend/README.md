# Trends Bird - E-Commerce Admin Dashboard

Backend API for the Trends Bird e-commerce admin dashboard.

## Tech Stack

- **Runtime:** Node.js v24
- **Framework:** NestJS
- **Language:** TypeScript
- **Database:** PostgreSQL 17
- **ORM:** Prisma 5.22.0
- **Auth:** JWT (Access Token + Refresh Token)

## Setup

### Prerequisites
- Node.js v24
- PostgreSQL 17

### Installation

```bash
npm install
```

### Environment Variables

Copy `.env.example` to `.env` and fill in the values:

```bash
cp .env.example .env
```

Required variables:

DATABASE_URL="postgresql://postgres:YOUR_PASSWORD@localhost:5432/trendsbird?schema=public"
JWT_SECRET=your_jwt_secret
JWT_REFRESH_SECRET=your_jwt_refresh_secret


### Database Setup

```bash
# Run migrations
npx prisma migrate deploy

# Seed database
npm run seed
```

### Run the Application

```bash
# Development
npm run start:dev

# Production
npm run start:prod
```

Server runs on `http://localhost:3000`

## Seeded Credentials

### Super Administrator (Full Access)
- **Email:** superadmin@trendsbird.com
- **Password:** superadmin123

### Catalog Manager (Limited Access)
- **Email:** catalog@trendsbird.com
- **Password:** catalog123

## Token Strategy

Using **Bearer Token** (Authorization header). The frontend stores tokens in localStorage:
- `accessToken` — expires in 15 minutes
- `refreshToken` — expires in 7 days, rotated on every refresh

No cookies used. CORS configured for `http://localhost:3001`.

## Design Decisions

- **Role change** takes effect on the **next request** (JWT contains permissions at issue time)
- **User delete** is a **hard delete**
- **Permission delete** cascades to role_permissions (roles lose the permission)
- **Category delete** refused if children or products exist
- **Brand delete** refused if products reference it
- **Media delete** refused if attached to a product

## Module Status

| Module | Status |
|--------|--------|
| Authentication | ✅ Complete |
| Permission | ✅ Complete |
| Role | ✅ Complete |
| User | ✅ Complete |
| Media | ✅ Complete |
| Category | ✅ Complete |
| Brand | ✅ Complete |
| Attribute | ✅ Complete |
| Product | ✅ Complete |

## API Routes

Base URL: `/api`

| Module | Routes |
|--------|--------|
| Auth | POST /auth/login, POST /auth/refresh, POST /auth/logout, GET /auth/session |
| Permission | GET/POST /permissions/groups, GET/PATCH/DELETE /permissions/groups/:id, GET /permissions/all |
| Role | GET/POST /roles, GET/PATCH/DELETE /roles/:id, POST /roles/:id/grant-all |
| User | GET/POST /users, GET/PATCH/DELETE /users/:id, PATCH /users/:id/activate, PATCH /users/:id/deactivate |
| Media | GET /media, POST /media/upload, GET/PATCH/DELETE /media/:id |
| Category | GET/POST /categories, GET /categories/tree, GET/PATCH/DELETE /categories/:id |
| Brand | GET/POST /brands, GET/PATCH/DELETE /brands/:id |
| Attribute | GET/POST /attributes, GET/PATCH/DELETE /attributes/:id, POST/PATCH/DELETE /attributes/:id/values/:valueId |
| Product | GET/POST /products, GET/PATCH/DELETE /products/:id |

## Known Issues

- Upload files are stored locally in `/uploads` folder — in production should use cloud storage
- Node.js v24 with Prisma 7 compatibility issue — downgraded to Prisma 5.22.0