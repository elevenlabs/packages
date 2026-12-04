import { page } from "vitest/browser";
import { describe, it, beforeAll, expect, afterAll } from "vitest";
import { Worker } from "../mocks/browser";
import { setupWebComponent } from "../mocks/web-component";

const statusPill = (label: string) =>
  page.getByText(label).first().element().closest(".rounded-bubble")!;

describe("Voice level", () => {
  beforeAll(() => Worker.start({ quiet: true }));
  afterAll(() => Worker.stop());

  it("should show mic level bars and switch to muted and back", async () => {
    setupWebComponent({
      "agent-id": "basic",
      transcript: "true",
      "mic-muting": "true",
    });
    await page.getByRole("button", { name: "Start a call" }).click();
    await page.getByRole("button", { name: "Accept" }).click();
    await expect.element(page.getByText("Listening").first()).toBeVisible();
    expect(statusPill("Listening").querySelectorAll("span")).toHaveLength(3);

    await page.getByRole("button", { name: "Mute microphone" }).first().click();
    await expect.element(page.getByText("Mic muted").first()).toBeVisible();
    const mutedPill = statusPill("Mic muted");
    expect(mutedPill.querySelector('slot[name="icon-mic-off"]')).not.toBeNull();
    expect(mutedPill.querySelectorAll("span")).toHaveLength(0);

    // The label swaps back as fast as the bars, without the speaking delay
    await page.getByRole("button", { name: "Mute microphone" }).first().click();
    await expect
      .element(page.getByText("Mic muted").first(), { timeout: 250 })
      .not.toBeInTheDocument();
    await expect.element(page.getByText("Listening").first()).toBeVisible();
  });
});
