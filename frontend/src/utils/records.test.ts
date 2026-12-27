import { describe, expect, it } from "vitest";
import { actualLabel, prediction, recordQuery } from "./records";

function query(input: string, alerts = false) {
  return Object.fromEntries(new URLSearchParams(recordQuery(new URLSearchParams(input), alerts).search));
}

describe("warehouse explorer", () => {
  it("sends combined filters and a single page without drawer state", () => {
    expect(query("label=fraud&prediction=not_flagged&risk=low&q=42&id=9&page=3&sort_by=transaction_amt&order=asc"))
      .toEqual({ limit: "20", offset: "40", label: "fraud", prediction: "not_flagged", risk: "low",
        q: "42", sort_by: "transaction_amt", order: "asc" });
  });

  it("keeps the alert ranges disjoint and supports pages beyond 10,000 alerts", () => {
    expect(query("range=85&status=open&alert=4&page=502", true)).toEqual({
      min_risk_score: "85", below_risk_score: "95", status: "open", sort_by: "risk_score",
      order: "desc", limit: "20", offset: "10020",
    });
    expect(query("range=under", true).below_risk_score).toBe("85");
    expect(query("range=95", true).min_risk_score).toBe("95");
  });

  it("does not treat missing labels or decisions as negative", () => {
    expect([null, false, true].map(actualLabel)).toEqual(["Unlabeled", "Legitimate", "Fraud"]);
    expect([null, false, true].map(prediction)).toEqual(["Unscored", "Not flagged", "Flagged"]);
    expect(query("risk=unscored").risk).toBe("unscored");
  });

  it("ignores unsupported URL values", () => {
    expect(query("sort_by=foo&page=-2&risk=other&order=x&alert=7")).toEqual(query(""));
  });
});
