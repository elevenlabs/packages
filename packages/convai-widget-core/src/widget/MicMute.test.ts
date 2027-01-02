import { page } from "vitest/browser";
import { describe, it, beforeAll, expect, afterAll, vi } from "vitest";
import { VoiceConversation } from "@elevenlabs/client";
import { Worker } from "../mocks/browser";
import { setupWebComponent } from "../mocks/web-component";

describe("Mic mute", () => {
  beforeAll(() => Worker.start({ quiet: true }));
  afterAll(() => Worker.stop());

  it("should keep the mic muted when muted before the call connects", async () => {
    const setMicMuted = vi.spyOn(VoiceConversation.prototype, "setMicMuted");
    setupWebComponent({ "agent-id": "slow_handshake" });
    await page.getByRole("button", { name: "Start a call" }).click();
    await page.getByRole("button", { name: "Accept" }).click();
    await page.getByRole("button", { name: "Mute microphone" }).click();
    expect(setMicMuted).not.toHaveBeenCalled();

    await expect.poll(() => setMicMuted.mock.lastCall).toEqual([true]);
    await expect.element(page.getByText("Mic muted").first()).toBeVisible();
    setMicMuted.mockRestore();
  });
});
