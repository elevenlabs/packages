import { SessionConnectionError } from "@elevenlabs/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getDisconnectError, getStartError } from "./conversationError";

describe("getStartError", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each([
    ["NotAllowedError", "microphone_blocked"],
    ["NotFoundError", "microphone_not_found"],
    ["NotReadableError", "microphone_unavailable"],
  ])("recognizes a %s from the browser", (name, code) => {
    expect(getStartError(new DOMException("", name))).toEqual({ code });
  });

  it("recognizes a connection that could not be made", () => {
    const livekitError = new Error("could not establish signal connection");
    livekitError.name = "ConnectionError";

    expect(
      getStartError(
        new SessionConnectionError(
          "The connection was closed due to a socket error."
        )
      )
    ).toEqual({ code: "connection_failed" });
    expect(
      getStartError(
        new SessionConnectionError(
          "Connection closed unexpectedly before session could be established.",
          { closeCode: 1006 }
        )
      )
    ).toEqual({ code: "connection_failed" });
    expect(getStartError(livekitError)).toEqual({ code: "connection_failed" });
  });

  it("blames the connection for any failure while offline", () => {
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);

    expect(getStartError(new Error("Failed to fetch"))).toEqual({
      code: "connection_failed",
    });
  });

  it("does not blame the connection when the server refused with a reason", () => {
    expect(
      getStartError(
        new SessionConnectionError("Invalid configuration", {
          closeCode: 1008,
          closeReason: "Invalid configuration",
        })
      )
    ).toEqual({ code: "start_failed" });
  });

  it("keeps the reason of a refusal worded for the visitor", () => {
    const reason = "This agent has reached its daily conversation limit.";

    expect(
      getStartError(
        new SessionConnectionError(reason, {
          closeCode: 4300,
          closeReason: reason,
        })
      )
    ).toEqual({ code: "start_failed", reason });
  });

  it("falls back to a general failure", () => {
    const sameNameElsewhere = new Error("Agent not found");
    sameNameElsewhere.name = "NotFoundError";

    expect(getStartError(new DOMException("", "AbortError"))).toEqual({
      code: "start_failed",
    });
    expect(getStartError(sameNameElsewhere)).toEqual({ code: "start_failed" });
    expect(getStartError(undefined)).toEqual({ code: "start_failed" });
  });
});

describe("getDisconnectError", () => {
  const serverClosedWith = (closeReason: string, closeCode = 1008) =>
    getDisconnectError({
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
    expect(serverClosedWith(reason)).toEqual({ code: "guardrail_triggered" });
  });

  it("recognizes the time limit the SDK ends the session for", () => {
    expect(
      getDisconnectError({
        reason: "error",
        message: "Max call duration exceeded",
        context: { type: "max_duration_exceeded" },
      })
    ).toEqual({ code: "time_limit_reached" });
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
    expect(getDisconnectError({ reason: "error", ...details })).toEqual({
      code: "connection_lost",
    });
  });

  it("keeps the reason of a close worded for the visitor", () => {
    const reason = "This agent has reached its daily conversation limit.";

    expect(serverClosedWith(reason, 4300)).toEqual({
      code: "conversation_failed",
      reason,
    });
  });

  it("falls back to a general failure for other server reasons", () => {
    expect(serverClosedWith("Server error", 1011)).toEqual({
      code: "conversation_failed",
    });
  });
});
