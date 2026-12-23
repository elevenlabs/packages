import { page } from "vitest/browser";
import {
  describe,
  it,
  beforeAll,
  beforeEach,
  expect,
  afterAll,
  afterEach,
  vi,
} from "vitest";
import { Worker } from "../mocks/browser";
import { setupWebComponent } from "../mocks/web-component";

describe("Conversation mode volume", () => {
  const createGain = vi.spyOn(AudioContext.prototype, "createGain");
  const agentVolume = () => createGain.mock.results.at(-1)?.value.gain.value;

  const connecting = page.getByText("Connecting").first();
  const start = page.getByRole("button", { name: "Start a call" });
  const end = page.getByRole("button", { name: "End", exact: true });
  const text = page.getByRole("button", { name: "Text", exact: true });
  const voice = page.getByRole("button", { name: "Voice", exact: true });

  const media = navigator.mediaDevices;
  const openMicrophone = media.getUserMedia.bind(media);
  let allowMicrophone: () => void;

  const connect = async (calls = 1) => {
    allowMicrophone();
    await expect
      .poll(() => createGain.mock.calls.length, { timeout: 10000 })
      .toBe(calls);
    await expect.element(connecting).not.toBeInTheDocument();
  };

  beforeAll(() => Worker.start({ quiet: true }));
  beforeEach(async () => {
    createGain.mockClear();
    const allowed = new Promise<void>(resolve => (allowMicrophone = resolve));
    vi.spyOn(media, "getUserMedia").mockImplementation(async constraints => {
      await allowed;
      return openMicrophone(constraints);
    });
    setupWebComponent({ "agent-id": "mode_toggle", variant: "full" });
    await start.click();
    await expect.element(connecting).toBeInTheDocument();
  });
  afterEach(() => end.click());
  afterAll(() => {
    vi.restoreAllMocks();
    Worker.stop();
  });

  it("should play the agent in voice mode", async () => {
    await connect();
    await expect.element(voice).toHaveAttribute("aria-pressed", "true");
    expect(agentVolume()).toBe(1);
  });

  it("should silence the agent when switched to text after the call connects", async () => {
    await connect();
    await text.click();
    await expect.poll(agentVolume).toBe(0);
  });

  it("should silence the agent when switched to text while connecting", async () => {
    await text.click();
    await connect();
    await expect.element(text).toHaveAttribute("aria-pressed", "true");
    expect(agentVolume()).toBe(0);
  });

  it("should play the agent when switched to text and back while connecting", async () => {
    await text.click();
    await voice.click();
    await connect();
    await expect.element(voice).toHaveAttribute("aria-pressed", "true");
    expect(agentVolume()).toBe(1);
  });

  it("should play the agent in the next call after one that ended in text mode", async () => {
    await text.click();
    await connect();
    await end.click();
    await start.click();
    await connect(2);
    await expect.element(voice).toHaveAttribute("aria-pressed", "true");
    expect(agentVolume()).toBe(1);
  });
});
