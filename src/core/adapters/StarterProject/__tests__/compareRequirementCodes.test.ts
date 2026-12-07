import { describe, expect, it, vi } from "vitest";

vi.mock("../../../database/StarterProjectDB", () => ({
  starterProjectDB: {},
}));

import { compareRequirementCodes } from "../RequirementsRepositoryAdapter";

describe("compareRequirementCodes", () => {
  it("groups by prefix family and sorts numerically inside each", () => {
    const codes = ["RF-10", "RNF-2", "RF-2", "RNF-1", "RF-1"].sort(
      compareRequirementCodes,
    );
    expect(codes).toEqual([
      "RF-1",
      "RF-2",
      "RF-10",
      "RNF-1",
      "RNF-2",
    ]);
  });
});
