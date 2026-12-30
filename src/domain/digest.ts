import type { ScoreBand, Stage } from "./types";

export interface DigestLead {
  id: string;
  name: string;
  stage: Stage;
  score: ScoreBand | null;
  phone: string | null;
  city: string | null;
  projectType: string | null;
  lastInboundAt: string | null;
  lastOutboundAt: string | null;
  followupDue: boolean;
}

export interface DigestItem {
  leadId: string;
  name: string;
  reason: string;
  phone: string | null;
}

export function buildDailyDigest(leads: DigestLead[], todayIso: string): DigestItem[] {
  const today = todayIso.slice(0, 10);
  const items: DigestItem[] = [];

  for (const lead of leads) {
    if (lead.stage === "won" || lead.stage === "lost") continue;

    const contactedToday = lead.lastOutboundAt?.slice(0, 10) === today;
    if (contactedToday) continue;

    if (lead.score === "hot" && (lead.stage === "new" || lead.stage === "qualified")) {
      items.push({
        leadId: lead.id,
        name: lead.name,
        reason: `Hot ${lead.projectType ?? "project"} lead${lead.city ? ` in ${lead.city}` : ""} — call to book the site visit.`,
        phone: lead.phone,
      });
      continue;
    }

    if (lead.stage === "visit_booked") {
      items.push({
        leadId: lead.id,
        name: lead.name,
        reason: "Site visit is booked. Confirm the appointment and bring the estimate packet.",
        phone: lead.phone,
      });
      continue;
    }

    if (lead.followupDue || lead.stage === "estimate_sent") {
      items.push({
        leadId: lead.id,
        name: lead.name,
        reason: lead.stage === "estimate_sent"
          ? "Estimate is out. Call if they have not replied."
          : "A follow-up is due today.",
        phone: lead.phone,
      });
    }
  }

  return items;
}
