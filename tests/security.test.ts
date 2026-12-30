import { describe, expect, it } from "vitest";
import { allowRequest, optionalEmail, parseFollowupDays, parseTaxRate, safeBookingUrl } from "../src/security";

describe("input checks", () => {
  it("accepts https booking links and rejects script links", () => {
    expect(safeBookingUrl("https://cal.com/hearth-and-beam/site-visit")).toBe("https://cal.com/hearth-and-beam/site-visit");
    expect(() => safeBookingUrl("javascript:alert(1)")).toThrow(/https/);
    expect(() => safeBookingUrl("http://cal.com/hearth-and-beam/site-visit")).toThrow(/https/);
  });

  it("accepts a normal email and rejects a broken one", () => {
    expect(optionalEmail("Ava.Chen@Example.com")).toBe("ava.chen@example.com");
    expect(optionalEmail("")).toBeNull();
    expect(() => optionalEmail("not-an-email")).toThrow(/valid email/);
  });

  it("keeps follow-up days and tax inside a safe range", () => {
    expect(parseFollowupDays("[2,5,10]")).toEqual([2, 5, 10]);
    expect(() => parseFollowupDays("[0,5]")).toThrow(/Follow-up/);
    expect(parseTaxRate("0.0825")).toBe("0.0825");
    expect(() => parseTaxRate("2")).toThrow(/Tax rate/);
  });

  it("limits repeated public requests", () => {
    const key = `test-${crypto.randomUUID()}`;
    expect(allowRequest(key, 2, 60_000, 1_000)).toBe(true);
    expect(allowRequest(key, 2, 60_000, 1_100)).toBe(true);
    expect(allowRequest(key, 2, 60_000, 1_200)).toBe(false);
    expect(allowRequest(key, 2, 60_000, 70_000)).toBe(true);
  });
});
