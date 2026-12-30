import { describe, expect, it } from "vitest";
import { decideFollowUp, planFollowUps, stageAfterFollowUp } from "../src/domain/followup";

describe("follow-up scheduling", () => {
  it("plans touches on day 2, 5, and 10", () => {
    const plan = planFollowUps("2026-03-01T15:00:00.000Z");
    expect(plan.map((item) => item.dayOffset)).toEqual([2, 5, 10]);
    expect(plan[0]?.dueAt.startsWith("2026-03-03")).toBe(true);
    expect(plan[2]?.dueAt.startsWith("2026-03-11")).toBe(true);
  });

  it("sends the next due step and waits before it", () => {
    const base = {
      stage: "qualified" as const,
      followupStopped: false,
      lastInboundAt: "2026-03-01T15:00:00.000Z",
      lastOutboundAt: "2026-03-01T15:05:00.000Z",
      sequenceStartedAt: "2026-03-01T15:05:00.000Z",
      sentSteps: [] as number[],
      dayOffsets: [2, 5, 10],
    };

    expect(decideFollowUp({ ...base, now: "2026-03-02T15:05:00.000Z" })).toEqual({
      action: "wait",
      nextDueAt: "2026-03-03T15:05:00.000Z",
    });
    expect(decideFollowUp({ ...base, now: "2026-03-03T15:05:00.000Z" })).toEqual({
      action: "send",
      step: 1,
      dayOffset: 2,
    });
  });

  it("stops when the lead replies or the job is closed", () => {
    const replied = decideFollowUp({
      stage: "estimate_sent",
      followupStopped: false,
      lastInboundAt: "2026-03-04T12:00:00.000Z",
      lastOutboundAt: "2026-03-03T12:00:00.000Z",
      sequenceStartedAt: "2026-03-01T12:00:00.000Z",
      sentSteps: [1],
      now: "2026-03-06T12:00:00.000Z",
      dayOffsets: [2, 5, 10],
    });
    expect(replied).toEqual({ action: "stop", reason: "replied" });

    const closed = decideFollowUp({
      stage: "won",
      followupStopped: false,
      lastInboundAt: null,
      lastOutboundAt: "2026-03-01T12:00:00.000Z",
      sequenceStartedAt: "2026-03-01T12:00:00.000Z",
      sentSteps: [],
      now: "2026-03-12T12:00:00.000Z",
      dayOffsets: [2, 5, 10],
    });
    expect(closed).toEqual({ action: "stop", reason: "closed" });
  });

  it("honors custom day offsets and advances a silent new lead after the last touch", () => {
    const plan = planFollowUps("2026-04-01T00:00:00.000Z", [1, 3, 7]);
    expect(plan.map((item) => item.dayOffset)).toEqual([1, 3, 7]);
    expect(stageAfterFollowUp("new", 3, 3)).toBe("qualified");
    expect(stageAfterFollowUp("estimate_sent", 2, 3)).toBe("estimate_sent");
  });
});
