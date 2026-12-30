# Contractor AI Pipeline

An open-source sales pipeline and mini-CRM for US home remodeling and construction contractors. Leads arrive from a website form, a chat widget, or inbound email. A qualifier scores each lead, hot leads get a booking link, the shop can send a free-estimate PDF, and quiet leads get calm follow-ups.

Built by [Iker Gurdian](https://thenortastudio.com) at NORTA Studio as a portfolio project.

## The problem

Remodeling shops lose jobs in the gap between “someone filled out the form” and “someone called them back.” Inquiries land in email, texts, and sticky notes. Estimates go out as rough numbers. Follow-up depends on whoever remembers.

## The solution

Contractor AI Pipeline keeps the whole path in one place:

1. Capture the lead from the website, chat, or email.
2. Ask project type, scope, budget, timeline, location, and whether they own the home.
3. Score the lead hot, warm, or cold with a short rationale.
4. Send hot leads a site-visit booking link.
5. Build a free estimate from the price book and email a PDF.
6. Follow up on day 2, 5, and 10 unless the lead replies.
7. Give the owner a daily list of who to call.

The live qualifier uses Meta Llama 3.1 8B Instruct on Cloudflare Workers AI, through the still-active `@cf/meta/llama-3.1-8b-instruct-fast` model id. The original `@cf/meta/llama-3.1-8b-instruct` id was deprecated on May 30, 2026, and the Workers AI binding rejects it. The model sits behind a provider interface, so another open model can replace it without rewriting the CRM. Email uses the same pattern: Resend when a key is present, otherwise the demo logs every message.

## Architecture

```mermaid
flowchart LR
  Form[Website form] --> API[Cloudflare Worker API]
  Chat[Chat widget] --> API
  Email[Inbound email] --> API
  WA[WhatsApp adapter stub] -.-> API
  API --> DO[(Durable Object SQLite)]
  API -.-> D1[(Optional D1 adapter)]
  API --> AI[Workers AI Llama 3.1]
  API --> PDF[Estimate PDF]
  API --> Mail[Email provider]
  Cron[Hourly and daily cron] --> API
  Owner[Contractor dashboard] --> API
```

## Features

- Embeddable lead form and chat widget
- Inbound email parser that opens or updates a lead
- WhatsApp channel interface, stubbed for a later provider
- Conversational qualifier and deterministic hot / warm / cold scoring
- Configurable line-item price book, waste, and tax
- Free-estimate PDF emailed to the client
- Cal.com or Calendly booking URL for hot leads
- Follow-up sequence that stops on reply and can move a silent new lead to Qualified
- Daily owner digest
- Kanban pipeline: New, Qualified, Estimate sent, Visit booked, Won, Lost
- Lead detail with conversation, score, and estimates
- Metrics for leads, qualification rate, estimates sent, pipeline value, and win rate
- Seeded Austin remodeling demo data

## Screenshots

![Pipeline dashboard](docs/screenshots/pipeline.png)

![Lead detail](docs/screenshots/lead-detail.png)

![Demo website with chat](docs/screenshots/site-chat.png)

## Quick start

Requirements: Node.js 20+ and npm.

```bash
npm install
npm run css
npx wrangler dev --local --port 8787
```

Local Wrangler stores the CRM in a SQLite-backed Durable Object. D1 is optional: set `STORAGE` to `d1` and bind a `DB` database if you want that adapter instead.

Open [http://127.0.0.1:8787](http://127.0.0.1:8787) for the CRM and [http://127.0.0.1:8787/site.html](http://127.0.0.1:8787/site.html) for the contractor website with the form and chat widget.

A Node demo server is also included for hosts that run a normal Node process:

```bash
npm start
```

That server keeps the same CRM flows and sample data. It uses the scripted qualifier and logs email instead of calling Workers AI.

```bash
npm test
```

## Demo script

1. Open the demo website and send the request form, or chat through project, scope, budget, timeline, ZIP, and homeowner.
2. In the CRM, open the new lead and confirm the score and booking link.
3. On Capture desk, parse the sample inbound email.
4. On Free estimate, enter quantities and generate the PDF.
5. Run follow-ups and the daily digest from the dashboard.
6. Move a card across the pipeline and check the metrics.

Use **Reset sample data** to restore the seeded shop.

## Configuration

Copy `.env.example` to `.dev.vars` for local secrets. Do not commit real keys.

| Name | Purpose |
| --- | --- |
| `RESEND_API_KEY` | Optional. Sends real email through Resend. |
| `INBOUND_EMAIL_SECRET` | Required shared secret for `POST /api/inbound/email`. Send it in the `x-inbound-secret` header. |
| `BOOKING_URL` | Fallback site-visit URL. The dashboard setting wins when saved. |
| `LLM_MODEL` | Workers AI model id. Default `@cf/meta/llama-3.1-8b-instruct-fast`. |
| `DEMO_MODE` | Set in `wrangler.jsonc`. Email stays logged unless a Resend key is set. |

Dashboard settings cover company details, booking URL, follow-up days, tax rate, and service area.

## Deploy

1. Optional: `npx wrangler secret put RESEND_API_KEY`
2. Deploy: `npm run deploy`

The default deploy stores leads in the `CrmStore` Durable Object with SQLite. It does not create or modify a D1 database. To use D1 instead, add a `DB` binding, set `STORAGE` to `d1`, and apply `migrations/0001_init.sql`.

The Worker serves the dashboard, public capture routes, PDF downloads, and cron jobs. The qualifier calls `@cf/meta/llama-3.1-8b-instruct-fast` through the Workers AI binding. The hourly cron sends due follow-ups. The 13:00 UTC cron emails the owner digest.

Point a mail provider’s inbound webhook at `POST /api/inbound/email` with JSON `{ "from", "subject", "text" }` and the `x-inbound-secret` header. The capture desk can still simulate an inbound email without that header.

## Project layout

```
src/domain/        scoring, estimates, follow-ups, digest
src/providers/     LLM, email, and channel interfaces
src/pdf/           estimate PDF
src/app.ts         CRM use cases
src/index.ts       Worker routes and cron
src/storage/       Durable Object SQLite store and optional D1 adapter
public/            dashboard, demo site, embeddable widget
migrations/        SQL schema used by the Durable Object and optional D1
tests/             scoring, estimate math, follow-up schedule, DO storage
```

## Roadmap

- WhatsApp provider adapter
- Photo attachments stored in R2 and embedded in the estimate
- Multi-crew assignment and per-user login
- SMS follow-ups beside email
- QuickBooks export for won jobs

## License

MIT. See [LICENSE](LICENSE).
