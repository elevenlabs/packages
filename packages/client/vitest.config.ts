import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vitest/config";

const browser = () => ({
  enabled: true,
  instances: [
    {
      browser: "chromium" as const,
      provider: playwright({
        launchOptions: {
          args: [
            "--use-fake-device-for-media-stream",
            "--use-fake-ui-for-media-stream",
          ],
        },
        contextOptions: {
          permissions: ["microphone"],
        },
      }),
    },
  ],
});

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: "Unit tests",
          environment: "node",
          include: ["src/**/*.test.ts"],
          exclude: [
            "src/index.test.ts",
            "src/utils/input.test.ts",
            "src/utils/selfHostedWorklets.test.ts",
            "src/playbackPitch.test.ts",
          ],
        },
      },
      {
        test: {
          name: "Browser tests",
          include: [
            "src/index.test.ts",
            "src/utils/input.test.ts",
            "src/utils/selfHostedWorklets.test.ts",
          ],
          browser: browser(),
        },
      },
      // Real-time audio is unreliable on shared CI runners
      ...(process.env.PLAYBACK_PITCH_TESTS
        ? [
            {
              test: {
                name: "Playback pitch tests",
                include: ["src/playbackPitch.test.ts"],
                browser: browser(),
              },
            },
          ]
        : []),
    ],
  },
});
