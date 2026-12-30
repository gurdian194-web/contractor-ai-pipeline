import type { SqlDb } from "./db";
import { id, nowIso } from "./db";
import { planFollowUps } from "./domain/followup";
import { scoreLead } from "./domain/scoring";

const SETTINGS: Record<string, string> = {
  company_name: "Hearth & Beam Remodeling",
  company_phone: "(512) 555-0148",
  company_email: "hello@hearthandbeam.example",
  company_city: "Austin, TX",
  owner_name: "Marisol Vega",
  owner_email: "owner@hearthandbeam.example",
  booking_url: "https://cal.com/hearth-and-beam/site-visit",
  followup_days: "[2,5,10]",
  tax_rate: "0.0825",
  service_area: "Austin metro, ZIPs 78701–78759",
};

const PRICES: Array<[string, string, string, string, number, number]> = [
  ["kit-demo", "Kitchen remodel", "Kitchen demolition and haul-away", "job", 185000, 0],
  ["kit-cab", "Kitchen remodel", "Semi-custom cabinets", "lf", 42000, 0.1],
  ["kit-top", "Kitchen remodel", "Quartz countertops", "sqft", 8500, 0.12],
  ["kit-labor", "Kitchen remodel", "Kitchen install labor", "day", 72000, 0],
  ["bath-demo", "Bathroom remodel", "Bathroom demolition", "job", 145000, 0],
  ["bath-tile", "Bathroom remodel", "Tile and waterproofing", "sqft", 2800, 0.15],
  ["bath-fix", "Bathroom remodel", "Fixture package, mid-grade", "job", 240000, 0],
  ["bath-labor", "Bathroom remodel", "Bath install labor", "day", 68000, 0],
  ["roof-tear", "Roof replacement", "Tear-off and disposal", "square", 8500, 0],
  ["roof-shingle", "Roof replacement", "Architectural shingles", "square", 16500, 0.1],
  ["deck-frame", "Deck or patio", "Framing and footings", "sqft", 1800, 0.08],
  ["deck-board", "Deck or patio", "Composite decking", "sqft", 2200, 0.1],
];

interface SeedLead {
  name: string;
  email: string;
  phone: string;
  source: string;
  stage: string;
  projectType: string;
  scope: string;
  budgetRange: string;
  timeline: string;
  city: string;
  zip: string;
  homeowner: boolean;
  daysAgo: number;
  conversation: Array<{ direction: "inbound" | "outbound"; body: string }>;
}

