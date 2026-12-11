# ipac storefront

The online store of **ipac** (IPAC Industries LLC): business supplies for Southwest Florida. Catalog, cart, guest checkout, recurring orders and a customer account, in English and Spanish.

The backend is mocked behind a single interface so the store runs today and moves to the real API ([Kart](https://github.com/AIKoders/ecommerce-api-core)) by changing environment variables.

| | |
|---|---|
| Production | https://ipac-ecommerce.aikoders.us |
| Staging | https://ipac-ecommerce-dev.aikoders.us |

## Tech stack

- **Astro 7**, static output, on **Vercel** (`@astrojs/vercel`); on-demand routes (`/api/health`, `/api/kpulse`, and the session routes `/api/auth/verify`, `/api/auth/refresh`, `/api/auth/sign-out`, which answer `404` until the account group is on Kart)
- **Preact** islands and **nanostores** for the interactive parts
- **Tailwind v4** for tokens and utilities, plus the design system's own component classes
- **Bun** as package manager, script runner and test runner
- **TypeScript**, strict

## Getting started

```bash
bun install
```

```bash
bun run dev
```

The dev server runs at http://localhost:4321. Local variables: copy `.env.example` to `.env`, or pull them from Koda (`ipac / storefront / local`).

| Command | What it does |
|---|---|
| `bun run dev` | Dev server |
| `bun run build` | Production build into `.vercel/output` |
| `bun run check` | Type check (`astro check`) |
| `bun test` | Unit tests: pricing, dictionaries, the mock backend |
| `bun run images` | Rebuild `public/media` from `src/assets/media` |
| `bun scripts/build-icons.ts` | Rebuild the favicon and app icons |

## Project structure

```
src/
  pages/
    [...lang]/           every page, once: /… in English, /es/… in Spanish
    api/                 health check and the browser-error relay (on demand)
    og/                  Open Graph cards, drawn at build time
    robots.txt.ts, sitemap.xml.ts, llms.txt.ts, manifest.webmanifest.ts
  layouts/BaseLayout.astro
  components/
    layout/              header, footer, loader
    home/, shop/, ui/    static sections and primitives (.astro)
    islands/             interactive regions (Preact)
    seo/Seo.astro
  lib/
    api/                 the data layer (see below)
    pricing.ts, format.ts, seo.ts, og.ts, media/
    kpulse/              maintenance gate and error reporting
  stores/                cart, session, header panels, loader (nanostores)
  i18n/                  locales/{en,es}/<namespace>.json and helpers
  styles/                global.css (tokens) and one sheet per area
  scripts/               small page scripts: header, hero, reveal, loader
  config/                env, site constants, hashed inline scripts
public/media/            responsive image variants
test/
```

## The data layer

Everything the store reads or writes goes through one interface:

```ts
import { getApi } from '@/lib/api';

const api = getApi(locale);
const product = await api.catalog.getProduct(handle);
const cart = await api.cart.addLines([{ variantId, quantity: 2 }]);
```

| File | Role |
|---|---|
| `src/lib/api/domain/` | The storefront's domain model, one file per area |
| `src/lib/api/ports/` | One port per area (catalog, content, cart, checkout, orders, auth, account, contact, newsletter, store); `StorefrontApi` is their union |
| `src/lib/api/adapters/mock/` | A backend in the browser: fixtures plus `localStorage`, with the business rules a backend owns (volume tiers, recurring discount, shipping, tax) |
| `src/lib/api/adapters/kart/` | The adapter for Kart: `X-Kart-Key`, `Accept-Language`, problem+json errors, cursor lists, idempotency keys |
| `src/lib/api/composition/` | Picks mock or Kart per group from `PUBLIC_API_<GROUP>`; `plan.ts` holds the groups and the rules between them |
| `src/lib/api/index.ts` | `getApi()` and `apiPlan`, the only public door |
| `src/lib/api/server.ts` | The server-only door, used only by `src/pages/api/**` and `src/middleware.ts` |

Pages, islands and stores never import an adapter or a fixture, and never compute a total: they render what the API returns.

### Moving from the mock to Kart

The switch is per group, not all at once. The groups are `store`, `account` (sign-in, account, newsletter), `shop` (catalog, cart, checkout options), `orders`, `content` and `forms` (contact).

1. Set `PUBLIC_API_URL` (the store surface, `…/store/v1`) and `PUBLIC_KART_KEY` (`pk_…`) in Koda for the environment.
2. Set `PUBLIC_API_<GROUP>=kart` for the group. Unset means `mock`. The config refuses a plan that cannot work: a group that is not in `KART_READY` (`src/lib/api/composition/plan.ts`, empty until a group is verified against Kart), `shop` without `account` and `orders` on Kart, `orders` without `shop` and `account` on Kart, a Kart group without `PUBLIC_API_URL` and `PUBLIC_KART_KEY`, or the retired `PUBLIC_API_MODE=http`. (Phase 1 prerequisite: the account port is split before `account` can go to Kart alone.)
3. Check `src/lib/api/adapters/kart/routes.ts` and the `mappers` against Kart's OpenAPI: they are the only code that knows the wire format.
4. Deploy. The adapter a group does not use, and the mock fixtures when nothing uses the mock, are left out of the bundle.

Catalog pages are prerendered, so with a live backend a catalog change needs a new build; switching those routes to ISR is a one-line change in `astro.config.ts` (`adapter: vercel({ isr: … })`).

### Editing the mock catalog

Fixtures are in `src/lib/api/adapters/mock/fixtures/*.json`, with text as `{ "en": …, "es": … }`. Store-level settings (free-delivery threshold, tax rate, shipping rates, contact details, social links) are in `store.json`. Contact fields left as `null` are hidden on the site.

## Environment variables

Values live in **Koda**: project `ipac`, system `storefront`, environments `production`, `staging`, `development` (Vercel previews) and `local`. Koda syncs them to the Vercel project both ways, automatically: `production` → Production, `staging` → the custom environment `staging`, `development` → Preview and Development. Change a value in Koda, not in Vercel.

| Variable | Where | Purpose |
|---|---|---|
| `PUBLIC_SITE_URL` | build, browser | Canonical origin. Previews fall back to their Vercel URL |
| `PUBLIC_APP_ENV` | build, browser | `production`, `staging` or `development` |
| `PUBLIC_INDEXABLE` | build | `true` only in production; everything else sends `noindex` |
| `PUBLIC_API_STORE`, `PUBLIC_API_ACCOUNT`, `PUBLIC_API_SHOP`, `PUBLIC_API_ORDERS`, `PUBLIC_API_CONTENT`, `PUBLIC_API_FORMS` | build, browser | `mock` (default) or `kart`, one per group |
| `PUBLIC_API_URL` | build, browser | Kart store surface (any group on Kart) |
| `PUBLIC_KART_KEY` | build, browser | Kart publishable key, `pk_…` (any group on Kart) |
| `KPULSE_URL` | server | KPulse address |
| `KPULSE_ENVIRONMENT` | server | Environment reported to KPulse |
| `KPULSE_KEY` | server, secret | KPulse ingest key for error reports |

The schema that validates them at build time is in `astro.config.ts` (`env.schema`).

## Environments and deploys

Vercel project `ipac-ecommerce` (team `aikoders`), connected to this repository.

| | Domain | Branch | Vercel environment |
|---|---|---|---|
| Production | ipac-ecommerce.aikoders.us | `main` | Production |
| Staging | ipac-ecommerce-dev.aikoders.us | `dev` | custom environment `staging` |
| Preview | per-branch `*.vercel.app` | any other | Preview |

Vercel Authentication (Deployment Protection) is off for this project, so the staging domain opens without a Vercel login; with the team default it stayed behind the login even on its custom domain. Staging and previews are never indexed (`PUBLIC_INDEXABLE=false`, `robots.txt` disallows everything, and `vercel.json` adds `X-Robots-Tag: noindex` on those hosts) and sit behind the same firewall as production.

Pushing a branch deploys it. From a machine:

```bash
vercel deploy --prod --scope aikoders
```

```bash
vercel deploy --target=staging --scope aikoders
```

Firewall rules and how to apply them: [docs/FIREWALL.md](docs/FIREWALL.md).

## Monitoring (KPulse)

Project `ipac`, component `storefront` at https://kpulse.aikoders.us/projects/ipac.

- **Uptime**: monitors on the home page (keyword) and `/api/health` in production and staging, plus the production SSL certificate.
- **Errors**: server errors (middleware) and uncaught browser errors (through `/api/kpulse`, which holds the key) arrive as app lines.
- **Maintenance mode**: a KPulse maintenance window closes the site. On-demand routes are gated in `src/middleware.ts`; prerendered pages load KPulse's page script.
- **Deploys**: the component's Production and Staging environments are linked to the Vercel project, so every deploy shows on its page and charts.
- **Requests and analytics**: the Vercel log drain `KPulse · IPAC Storefront` delivers every request and function line to the source `IPAC Storefront · Vercel`, signed. The drain leaves out `/_astro` and `/media`, the source leaves out `/api/health`. Nothing is sent from the pages for this.

## SEO

Per-page titles and descriptions in both languages, canonical and `hreflang` links, Open Graph and Twitter cards with a generated image per page, JSON-LD (`Organization`, `WebSite` with search, `BreadcrumbList`, `Product` with offers, `BlogPosting`, `FAQPage`), `sitemap.xml`, `robots.txt` and `llms.txt`.

Ratings and reviews in the mock catalog are sample data, so they are never published as structured data.

## Before launch

- Fill the business details in `store.json` (phone, email, warehouse address, social profiles) or serve them from the API.
- Replace the sample reviews on the home page and product pages with real ones.
- Connect a payment provider: the checkout's card fields are a demo and never read or send card data.

---

Site by [AIKODERS LLC](https://aikoders.tech)
