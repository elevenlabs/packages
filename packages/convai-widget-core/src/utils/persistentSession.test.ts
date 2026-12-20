import { describe, expect, it } from "vitest";
import { historyToTranscript } from "./persistentSession";

const row = (index: number, role: "user" | "agent", text: string) => ({
  index,
  role,
  text,
  timestamp_unix_secs: 1_700_000_000,
});

const GREETING = "[happy] Hello there! [excited] How can I help you today?";

describe("historyToTranscript", () => {
  it("strips audio tags from the greeting only", () => {
    const transcript = historyToTranscript(
      [
        row(0, "agent", GREETING),
        row(1, "user", "Where is my parcel?"),
        // Indexes can have gaps.
        row(4, "agent", "It ships [soon] from our warehouse."),
      ],
      2,
      true
    );

    expect(transcript).toEqual([
      {
        type: "message",
        role: "agent",
        message: "Hello there! How can I help you today?",
        isText: true,
        conversationIndex: 2,
      },
      {
        type: "message",
        role: "user",
        message: "Where is my parcel?",
        isText: true,
        conversationIndex: 2,
      },
      {
        type: "message",
        role: "agent",
        message: "It ships [soon] from our warehouse.",
        isText: true,
        conversationIndex: 2,
      },
    ]);
  });

  it("keeps the tags when they are not being stripped", () => {
    const [greeting] = historyToTranscript(
      [row(0, "agent", GREETING)],
      0,
      false
    );

    expect(greeting).toMatchObject({ message: GREETING });
  });

  it("leaves the first row alone when the greeting was truncated away", () => {
    const [reply] = historyToTranscript(
      [row(6, "agent", "It ships [soon] from our warehouse.")],
      0,
      true
    );

    expect(reply).toMatchObject({
      message: "It ships [soon] from our warehouse.",
    });
  });

  it("leaves a conversation the user opened alone", () => {
    const [first] = historyToTranscript(
      [row(0, "user", "I need the [red] ones")],
      0,
      true
    );

    expect(first).toMatchObject({ message: "I need the [red] ones" });
  });

  it("keeps rich content rows as cards", () => {
    const [card] = historyToTranscript(
      [
        {
          ...row(2, "agent", ""),
          rich_content: {
            rich_content_id: "rc_1",
            component: "buttons",
            props: { buttons: [] },
          },
        },
      ],
      1,
      true
    );

    expect(card).toEqual({
      type: "rich_content",
      component: "buttons",
      props: { buttons: [] },
      richContentId: "rc_1",
      eventId: 0,
      conversationIndex: 1,
    });
  });
});
