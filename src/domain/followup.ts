import type { FollowUpDecision, FollowUpPlanItem, FollowUpState, Stage } from "./types";

export const DEFAULT_FOLLOWUP_DAYS = [2, 5, 10];

export function addDays(iso: string, days: number): string {
  const date = new Date(iso);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString();
}

export function planFollowUps(startedAt: string, dayOffsets: number[] = DEFAULT_FOLLOWUP_DAYS): FollowUpPlanItem[] {
  return dayOffsets.map((dayOffset, index) => ({
    step: index + 1,
    dayOffset,
    dueAt: addDays(startedAt, dayOffset),
  }));
}

function isClosed(stage: Stage): boolean {
  return stage === "won" || stage === "lost";
}

export function decideFollowUp(state: FollowUpState): FollowUpDecision {
  if (isClosed(state.stage) || state.followupStopped) {
    return { action: "stop", reason: "closed" };
  }

  if (state.lastInboundAt && state.lastOutboundAt && state.lastInboundAt > state.lastOutboundAt) {
    return { action: "stop", reason: "replied" };
  }
  if (state.lastInboundAt && !state.lastOutboundAt && state.lastInboundAt > state.sequenceStartedAt) {
    return { action: "stop", reason: "replied" };
  }

  const plan = planFollowUps(state.sequenceStartedAt, state.dayOffsets);
  const next = plan.find((item) => !state.sentSteps.includes(item.step));
  if (!next) return { action: "stop", reason: "complete" };
  if (state.now >= next.dueAt) {
    return { action: "send", step: next.step, dayOffset: next.dayOffset };
  }
  return { action: "wait", nextDueAt: next.dueAt };
}

export function followUpCopy(input: {
  step: number;
  name: string;
  projectType: string | null;
  city: string | null;
  companyName: string;
}): string {
  const project = input.projectType ? input.projectType.toLowerCase() : "project";
  const place = input.city ? ` in ${input.city}` : "";
  const first = input.name.split(" ")[0] || "there";

  if (input.step === 1) {
    return `Hi ${first}, this is ${input.companyName}. I wanted to follow up on your ${project}${place}. If you still want a free estimate, reply with a good time and we will take it from there.`;
  }
  if (input.step === 2) {
    return `Hi ${first}, checking in once more on the ${project}${place}. No pressure — if the timing changed, just say so and we will close the loop.`;
  }
  return `Hi ${first}, I will leave this as my last note on the ${project}${place}. If you want to pick it back up later, reply to this message and we will reopen the file.`;
}

export function stageAfterFollowUp(stage: Stage, step: number, totalSteps: number): Stage {
  if (stage === "won" || stage === "lost") return stage;
  if (step >= totalSteps && stage === "new") return "qualified";
  return stage;
}
