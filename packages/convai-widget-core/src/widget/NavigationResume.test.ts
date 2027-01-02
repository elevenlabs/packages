import { page } from "vitest/browser";
import {
  describe,
  it,
  beforeAll,
  afterAll,
  beforeEach,
  afterEach,
  expect,
  vi,
} from "vitest";
import {
  dropConnections,
  receivedConnections,
  receivedContextualUpdates,
  resetNavigationResumeMock,
  Worker,
} from "../mocks/browser";
import { setupWebComponent } from "../mocks/web-component";
import type { CustomAttributes } from "../types/attributes";
import type { NavigationResumeRecord } from "../utils/navigationResume";

const STORAGE_KEY_PREFIX = "elevenlabs_convai_navigation_resume_";

type ResumeAgent =
  | "navigation_resume"
  | "navigation_resume_attribute_only"
  | "navigation_resume_text"
  | "navigation_resume_greeting"
  | "navigation_resume_no_override"
  | "navigation_resume_rich_content"
  | "navigation_resume_voice_only"
  | "navigation_resume_no_session";

function mountWidget(
  agentId: ResumeAgent = "navigation_resume",
  attributes: Omit<CustomAttributes, "agent-id"> = {
    "persistent-session": "true",
  }
) {
  return setupWebComponent({
    "agent-id": agentId,
    variant: "compact",
    ...attributes,
  });
}

function storedRecord(
  agentId: ResumeAgent = "navigation_resume"
): NavigationResumeRecord | null {
  const raw = sessionStorage.getItem(STORAGE_KEY_PREFIX + agentId);
  return raw ? (JSON.parse(raw) as NavigationResumeRecord) : null;
}

// Earlier tests' widgets can still connect, so count one agent's connections.
const connectionsOf = (agentId: ResumeAgent) =>
  receivedConnections().filter(
    url => url.searchParams.get("agent_id") === agentId
  );

const resumeButton = () =>
  page.getByRole("button", { name: "Resume call", exact: true });
const callButton = () => page.getByRole("button", { name: "Start a call" });

async function startCall() {
  await callButton().first().click();
}

function expectContextualUpdate(text: string) {
  return expect
    .poll(() => receivedContextualUpdates().join("\n"), { timeout: 5000 })
    .toContain(text);
}

function navigateAway(mount: HTMLElement) {
  window.dispatchEvent(new Event("pagehide"));
  mount.remove();
}