const LEADS: SeedLead[] = [
  {
    name: "Elena Ruiz",
    email: "elena.ruiz@example.com",
    phone: "(512) 555-0192",
    source: "chat",
    stage: "qualified",
    projectType: "Kitchen remodel",
    scope: "Open the kitchen to the dining room, replace cabinets, add an island. About 200 sq ft.",
    budgetRange: "40k_plus",
    timeline: "asap",
    city: "Austin",
    zip: "78704",
    homeowner: true,
    daysAgo: 1,
    conversation: [
      { direction: "inbound", body: "We want to remodel our kitchen in 78704 and start this month." },
      { direction: "outbound", body: "Thanks Elena — this looks like a strong fit. I can hold a site visit this week." },
    ],
  },
  {
    name: "Marcus Hale",
    email: "marcus.hale@example.com",
    phone: "(512) 555-0114",
    source: "form",
    stage: "estimate_sent",
    projectType: "Bathroom remodel",
    scope: "Primary bath: new tile shower, vanity, and heated floor. Hall bath refresh.",
    budgetRange: "15_40k",
    timeline: "1_2_months",
    city: "Austin",
    zip: "78745",
    homeowner: true,
    daysAgo: 4,
    conversation: [
      { direction: "inbound", body: "Looking for a primary bath remodel, budget around 25k." },
      { direction: "outbound", body: "Estimate HB-1042 is attached. Happy to walk through it." },
    ],
  },
  {
    name: "Priya Shah",
    email: "priya.shah@example.com",
    phone: "(512) 555-0177",
    source: "email",
    stage: "visit_booked",
    projectType: "Home addition",
    scope: "Add a 14x16 office off the back of the house, matching brick.",
    budgetRange: "40k_plus",
    timeline: "1_2_months",
    city: "Austin",
    zip: "78731",
    homeowner: true,
    daysAgo: 6,
    conversation: [
      { direction: "inbound", body: "We need a home office addition and can meet Thursday afternoon." },
      { direction: "outbound", body: "Thursday at 3:30 is booked. I will bring drawings and a planning estimate." },
    ],
  },
  {
    name: "Jonah Briggs",
    email: "jonah.briggs@example.com",
    phone: "(512) 555-0133",
    source: "form",
    stage: "won",
    projectType: "Deck or patio",
    scope: "Replace the rear deck with composite, 12 by 18, with a simple stair.",
    budgetRange: "15_40k",
    timeline: "asap",
    city: "Austin",
    zip: "78751",
    homeowner: true,
    daysAgo: 18,
    conversation: [
      { direction: "inbound", body: "Deck is soft. We want composite and can start soon." },
      { direction: "outbound", body: "Contract signed. Crew is scheduled for next Monday." },
    ],
  },
  {
    name: "Camille Ortiz",
    email: "camille.ortiz@example.com",
    phone: "(512) 555-0160",
    source: "chat",
    stage: "lost",
    projectType: "Roof replacement",
    scope: "Full roof replacement after hail. Insurance claim already filed.",
    budgetRange: "15_40k",
    timeline: "asap",
    city: "Round Rock",
    zip: "78664",
    homeowner: true,
    daysAgo: 12,
    conversation: [
      { direction: "inbound", body: "Hail damage in Round Rock. Need a roof quote." },
      { direction: "outbound", body: "Understood — you chose another roofer. We will close the file." },
    ],
  },
  {
    name: "Noah Feldman",
    email: "noah.feldman@example.com",
    phone: "(512) 555-0188",
    source: "form",
    stage: "new",
    projectType: "Flooring",
    scope: "Looking at LVP for the downstairs, maybe 900 sq ft. Still comparing.",
    budgetRange: "5_15k",
    timeline: "looking",
    city: "Austin",
    zip: "78702",
    homeowner: true,
    daysAgo: 0,
    conversation: [
      { direction: "inbound", body: "Just gathering ideas for downstairs floors. No rush." },
    ],
  },
  {
    name: "Hannah Cole",
    email: "hannah.cole@example.com",
    phone: "(512) 555-0109",
    source: "email",
    stage: "qualified",
    projectType: "Bathroom remodel",
    scope: "Guest bath update: vanity, lighting, and reglaze the tub.",
    budgetRange: "5_15k",
    timeline: "1_2_months",
    city: "Austin",
    zip: "78757",
    homeowner: true,
    daysAgo: 3,
    conversation: [
      { direction: "inbound", body: "Guest bath in 78757. Hoping to do it before summer guests." },
      { direction: "outbound", body: "Thanks Hannah. I sent a couple of times for a short site visit." },
    ],
  },
  {
    name: "Luis Romero",
    email: "luis.romero@example.com",
    phone: "(737) 555-0144",
    source: "chat",
    stage: "new",
    projectType: "Kitchen remodel",
    scope: "Tenant asking about cabinet paint. Does not own the condo.",
    budgetRange: "under_5k",
    timeline: "looking",
    city: "Austin",
    zip: "78701",
    homeowner: false,
    daysAgo: 2,
    conversation: [
      { direction: "inbound", body: "I rent a condo downtown and wondered about painting cabinets." },
    ],
  },
  {
    name: "Grace Nguyen",
    email: "grace.nguyen@example.com",
    phone: "(512) 555-0126",
    source: "form",
    stage: "estimate_sent",
    projectType: "Window replacement",
    scope: "Replace 11 original windows on a 1970s ranch. Keep the openings.",
    budgetRange: "15_40k",
    timeline: "3_plus",
    city: "Austin",
    zip: "78759",
    homeowner: true,
    daysAgo: 8,
    conversation: [
      { direction: "inbound", body: "Need pricing on 11 windows, not urgent but want a real number." },
      { direction: "outbound", body: "Planning estimate is in your inbox. Happy to revise after we measure." },
    ],
  },
  {
    name: "Owen Patel",
    email: "owen.patel@example.com",
    phone: "(512) 555-0155",
    source: "email",
    stage: "visit_booked",
    projectType: "Kitchen remodel",
    scope: "Galley kitchen refresh, new counters and lighting, keep the layout.",
    budgetRange: "15_40k",
    timeline: "asap",
    city: "Austin",
    zip: "78703",
    homeowner: true,
    daysAgo: 2,
    conversation: [
      { direction: "inbound", body: "Can someone come see the kitchen Friday morning?" },
      { direction: "outbound", body: "Friday 9:00 is booked. Please have the HOA rules handy if any." },
    ],
  },
];

