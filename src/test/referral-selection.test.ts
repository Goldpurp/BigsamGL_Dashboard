import { describe, expect, it } from "vitest";
import { referralSelectionComplete } from "../components/ReferralSelector";

describe("new client referral acknowledgement", () => {
  it("requires staff to answer the referral question", () => {
    expect(referralSelectionComplete("", "")).toBe(false);
  });

  it("accepts an explicit no-referral answer", () => {
    expect(referralSelectionComplete("no", "")).toBe(true);
  });

  it("requires an existing client when the answer is yes", () => {
    expect(referralSelectionComplete("yes", "")).toBe(false);
    expect(referralSelectionComplete("yes", "client-123")).toBe(true);
  });
});
