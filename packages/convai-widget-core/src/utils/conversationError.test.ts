import { describe, expect, it } from "vitest";
import { getConversationErrorCode } from "./conversationError";

describe("getConversationErrorCode", () => {
  it.each([
    ["NotAllowedError", "microphone_blocked"],
    ["NotFoundError", "microphone_not_found"],
    ["NotReadableError", "microphone_unavailable"],
  ])("recognizes a %s from the browser", (name, code) => {
    expect(getConversationErrorCode(new DOMException("", name))).toBe(code);
  });

  it("leaves other failures to their own message", () => {
    const sameNameElsewhere = new Error("Agent not found");
    sameNameElsewhere.name = "NotFoundError";

    expect(getConversationErrorCode(new DOMException("", "AbortError"))).toBe(
      undefined
    );
    expect(getConversationErrorCode(sameNameElsewhere)).toBe(undefined);
    expect(getConversationErrorCode(new Error("Failed to fetch"))).toBe(
      undefined
    );
    expect(getConversationErrorCode(undefined)).toBe(undefined);
  });
});