function daysAgoIso(days: number, hour = 15): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() - days);
  date.setUTCHours(hour, 10, 0, 0);
  return date.toISOString();
}

export async function ensureSeeded(db: SqlDb): Promise<void> {
  const row = await db.prepare("SELECT COUNT(*) AS count FROM leads").first<{ count: number }>();
  if ((row?.count ?? 0) > 0) return;
  await seedDemo(db);
}

export async function seedDemo(db: SqlDb): Promise<void> {
  await db.prepare("DELETE FROM followups").run();
  await db.prepare("DELETE FROM messages").run();
  await db.prepare("DELETE FROM estimates").run();
  await db.prepare("DELETE FROM activity").run();
  await db.prepare("DELETE FROM email_log").run();
  await db.prepare("DELETE FROM leads").run();
  await db.prepare("DELETE FROM price_items").run();
  await db.prepare("DELETE FROM settings").run();

  for (const [key, value] of Object.entries(SETTINGS)) {
    await db.prepare("INSERT INTO settings (key, value) VALUES (?, ?)").bind(key, value).run();
  }

  let order = 0;
  for (const [pid, projectType, name, unit, price, waste] of PRICES) {
    await db.prepare(
      "INSERT INTO price_items (id, project_type, name, unit, unit_price_cents, waste_pct, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?)",
    ).bind(pid, projectType, name, unit, price, waste, order++).run();
  }

  for (const lead of LEADS) {
    const leadId = id();
    const created = daysAgoIso(lead.daysAgo);
    const scored = scoreLead({
      projectType: lead.projectType,
      scope: lead.scope,
      budgetRange: lead.budgetRange,
      timeline: lead.timeline,
      city: lead.city,
      zip: lead.zip,
      homeowner: lead.homeowner,
    });
    const booking = scored.band === "hot" ? SETTINGS.booking_url : null;
    await db.prepare(`
      INSERT INTO leads (
        id, name, email, phone, source, stage, score, score_points, score_rationale,
        project_type, scope, budget_range, timeline, city, zip, homeowner,
        estimated_value_cents, booking_url, last_inbound_at, last_outbound_at,
        followup_stopped, notes, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).bind(
      leadId, lead.name, lead.email, lead.phone, lead.source, lead.stage,
      scored.band, scored.points, scored.rationale, lead.projectType, lead.scope,
      lead.budgetRange, lead.timeline, lead.city, lead.zip, lead.homeowner ? 1 : 0,
      scored.estimatedValueCents, booking, created,
      lead.conversation.some((m) => m.direction === "outbound") ? created : null,
      lead.stage === "won" || lead.stage === "lost" ? 1 : 0,
      null, created, created,
    ).run();

    let minute = 0;
    for (const message of lead.conversation) {
      const at = new Date(created);
      at.setUTCMinutes(at.getUTCMinutes() + minute);
      minute += 8;
      await db.prepare(
        "INSERT INTO messages (id, lead_id, direction, channel, body, created_at) VALUES (?, ?, ?, ?, ?, ?)",
      ).bind(id(), leadId, message.direction, lead.source, message.body, at.toISOString()).run();
    }

    if (!["won", "lost"].includes(lead.stage)) {
      for (const item of planFollowUps(created)) {
        await db.prepare(
          "INSERT INTO followups (id, lead_id, step, due_at, sent_at, status, body) VALUES (?, ?, ?, ?, ?, ?, ?)",
        ).bind(id(), leadId, item.step, item.dueAt, null, "scheduled", null).run();
      }
    }

    await db.prepare(
      "INSERT INTO activity (id, lead_id, kind, detail, created_at) VALUES (?, ?, ?, ?, ?)",
    ).bind(id(), leadId, "seed", `Seeded ${lead.name} as ${lead.stage}.`, nowIso()).run();
  }
}
