import { describe, expect, it } from "vitest";
import { EXTRA_TRUSTED_ORIGINS, buildTrustedOrigins } from "../trusted-origins";

describe("buildTrustedOrigins", () => {
  it("keeps the app URL and includes vibecopy.trade with and without www", () => {
    expect(buildTrustedOrigins("https://autoinvestment.broker")).toEqual([
      "https://autoinvestment.broker",
      "https://vibecopy.trade",
      "https://www.vibecopy.trade",
    ]);
  });

  it("dedupes when the app URL is already a vibecopy origin", () => {
    expect(buildTrustedOrigins("https://vibecopy.trade")).toEqual([
      "https://vibecopy.trade",
      "https://www.vibecopy.trade",
    ]);
  });

  it("always lists both apex and www vibecopy origins", () => {
    expect(EXTRA_TRUSTED_ORIGINS).toContain("https://vibecopy.trade");
    expect(EXTRA_TRUSTED_ORIGINS).toContain("https://www.vibecopy.trade");
  });
});
