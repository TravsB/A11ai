# A11ai — AI-Assisted Accessibility Audit & Remediation Platform

[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-blue.svg)](https://www.typescriptlang.org/)
[![Node.js](https://img.shields.io/badge/Node.js-22.12%2B-green.svg)](https://nodejs.org/)
[![Express](https://img.shields.io/badge/Express-5.0-lightgrey.svg)](https://expressjs.com/)
[![React](https://img.shields.io/badge/React-19-cyan.svg)](https://react.dev/)
[![WCAG](https://img.shields.io/badge/WCAG-2.1%20A%2FAA-purple.svg)](https://www.w3.org/WAI/standards-guidelines/wcag/)

**A11ai** is a web accessibility workspace with an on-demand WCAG page scanner, a live visual adaptation studio, account-backed preferences, and a companion Chrome extension.

---

## ✨ Features

- 🔍 **On-demand WCAG scanner**: Scans a submitted public webpage for checks including image text alternatives, page titles, language, form labels, ARIA roles, contrast, keyboard focus, headings, tables, and target size. Results include severity, WCAG references, and remediation guidance where available.
- 🛡️ **Guarded public-page fetching**: The API validates URLs, DNS results, and redirects to block loopback, private-network, and metadata destinations before fetching pages for scans or the Studio preview.
- 🎨 **Live Studio**: Preview public webpages and apply vision modes, contrast, font scaling, line-height, link emphasis, dyslexia-friendly typography, daltonization, and a reading guide.
- 🎯 **Palette and preferences**: Explore accessible color combinations and save vision preferences locally; sign-in and cross-device preference sync require PostgreSQL.
- 🧩 **Chrome extension**: Build the Manifest V3 extension for per-tab visual adaptations. Firefox support is not included.

### API overview

The API is mounted under `/api`:

| Route | Purpose |
| --- | --- |
| `GET /api/healthz` | Liveness check for local development and uptime monitoring |
| `POST /api/public/scan-preview` | Scan a public page; send JSON such as `{"url":"https://example.com"}` |
| `GET /api/public/proxy?url=...` | Load a validated public page in the Live Studio preview |
| `/api/auth/*` | Register, sign in/out, and check the current account session |
| `/api/preferences` | Read or update the signed-in user's saved vision preferences |

Account and preference routes need a configured PostgreSQL database; the public scan, proxy preview, and health check do not.

---

## 🚀 Quick Start Guide

### Prerequisites

- [Node.js 22.12+](https://nodejs.org/) (required by the repository's Vite version and optional `.env` loading)
- [pnpm 9+](https://pnpm.io/)
- PostgreSQL only if you want account registration/sign-in and server-synced preferences

### 1. Clone & Install

```bash
git clone https://github.com/TravsB/A11ai.git
cd A11ai
corepack enable
corepack prepare pnpm@9.15.0 --activate
pnpm install --frozen-lockfile
```

### 2. Configure environment and database (optional)

Copy `.env.example` to `.env` (`Copy-Item .env.example .env` in PowerShell, or `cp .env.example .env` in macOS/Linux), then edit it as needed. The API reads the repository-root `.env` automatically when it starts.

The frontend, public scan, and preview can run without PostgreSQL. To enable account registration/sign-in and preference sync, uncomment and set `DATABASE_URL` in `.env` to a running PostgreSQL database. Apply the current schema to a new database once:

```bash
pnpm --filter @workspace/db run push
```

Before production deployment, replace the example `SESSION_SECRET` with a long random value. The template leaves `DATABASE_URL` unset by default, so the app is ready to preview without PostgreSQL; account and synced-preference endpoints will report that the database is unavailable until configured.

### 3. Start the web app and API

From the repository root, start the API and frontend together:

```bash
pnpm -r --if-present run dev
```

Open the frontend and Studio at:

- Frontend: http://localhost:5173
- Live Studio: http://localhost:5173/studio
- API health check: http://localhost:5000/api/healthz

The health endpoint is mounted under `/api`; use `/api/healthz` for local checks and uptime monitors. To start packages separately in different terminals:

```bash
pnpm --filter @workspace/api-server run dev
```

```bash
pnpm --filter @workspace/a11ai run dev
```

### 4. Verify, build, and package

Run the API URL-security and WCAG scanner tests:

```bash
pnpm test
```

Check TypeScript and build the frontend, API, and extension package:

```bash
pnpm run typecheck
pnpm run build
```

To package only the Chrome extension:

```bash
pnpm run build:extension
```

The generated archive is `artifacts/a11ai/public/visionadapt-extension.zip`. In Chrome, open `chrome://extensions`, enable Developer mode, select **Load unpacked**, and choose `artifacts/extension/src` for a local development install.

---

## 📁 Repository Structure

```
.
├── artifacts/
│   ├── a11ai/                # React Vite Frontend Application
│   ├── api-server/           # Express API Server & WCAG Scanner Engine
│   └── extension/            # Chrome MV3 Extension Source & ZIP Packager (`pnpm run build:extension`)
├── lib/
│   └── db/                   # Drizzle ORM Database Schemas & Client
├── package.json              # Workspace root configuration
├── .env.example              # Environment variables template
└── README.md                 # Setup, local development, and verification guide
```

---

## 🔐 Security & License

- **Security**: For vulnerability reporting, see `url-validator.ts` security boundaries.
- **License**: MIT License.
