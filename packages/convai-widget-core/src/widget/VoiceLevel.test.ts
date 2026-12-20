import { page } from "vitest/browser";
import { describe, it, beforeAll, expect, afterAll } from "vitest";
import { Worker } from "../mocks/browser";
import { setupWebComponent } from "../mocks/web-component";

const muteButton = () =>
  page.getByRole("button", { name: "Mute microphone" }).first();
const muteControl = () => muteButton().element().parentElement!;

describe("Voice level", () => {
  beforeAll(() => Worker.start({ quiet: true }));
  afterAll(() => Worker.stop());

  it("should show mic level bars beside the mute button and hide them while muted", async () => {
    setupWebComponent({
      "agent-id": "basic",
      transcript: "true",
      "mic-muting": "true",
    });
    await page.getByRole("button", { name: "Start a call" }).click();
    await page.getByRole("button", { name: "Accept" }).click();
    await expect.element(page.getByText("Listening").first()).toBeVisible();
    await expect
      .poll(
        () => muteControl().querySelectorAll("[data-voice-level] span").length
      )
      .toBe(3);

    await muteButton().click();
    await expect.element(page.getByText("Mic muted").first()).toBeVisible();
    expect(
      muteButton().element().querySelector('slot[name="icon-mic-off"]')
    ).not.toBeNull();
    await expect
      .poll(() => muteControl().querySelector("[data-voice-level]"))
      .toBeNull();

    // The label swaps back as fast as the bars, without the speaking delay
    await muteButton().click();
    await expect
      .element(page.getByText("Mic muted").first(), { timeout: 250 })
      .not.toBeInTheDocument();
    await expect.element(page.getByText("Listening").first()).toBeVisible();
  });
});
