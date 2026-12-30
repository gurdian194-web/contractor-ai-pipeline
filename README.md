# Contractor AI Pipeline

An AI sales pipeline and mini-CRM for US home remodeling contractors. A website form, chat widget, or inbound email opens a lead. Llama 3.1 qualifies the job, hot leads get a booking link, the shop can send a free-estimate PDF, quiet leads get follow-ups on day 2, 5, and 10, and the owner gets a daily list of who to call.

**Live demo:** [https://contractor-ai-pipeline.gurdian194.workers.dev](https://contractor-ai-pipeline.gurdian194.workers.dev)

- CRM dashboard: [https://contractor-ai-pipeline.gurdian194.workers.dev](https://contractor-ai-pipeline.gurdian194.workers.dev)
- Demo contractor site with form and chat: [https://contractor-ai-pipeline.gurdian194.workers.dev/site.html](https://contractor-ai-pipeline.gurdian194.workers.dev/site.html)

Built by **Iker Gurdian**.

## What it does

Remodeling shops lose jobs between “someone filled out the form” and “someone called them back.” Inquiries land in email, texts, and sticky notes. Estimates go out as rough numbers. Follow-up depends on whoever remembers.

Contractor AI Pipeline keeps that path in one Worker:

1. **Capture** the lead from the website form, chat widget, or inbound email.
2. **Qualify** with Meta Llama 3.1 8B Instruct on Cloudflare Workers AI (`@cf/meta/llama-3.1-8b-instruct-fast`). The assistant asks project type, scope, budget, timeline, location, and whether they own the home. Heuristic extraction and scoring still run on every message, and they take over completely when the Workers AI binding is absent. The scorer marks the lead hot, warm, or cold, with a short rationale.
3. **Schedule** a site visit. Hot leads receive a Cal.com or Calendly booking link.
4. **Quote** from a configurable price book (line items, waste, and tax) and email a free-estimate PDF.
5. **Follow up** on day 2, 5, and 10 unless the lead replies or the job is won or lost.
6. **Remind the owner** each day with a call list: hot leads to book, visits to confirm, estimates waiting on a reply, and follow-ups due today.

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
  API --> Heuristic[Heuristic qualifier fallback]
  API --> PDF[Estimate PDF]
  API --> Mail[Email provider]
  Cron[Hourly follow-ups and daily digest] --> API
  Owner[Contractor dashboard] --> API
```

The live Worker stores the CRM in a SQLite-backed Durable Object (`CrmStore`). D1 remains an optional adapter: bind `DB` and set `STORAGE` to `d1` if you want that store instead. Email uses Resend when a key is present; otherwise the demo logs every message.

## Stack

- TypeScript Cloudflare Worker with Hono
- SQLite Durable Object storage, optional D1 adapter
- Cloudflare Workers AI: `@cf/meta/llama-3.1-8b-instruct-fast`
- Static dashboard, demo site, and embeddable widget
- Estimate PDFs with `pdf-lib`
- Vitest for scoring, estimates, follow-ups, security, and Durable Object storage
- Optional Node demo server (`npm start`) for hosts that run a normal process

## Screenshots

![Pipeline dashboard](docs/screenshots/pipeline.png)

![Lead detail](docs/screenshots/lead-detail.png)

![Demo website with chat](docs/screenshots/site-chat.png)

## Features

- Embeddable lead form and chat widget
- Inbound email parser that opens or updates a lead
- WhatsApp channel interface, stubbed for a later provider
- Conversational Llama qualifier and deterministic hot / warm / cold scoring
- Configurable line-item price book, waste, and tax
- Free-estimate PDF emailed to the client
- Booking URL for hot leads
- Follow-up sequence on day 2, 5, and 10 that stops on reply
- Daily owner call reminders
- Kanban pipeline: New, Qualified, Estimate sent, Visit booked, Won, Lost
- Lead detail with conversation, score, and estimates
- Metrics for leads, qualification rate, estimates sent, pipeline value, and win rate
- Seeded Austin remodeling demo data

## Run locally

Requirements: Node.js 20+ and npm.

```bash
npm install
npm run css
npx wrangler dev --local --port 8787
```

Local Wrangler stores the CRM in a SQLite-backed Durable Object. Open [http://127.0.0.1:8787](http://127.0.0.1:8787) for the CRM and [http://127.0.0.1:8787/site.html](http://127.0.0.1:8787/site.html) for the contractor website with the form and chat widget.

A Node demo server is also included:

```bash
npm start
```

That server keeps the same CRM flows and sample data. It uses the scripted qualifier and logs email instead of calling Workers AI.

## Test

```bash
npm test
```

The suite covers scoring, estimate math, the follow-up schedule, request security, and Durable Object SQLite storage.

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

`wrangler.jsonc` keeps the Worker name `contractor-ai-pipeline` and the AI, Durable Object, assets, and cron bindings. It does not include account IDs or API tokens.

## Deploy

1. Optional: `npx wrangler secret put RESEND_API_KEY`
2. Optional: `npx wrangler secret put INBOUND_EMAIL_SECRET`
3. Deploy: `npm run deploy`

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

## Author

Iker Gurdian

## License

MIT. See [LICENSE](LICENSE).
