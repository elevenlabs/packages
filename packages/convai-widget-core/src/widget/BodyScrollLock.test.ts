import { page } from "vitest/browser";
import { describe, it, beforeAll, expect, afterAll } from "vitest";
import { Worker } from "../mocks/browser";
import { setupWebComponent } from "../mocks/web-component";

describe("Body scroll lock", () => {
  beforeAll(() => Worker.start({ quiet: true }));
  afterAll(() => Worker.stop());

  it("pins the page while fullscreen and restores it on collapse", async () => {
    const spacer = document.createElement("div");
    spacer.style.height = "3000px";
    document.body.append(spacer);
    document.body.style.color = "rgb(1, 2, 3)";
    window.scrollTo(0, 500);

    setupWebComponent({
      "agent-id": "basic",
      variant: "compact",
      "text-input": "true",
    });
    await page.getByRole("button", { name: "Message" }).click();
    await page.getByRole("button", { name: "Accept" }).click();

    await expect.poll(() => document.body.style.position).toBe("fixed");
    expect(document.body.style.top).toBe("-500px");

    // The test widget is absolute, so the pinned page carries it off screen
    const collapse = page.getByRole("button", { name: "Collapse" }).first();
    (collapse.element() as HTMLElement).click();

    await expect.poll(() => document.body.style.position).toBe("");
    expect(document.body.style.top).toBe("");
    expect(document.body.style.color).toBe("rgb(1, 2, 3)");
    expect(window.scrollY).toBe(500);

    spacer.remove();
    document.body.style.color = "";
  });
});
