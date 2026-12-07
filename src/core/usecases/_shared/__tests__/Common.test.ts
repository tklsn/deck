import { describe, expect, it } from "vitest";
import { contextFromKeys, readArtifactStatus, setArtifactField } from "../Common";

describe("contextFromKeys", () => {
  it("joins scalar and array fields with blank lines", () => {
    const source = {
      prompt: "ideia",
      features: ["a", "b"],
      empty: "",
    };
    expect(
      contextFromKeys(source, ["prompt", "features", "empty", "missing"]),
    ).toBe("ideia\n\na\nb");
  });

  it("accepts a single key", () => {
    expect(contextFromKeys({ prompt: "x" }, "prompt")).toBe("x");
  });
});

describe("artifact status helpers", () => {
  it("reads undefined from missing status objects", () => {
    expect(readArtifactStatus(undefined, "epics")).toBeUndefined();
  });

  it("reads and writes dynamic keys", () => {
    const status: Record<string, unknown> = {};
    setArtifactField(status, "bdd", "SUCCESS");
    expect(readArtifactStatus(status, "bdd")).toBe("SUCCESS");
  });
});
