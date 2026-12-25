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
import { Worker } from "../mocks/browser";
import { setupWebComponent } from "../mocks/web-component";

const USER_ID_KEY = "elevenlabs_convai_user_id";

function throwSecurityError(): never {
  throw new DOMException("Access is denied", "SecurityError");
}

describe("Blocked browser storage", () => {
  const originalLocalStorage = Object.getOwnPropertyDescriptor(
    window,
    "localStorage"
  );

  beforeAll(() => Worker.start({ quiet: true }));
  afterAll(() => Worker.stop());
  afterEach(() => {
    vi.restoreAllMocks();
    if (originalLocalStorage) {
      Object.defineProperty(window, "localStorage", originalLocalStorage);
    }
    try {
      localStorage.removeItem(USER_ID_KEY);
      localStorage.removeItem("terms_default");
    } catch {
      // ignore cleanup failures
    }
  });

  it.each([
    ["no user-id", { "agent-id": "basic" }],
    ["terms_key with user-id", { "agent-id": "localized", "user-id": "u1" }],
    ["terms_key without user-id", { "agent-id": "localized" }],
  ] as const)(
    "starts a call when Storage methods throw SecurityError (%s)",
    async (_, attributes) => {
      vi.spyOn(Storage.prototype, "getItem").mockImplementation(
        throwSecurityError
      );
      vi.spyOn(Storage.prototype, "setItem").mockImplementation(
        throwSecurityError
      );

      setupWebComponent({ ...attributes, variant: "compact" });

      await page.getByRole("button", { name: "Start a call" }).click();
      await page.getByRole("button", { name: "Accept" }).click();
      await expect
        .element(page.getByRole("button", { name: "End", exact: true }))
        .toBeVisible();
    }
  );

  it("starts a call when accessing window.localStorage itself throws SecurityError", async () => {
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      get: throwSecurityError,
    });

    setupWebComponent({ "agent-id": "localized", variant: "compact" });

    await page.getByRole("button", { name: "Start a call" }).click();
    await page.getByRole("button", { name: "Accept" }).click();
    await expect
      .element(page.getByRole("button", { name: "End", exact: true }))
      .toBeVisible();
  });

  it("persists user id and terms acceptance normally when storage is available", async () => {
    setupWebComponent({ "agent-id": "localized", variant: "compact" });

    await page.getByRole("button", { name: "Start a call" }).click();
    await page.getByRole("button", { name: "Accept" }).click();
    await expect
      .element(page.getByRole("button", { name: "End", exact: true }))
      .toBeVisible();

    expect(localStorage.getItem("terms_default")).toBe("true");
    expect(localStorage.getItem(USER_ID_KEY)).toBeTruthy();
  });
});
