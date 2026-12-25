import { page } from "vitest/browser";
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { Conversation, VoiceConversation } from "@elevenlabs/client";
import { Worker } from "../mocks/browser";
import { setupWebComponent } from "../mocks/web-component";

// `slow_handshake` holds the connection open for 300ms, which keeps the
// widget inside `Conversation.startSession` long enough to act on it.
describe("Call start lifecycle", () => {
  beforeAll(() => Worker.start({ quiet: true }));
  afterAll(() => Worker.stop());
  afterEach(() => vi.restoreAllMocks());

  // Resolves with every conversation the widget managed to open.
  function trackStarts() {
    const started: Promise<Conversation>[] = [];
    const original = Conversation.startSession.bind(Conversation);
    const startSession = vi
      .spyOn(Conversation, "startSession")
      .mockImplementation(options => {
        const pending = original(options);
        started.push(pending);
        return pending;
      });
    return { startSession, started };
  }

  it("ends a call whose widget was removed while it was connecting (#1312)", async () => {
    const endSession = vi.spyOn(VoiceConversation.prototype, "endSession");
    const { started } = trackStarts();
    const element = setupWebComponent({ "agent-id": "slow_handshake" });
    await page.getByRole("button", { name: "Start a call" }).click();
    await page.getByRole("button", { name: "Accept" }).click();
    await expect.poll(() => started.length).toBe(1);

    element.remove();

    const conversation = await started[0];
    // The connection finishes after the widget is gone and must be closed,
    // otherwise the socket and the microphone stay live with no UI.
    await expect.poll(() => endSession.mock.contexts).toContain(conversation);
    await expect.poll(() => conversation.isOpen()).toBe(false);
  });

  it("starts a single call when Start is triggered twice before the lock is taken (#1314)", async () => {
    const { startSession, started } = trackStarts();
    const element = setupWebComponent({ "agent-id": "slow_handshake" });
    const start = page.getByRole("button", { name: "Start a call" });
    await expect.element(start).toBeVisible();
    const button = start.element() as HTMLElement;
    await start.click();
    // A second trigger while the terms are still pending, as with a double
    // click on a slow device or a programmatic start.
    button.click();
    await page.getByRole("button", { name: "Accept" }).click();

    await expect.poll(() => started.length).toBeGreaterThan(0);
    // Let a duplicate start, if any, get as far as the client.
    await new Promise(resolve => setTimeout(resolve, 500));
    expect(startSession).toHaveBeenCalledTimes(1);
    expect(started).toHaveLength(1);
    element.remove();
  });
});