describe("Resuming a call after a navigation", () => {
  beforeAll(() => Worker.start({ quiet: true }));
  afterAll(() => Worker.stop());
  // On mobile the resumed call stays closed, see the mobile test below
  beforeEach(() => page.viewport(1280, 800));
  afterEach(async () => {
    for (const key of Object.keys(sessionStorage)) {
      if (key.startsWith(STORAGE_KEY_PREFIX)) sessionStorage.removeItem(key);
    }
    resetNavigationResumeMock();
    vi.restoreAllMocks();
    await page.viewport(414, 896);
  });

  it("offers the call back on the next page and continues it", async () => {
    const firstMount = mountWidget("navigation_resume", {});
    await startCall();
    await expect
      .element(page.getByText("Looking at womens boots"))
      .toBeInTheDocument();
    navigateAway(firstMount);

    mountWidget("navigation_resume", {});
    await expect.element(resumeButton()).toBeInTheDocument();
    expect(page.getByText("Here are the mens casual shoes").all()).toHaveLength(
      0
    );

    await resumeButton().click();
    await expect
      .element(page.getByRole("button", { name: "End", exact: true }))
      .toBeInTheDocument();
    await expect
      .element(page.getByText("Looking at womens boots"))
      .toBeInTheDocument();
    expect(resumeButton().all()).toHaveLength(0);
    // The same conversation carries on, so the agent needs no summary.
    expect(receivedContextualUpdates()).toHaveLength(0);
  });

  it("connects once and continues from the earlier turns without the agent's setting", async () => {
    const firstMount = mountWidget("navigation_resume_attribute_only");
    await startCall();
    await expect
      .element(page.getByText("Looking at womens boots"))
      .toBeInTheDocument();
    const firstPage = connectionsOf("navigation_resume_attribute_only");
    expect(firstPage).toHaveLength(1);
    expect(firstPage[0]?.searchParams.get("is_persistent")).toBeNull();
    navigateAway(firstMount);

    mountWidget("navigation_resume_attribute_only");
    await resumeButton().click();

    await expect
      .element(page.getByText("Here are the mens casual shoes"))
      .toBeInTheDocument();
    await expectContextualUpdate("Looking at womens boots");
  });

  it("stays minimized until the launcher continues the call", async () => {
    const firstMount = mountWidget();
    await startCall();
    await expect
      .element(page.getByText("Looking at womens boots"))
      .toBeInTheDocument();
    document.dispatchEvent(
      new CustomEvent("elevenlabs-agent:expand", {
        detail: { action: "collapse" },
      })
    );
    navigateAway(firstMount);

    mountWidget();
    await expect.element(resumeButton()).toBeInTheDocument();
    expect(page.getByText("Looking at womens boots").all()).toHaveLength(0);
    await resumeButton().click();

    await expect
      .element(page.getByText("Looking at womens boots"))
      .toBeInTheDocument();
  });

  it("names the resume on a tiny launcher that fits a phone", async () => {
    await page.viewport(320, 640);
    const label = "Möchten Sie das Gespräch fortsetzen?";
    const attributes = {
      "persistent-session": "true",
      variant: "tiny",
      "text-contents": JSON.stringify({ resume_call: label }),
    };
    const firstMount = mountWidget("navigation_resume", attributes);
    await startCall();
    await expect
      .element(page.getByText("Looking at womens boots"))
      .toBeInTheDocument();
    document.dispatchEvent(
      new CustomEvent("elevenlabs-agent:expand", {
        detail: { action: "collapse" },
      })
    );
    navigateAway(firstMount);

    mountWidget("navigation_resume", attributes);
    await expect.element(page.getByText(label)).toBeVisible();
    const launcher = page
      .getByRole("button", { name: label })
      .element()
      .closest(".rounded-compact-sheet")!;
    await expect
      .poll(() => launcher.getBoundingClientRect().left)
      .toBeGreaterThanOrEqual(0);
  });

  it("stays closed on mobile, where the call would cover the page", async () => {
    await page.viewport(414, 896);
    const firstMount = mountWidget();
    await startCall();
    await expect
      .element(page.getByText("Looking at womens boots"))
      .toBeInTheDocument();
    navigateAway(firstMount);

    mountWidget();
    await expect.element(resumeButton()).toBeInTheDocument();
    expect(page.getByText("Looking at womens boots").all()).toHaveLength(0);
  });

  it("does nothing when the option is off", async () => {
    const mount = mountWidget("navigation_resume_attribute_only", {});
    await startCall();
    await expect
      .element(page.getByText("Looking at womens boots"))
      .toBeInTheDocument();

    navigateAway(mount);

    expect(storedRecord("navigation_resume_attribute_only")).toBeNull();
    mountWidget("navigation_resume_attribute_only", {});
    await expect.element(callButton().first()).toBeInTheDocument();
    expect(resumeButton().all()).toHaveLength(0);
  });

  it("leaves a text chat alone", async () => {
    const mount = mountWidget("navigation_resume_text");
    const textInput = page.getByRole("textbox", { name: "Text message input" });
    await textInput.fill("Show me boots");
    await page.getByRole("button", { name: "Send" }).click();
    await expect
      .element(page.getByText("Looking at womens boots"))
      .toBeInTheDocument();

    navigateAway(mount);

    expect(storedRecord("navigation_resume_text")).toBeNull();
  });

  // `navigation_resume`: xi refuses a session that has ended, such as a settled one.
  it.each(["navigation_resume", "navigation_resume_no_session"] as const)(
    "continues from the earlier turns when %s can't be rejoined",
    async agentId => {
      const firstMount = mountWidget(agentId);
      await startCall();
      await expect
        .element(page.getByText("Looking at womens boots"))
        .toBeInTheDocument();
      navigateAway(firstMount);
      const record = storedRecord(agentId);
      if (agentId === "navigation_resume") {
        sessionStorage.setItem(
          STORAGE_KEY_PREFIX + agentId,
          JSON.stringify({ ...record, persistentSessionToken: "expired-token" })
        );
      } else {
        expect(record?.persistentSessionToken).toBeUndefined();
      }

      mountWidget(agentId);
      await resumeButton().click();

      await expect
        .element(page.getByText("Here are the mens casual shoes"))
        .toBeInTheDocument();
      await expectContextualUpdate("Looking at womens boots");
    }
  );

  it("offers the call back again when the call fails to start", async () => {
    const firstMount = mountWidget();
    await startCall();
    await expect
      .element(page.getByText("Looking at womens boots"))
      .toBeInTheDocument();
    navigateAway(firstMount);

    mountWidget();
    const getUserMedia = vi
      .spyOn(navigator.mediaDevices, "getUserMedia")
      .mockRejectedValue(new Error("Microphone permission denied"));
    await resumeButton().click();
    await expect
      .element(page.getByText("An error occurred"))
      .toBeInTheDocument();

    await expect
      .element(page.getByText("Looking at womens boots"))
      .toBeInTheDocument();
    getUserMedia.mockRestore();
    await resumeButton().click();

    await expect
      .element(page.getByRole("button", { name: "End", exact: true }))
      .toBeInTheDocument();
    expect(page.getByText("Microphone permission denied").all()).toHaveLength(
      0
    );
  });

  it("saves no token from an earlier call", async () => {
    const mount = mountWidget("navigation_resume", {});
    await startCall();
    await expect
      .element(page.getByText("Looking at womens boots"))
      .toBeInTheDocument();
    dropConnections();
    await expect.element(callButton().first()).toBeInTheDocument();

    // A host page can take the session off a call.
    mount.addEventListener("elevenlabs-convai:call", event => {
      delete (event as CustomEvent).detail.config.persistentSession;
    });
    await startCall();
    await expect
      .element(page.getByText("Here are the mens casual shoes"))
      .toBeInTheDocument();
    navigateAway(mount);

    expect(storedRecord()).not.toBeNull();
    expect(storedRecord()?.persistentSessionToken).toBeUndefined();
  });

  it("ends an offer that runs out while a resume is failing", async () => {
    const firstMount = mountWidget();
    await startCall();
    await expect
      .element(page.getByText("Looking at womens boots"))
      .toBeInTheDocument();
    navigateAway(firstMount);
    sessionStorage.setItem(
      STORAGE_KEY_PREFIX + "navigation_resume",
      JSON.stringify({
        ...storedRecord(),
        recordedAt: Date.now() - 2 * 60_000 + 1000,
      })
    );

    mountWidget();
    vi.spyOn(navigator.mediaDevices, "getUserMedia").mockImplementation(
      () =>
        new Promise((_, reject) =>
          setTimeout(
            () => reject(new Error("Microphone permission denied")),
            2000
          )
        )
    );
    await resumeButton().click();

    await expect
      .element(page.getByText("You ended the conversation"), { timeout: 5000 })
      .toBeInTheDocument();
    expect(resumeButton().all()).toHaveLength(0);
  });

  it("carries the agent's cards over and continues from a quick reply", async () => {
    const firstMount = mountWidget("navigation_resume_rich_content");
    await startCall();
    await expect.element(page.getByText("Albany")).toBeInTheDocument();
    navigateAway(firstMount);

    mountWidget("navigation_resume_rich_content");
    await expect.element(page.getByText("Albany")).toBeInTheDocument();
    await page.getByRole("button", { name: "Tell me more" }).click();

    await expect.poll(() => resumeButton().all()).toHaveLength(0);
    await expect
      .element(page.getByRole("button", { name: "End", exact: true }))
      .toBeInTheDocument();
    await expect.element(page.getByText("Albany")).toBeInTheDocument();
  });

  it("does not greet again on the continued call", async () => {
    const firstMount = mountWidget("navigation_resume_greeting");
    await startCall();
    await expect
      .element(page.getByText("Welcome to the shop"))
      .toBeInTheDocument();
    navigateAway(firstMount);

    mountWidget("navigation_resume_greeting");
    await resumeButton().click();

    await expect
      .element(page.getByRole("button", { name: "End", exact: true }))
      .toBeInTheDocument();
    expect(page.getByText("Welcome to the shop").all()).toHaveLength(1);
  });

  it("lets the agent greet when it refuses the greeting override", async () => {
    const firstMount = mountWidget("navigation_resume_no_override");
    await startCall();
    await expect
      .element(page.getByText("Welcome to the shop"))
      .toBeInTheDocument();
    navigateAway(firstMount);

    mountWidget("navigation_resume_no_override");
    await resumeButton().click();

    await expect
      .poll(() => page.getByText("Welcome to the shop").all(), {
        timeout: 5000,
      })
      .toHaveLength(2);
    expect(page.getByText("not allowed by config").all()).toHaveLength(0);
    await expectContextualUpdate("Welcome to the shop");
  });

  it("offers the call back from the call button without a transcript", async () => {
    const firstMount = mountWidget("navigation_resume_voice_only");
    await startCall();
    // Nothing shows that the call connected, so navigate once it can be saved.
    await expect
      .poll(() => {
        window.dispatchEvent(new Event("pagehide"));
        return storedRecord("navigation_resume_voice_only");
      })
      .not.toBeNull();
    firstMount.remove();

    mountWidget("navigation_resume_voice_only");
    await resumeButton().click();

    await expect
      .element(page.getByRole("button", { name: "End" }))
      .toBeInTheDocument();
    expect(resumeButton().all()).toHaveLength(0);
  });

  it("keeps the offer through quick navigations, not a long stay", async () => {
    const firstMount = mountWidget();
    await startCall();
    await expect
      .element(page.getByText("Looking at womens boots"))
      .toBeInTheDocument();
    navigateAway(firstMount);
    const recordedAt = storedRecord()?.recordedAt;

    const secondMount = mountWidget();
    await expect.element(resumeButton()).toBeInTheDocument();
    navigateAway(secondMount);
    // Still aging from when the call ended.
    expect(storedRecord()?.recordedAt).toBe(recordedAt);

    const thirdMount = mountWidget();
    await expect
      .element(page.getByText("Looking at womens boots"))
      .toBeInTheDocument();
    await expect.element(resumeButton()).toBeInTheDocument();
    vi.spyOn(Date, "now").mockReturnValue(Date.now() + 10 * 60_000);
    navigateAway(thirdMount);

    mountWidget();
    await expect.element(callButton().first()).toBeInTheDocument();
    expect(resumeButton().all()).toHaveLength(0);
  });

  it("shows the end screen once the offer runs out", async () => {
    const firstMount = mountWidget();
    await startCall();
    await expect
      .element(page.getByText("Looking at womens boots"))
      .toBeInTheDocument();
    navigateAway(firstMount);
    const record = storedRecord();
    expect(record).toBeTruthy();
    // Half a second of its two minutes left.
    sessionStorage.setItem(
      STORAGE_KEY_PREFIX + "navigation_resume",
      JSON.stringify({ ...record, recordedAt: Date.now() - 2 * 60_000 + 500 })
    );

    const secondMount = mountWidget();
    await expect.element(resumeButton()).toBeInTheDocument();

    await expect
      .element(page.getByText("You ended the conversation"))
      .toBeInTheDocument();
    expect(resumeButton().all()).toHaveLength(0);
    navigateAway(secondMount);
    expect(storedRecord()).toBeNull();
  });

  it("shows the end screen when the offer is turned down", async () => {
    const firstMount = mountWidget();
    await startCall();
    await expect
      .element(page.getByText("Looking at womens boots"))
      .toBeInTheDocument();
    navigateAway(firstMount);
    expect(storedRecord()?.conversationId).toBeTruthy();

    const secondMount = mountWidget();
    await page.getByRole("button", { name: "End", exact: true }).click();

    await expect
      .element(page.getByText("You ended the conversation"))
      .toBeInTheDocument();
    expect(resumeButton().all()).toHaveLength(0);
    navigateAway(secondMount);
    expect(storedRecord()).toBeNull();
  });

  it("starts a new conversation from the call button", async () => {
    const firstMount = mountWidget();
    await startCall();
    await expect
      .element(page.getByText("Looking at womens boots"))
      .toBeInTheDocument();
    navigateAway(firstMount);

    mountWidget();
    await expect.element(resumeButton()).toBeInTheDocument();

    await startCall();
    await expect
      .element(page.getByText("Here are the mens casual shoes"))
      .toBeInTheDocument();

    expect(resumeButton().all()).toHaveLength(0);
    expect(page.getByText("Looking at womens boots").all()).toHaveLength(0);
    expect(receivedContextualUpdates()).toHaveLength(0);
  });

  it("waits in the launcher with the side panel, then opens at the latest message", async () => {
    await page.viewport(1280, 800);
    const record: NavigationResumeRecord = {
      recordedAt: Date.now(),
      turns: Array.from({ length: 30 }, (_, i) => ({
        type: "message",
        role: i % 2 ? "agent" : "user",
        message: `Message number ${i}`,
      })),
      micMuted: false,
    };
    sessionStorage.setItem(
      STORAGE_KEY_PREFIX + "navigation_resume",
      JSON.stringify(record)
    );

    mountWidget("navigation_resume", {
      "persistent-session": "true",
      layout: "side-panel",
    });

    const messageButton = page.getByRole("button", { name: "Message" });
    await expect.element(messageButton).toBeInTheDocument();
    expect(page.getByText("Message number 29").all()).toHaveLength(0);
    await messageButton.click();

    const latest = page.getByText("Message number 29");
    await expect.element(latest).toBeInTheDocument();
    const container = latest.element().closest(".overflow-y-auto")!;
    await expect
      .poll(
        () =>
          container.scrollHeight - container.scrollTop - container.clientHeight
      )
      .toBeLessThanOrEqual(16);
  });

  it("continues the conversation when the offer is answered by typing", async () => {
    const firstMount = mountWidget("navigation_resume_greeting");
    await startCall();
    await expect
      .element(page.getByText("Welcome to the shop"))
      .toBeInTheDocument();
    navigateAway(firstMount);

    mountWidget("navigation_resume_greeting");
    await expect.element(resumeButton()).toBeInTheDocument();

    const textInput = page.getByRole("textbox", { name: "Text message input" });
    await textInput.fill("Show me those in black");
    await page.getByRole("button", { name: "Send" }).click();

    await expect
      .element(page.getByText("Those come in black too"))
      .toBeInTheDocument();
    await expect
      .element(page.getByText("Show me those in black"))
      .toBeInTheDocument();
    await expect
      .element(page.getByText("Welcome to the shop"))
      .toBeInTheDocument();
    expect(resumeButton().all()).toHaveLength(0);
    await expectContextualUpdate("Welcome to the shop");
  });
});
