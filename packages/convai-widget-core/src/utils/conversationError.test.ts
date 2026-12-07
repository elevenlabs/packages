import { SessionConnectionError } from "@elevenlabs/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getDisconnectErrorCode, getStartErrorCode } from "./conversationError";

describe("getStartErrorCode", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each([
    ["NotAllowedError", "microphone_blocked"],
    ["NotFoundError", "microphone_not_found"],
    ["NotReadableError", "microphone_unavailable"],
  ])("recognizes a %s from the browser", (name, code) => {
    expect(getStartErrorCode(new DOMException("", name))).toBe(code);
  });

  it("recognizes a connection that could not be made", () => {
    const livekitError = new Error("could not establish signal connection");
    livekitError.name = "ConnectionError";

    expect(
      getStartErrorCode(
        new SessionConnectionError(
          "The connection was closed due to a socket error."
        )
      )
    ).toBe("connection_failed");
    expect(
      getStartErrorCode(
        new SessionConnectionError(
          "Connection closed unexpectedly before session could be established.",
          { closeCode: 1006 }
        )
      )
    ).toBe("connection_failed");
    expect(getStartErrorCode(livekitError)).toBe("connection_failed");
  });

  it("blames the connection for any failure while offline", () => {
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);

    expect(getStartErrorCode(new Error("Failed to fetch"))).toBe(
      "connection_failed"
    );
  });

  it("does not blame the connection when the server refused with a reason", () => {
    expect(
      getStartErrorCode(
        new SessionConnectionError("Missing required dynamic variables", {
          closeCode: 1008,
          closeReason: "Missing required dynamic variables",
        })
      )
    ).toBe("start_failed");
  });

  it("falls back to a general failure", () => {
    const sameNameElsewhere = new Error("Agent not found");
    sameNameElsewhere.name = "NotFoundError";

    expect(getStartErrorCode(new DOMException("", "AbortError"))).toBe(
      "start_failed"
    );
    expect(getStartErrorCode(sameNameElsewhere)).toBe("start_failed");
    expect(getStartErrorCode(undefined)).toBe("start_failed");
  });
});

describe("getDisconnectErrorCode", () => {
  const serverClosedWith = (closeReason: string, closeCode = 1008) =>
    getDisconnectErrorCode({
      reason: "error",
      message: closeReason,
      context: { type: "close", code: closeCode, reason: closeReason },
      closeCode,
      closeReason,
    });

  it.each([
    "Conversation was stopped because a guardrail was triggered",
    "Conversation was stopped because the 'Prompt Injection' guardrail was triggered",
    "Conversation was stopped because the 'No refunds' custom guardrail was triggered",
  ])("recognizes the guardrail close reason %s", reason => {
    expect(serverClosedWith(reason)).toBe("guardrail_triggered");
  });

  it("recognizes the time limit the SDK ends the session for", () => {
    expect(
      getDisconnectErrorCode({
        reason: "error",
        message: "Max call duration exceeded",
        context: { type: "max_duration_exceeded" },
      })
    ).toBe("time_limit_reached");
  });

  it.each([
    [
      "a socket error",
      {
        message: "The connection was closed due to a socket error.",
        context: { type: "error" },
      },
    ],
    [
      "a close without a reason",
      {
        message: "The connection was closed by the server.",
        context: { type: "close", code: 1006 },
        closeCode: 1006,
      },
    ],
    [
      "a dropped WebRTC room",
      {
        message: "LiveKit room disconnected: UNKNOWN_REASON",
        context: { type: "close", reason: "0" },
      },
    ],
    [
      "a lost WebRTC connection",
      {
        message: "LiveKit connection state changed to disconnected",
        context: { type: "connection_state_changed" },
      },
    ],
  ])("recognizes %s as a lost connection", (_name, details) => {
    expect(getDisconnectErrorCode({ reason: "error", ...details })).toBe(
      "connection_lost"
    );
  });

  it("falls back to a general failure for other server reasons", () => {
    expect(serverClosedWith("Failed to generate a response", 1002)).toBe(
      "conversation_failed"
    );
  });
});
