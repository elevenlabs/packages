import { page } from "vitest/browser";
import { describe, it, beforeAll, afterAll, expect } from "vitest";
import { Worker } from "../mocks/browser";
import { setupWebComponent } from "../mocks/web-component";

describe("Dictation", () => {
  beforeAll(() => Worker.start({ quiet: true }));
  afterAll(() => Worker.stop());

  const textInput = () =>
    page.getByRole("textbox", { name: "Text message input" });

  it("hides the dictation button unless the agent enables it", async () => {
    setupWebComponent({ "agent-id": "no_file_upload" });

    await expect.element(textInput()).toBeVisible();
    await expect
      .element(page.getByRole("button", { name: "Dictate a message" }))
      .not.toBeInTheDocument();
  });

  it("writes the transcript after the typed text and unlocks the input when stopped", async () => {
    setupWebComponent({ "agent-id": "dictation" });
    await textInput().fill("Hi there");

    await page.getByRole("button", { name: "Dictate a message" }).click();
    await expect.element(textInput()).toHaveValue("Hi there hello");
    await expect.element(textInput()).toHaveAttribute("readonly");
    await expect
      .element(textInput())
      .toHaveStyle({ caretColor: "rgba(0, 0, 0, 0)" });

    await page.getByRole("button", { name: "Stop dictating" }).click();
    await expect.element(textInput()).toHaveValue("Hi there hello world");
    await expect.element(textInput()).not.toHaveAttribute("readonly");
    await expect
      .element(textInput())
      .not.toHaveStyle({ caretColor: "rgba(0, 0, 0, 0)" });
    await expect
      .element(page.getByRole("button", { name: "Dictate a message" }))
      .toBeVisible();
  });

  it("explains when dictation can't start", async () => {
    setupWebComponent({ "agent-id": "dictation_unavailable" });

    await page.getByRole("button", { name: "Dictate a message" }).click();

    await expect
      .element(page.getByText("Dictation isn't available right now"))
      .toBeVisible();
    await expect
      .element(page.getByRole("button", { name: "Dictate a message" }))
      .toBeVisible();
  });
});
