import { page, userEvent } from "vitest/browser";
import { it, beforeAll, expect, afterAll } from "vitest";
import { Worker } from "../mocks/browser";
import { setupWebComponent } from "../mocks/web-component";

beforeAll(() => Worker.start({ quiet: true }));
afterAll(() => Worker.stop());

// Chromium sends Escape to the same close watchers as Android's back button
it("closes the mobile fullscreen sheet on back", async () => {
  const widget = setupWebComponent({
    "agent-id": "basic",
    "text-input": "true",
    "mobile-fullscreen": "true",
  });
  const input = page.getByRole("textbox", { name: "Text message input" });
  // The listener attaches after the first paint, so keep sending until it lands
  await expect
    .poll(() => {
      widget.dispatchEvent(
        new CustomEvent("elevenlabs-agent:expand", {
          detail: { action: "expand" },
        })
      );
      return input.query() !== null;
    })
    .toBe(true);

  await userEvent.keyboard("{Escape}");
  await expect.element(input).not.toBeInTheDocument();
});
