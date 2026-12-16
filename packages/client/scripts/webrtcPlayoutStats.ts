import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { chromium } from "playwright";

const {
  values: {
    runs,
    duration,
    interval,
    out,
    "jitter-buffer-target": jitterBufferTarget,
  },
} = parseArgs({
  options: {
    runs: { type: "string", default: "20" },
    duration: { type: "string", default: "8000" },
    interval: { type: "string", default: "250" },
    out: { type: "string", default: "webrtc-playout-stats.jsonl" },
    "jitter-buffer-target": { type: "string" },
  },
});

const apiKey = process.env.ELEVENLABS_API_KEY;
const agentId = process.env.ELEVENLABS_AGENT_ID;
const apiOrigin =
  process.env.ELEVENLABS_API_ORIGIN ?? "https://api.elevenlabs.io";
const livekitUrl = process.env.ELEVENLABS_LIVEKIT_URL;
assert(apiKey, "Set ELEVENLABS_API_KEY");
assert(agentId, "Set ELEVENLABS_AGENT_ID");

// Never fetched: page.route serves it, so the page gets a secure context for getUserMedia
const HARNESS_URL = "https://playout-harness.elevenlabs.io/";
const STAT_FIELDS = [
  "packetsReceived",
  "packetsLost",
  "jitter",
  "totalSamplesReceived",
  "concealedSamples",
  "silentConcealedSamples",
  "insertedSamplesForDeceleration",
  "removedSamplesForAcceleration",
  "jitterBufferDelay",
  "jitterBufferTargetDelay",
  "jitterBufferEmittedCount",
  "audioLevel",
] as const;

type Sample = { t: number } & Partial<
  Record<(typeof STAT_FIELDS)[number], number>
>;

function silentWav({ seconds }: { seconds: number }): Buffer {
  const sampleRate = 48000;
  const dataSize = sampleRate * seconds * 2;
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + dataSize, 4);
  header.write("WAVEfmt ", 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(dataSize, 40);
  return Buffer.concat([header, Buffer.alloc(dataSize)]);
}

async function fetchToken(): Promise<string> {
  const response = await fetch(
    `${apiOrigin}/v1/convai/conversation/token?agent_id=${encodeURIComponent(agentId ?? "")}`,
    { headers: { "xi-api-key": apiKey ?? "" } }
  );
  assert(response.ok, `Token request failed with ${response.status}`);
  const body: unknown = await response.json();
  assert(
    typeof body === "object" &&
      body !== null &&
      "token" in body &&
      typeof body.token === "string",
    "Token response has no token"
  );
  return body.token;
}

function windowed({
  samples,
  windowMs,
}: {
  samples: Sample[];
  windowMs: number;
}) {
  const startIndex = samples.findIndex(
    ({ totalSamplesReceived = 0 }) => totalSamplesReceived > 0
  );
  if (startIndex < 0) return [];
  const step = Math.max(1, Math.round(windowMs / Number(interval)));
  const picked = samples.slice(startIndex).filter((_, i) => i % step === 0);
  return picked.slice(1).map((sample, i) => {
    const previous = picked[i];
    const delta = (field: (typeof STAT_FIELDS)[number]) =>
      (sample[field] ?? 0) - (previous[field] ?? 0);
    const received = delta("totalSamplesReceived");
    const percent = (value: number) =>
      received > 0 ? Math.round((value / received) * 1000) / 10 : 0;
    const emitted = delta("jitterBufferEmittedCount");
    return {
      atMs: Math.round(sample.t - picked[0].t),
      accelerated: percent(delta("removedSamplesForAcceleration")),
      decelerated: percent(delta("insertedSamplesForDeceleration")),
      concealed: percent(
        delta("concealedSamples") - delta("silentConcealedSamples")
      ),
      bufferMs:
        emitted > 0
          ? Math.round((delta("jitterBufferDelay") / emitted) * 1000)
          : undefined,
    };
  });
}

const fakeMic = join(await mkdtemp(join(tmpdir(), "playout-")), "silence.wav");
await writeFile(fakeMic, silentWav({ seconds: 30 }));
const clientScript = await readFile(
  new URL("../dist/lib.iife.js", import.meta.url),
  "utf8"
);

const browser = await chromium.launch({
  headless: true,
  args: [
    "--use-fake-device-for-media-stream",
    "--use-fake-ui-for-media-stream",
    `--use-file-for-fake-audio-capture=${fakeMic}`,
  ],
});

const results = [];
for (let run = 1; run <= Number(runs); run++) {
  const context = await browser.newContext({ permissions: ["microphone"] });
  const page = await context.newPage();
  await page.route(HARNESS_URL, route =>
    route.fulfill({
      contentType: "text/html",
      body: "<!doctype html><title>playout</title>",
    })
  );
  await page.addInitScript(() => {
    const NativePeerConnection = window.RTCPeerConnection;
    const connections: RTCPeerConnection[] = [];
    Object.assign(window, { __peerConnections: connections });
    window.RTCPeerConnection = class extends NativePeerConnection {
      constructor(configuration?: RTCConfiguration) {
        super(configuration);
        connections.push(this);
      }
    };
  });
  await page.goto(HARNESS_URL);
  await page.addScriptTag({ content: clientScript });

  const token = await fetchToken();
  const samples: Sample[] = await page.evaluate(
    async ({
      token,
      livekitUrl,
      duration,
      interval,
      fields,
      jitterBufferTarget,
    }) => {
      const { Conversation } = Reflect.get(window, "ElevenLabsClient");
      const connections: RTCPeerConnection[] = Reflect.get(
        window,
        "__peerConnections"
      );
      const pinJitterBuffer =
        jitterBufferTarget === undefined
          ? undefined
          : setInterval(() => {
              for (const receiver of connections.flatMap(pc =>
                pc.getReceivers()
              )) {
                if (
                  receiver.track.kind === "audio" &&
                  receiver.jitterBufferTarget !== jitterBufferTarget
                ) {
                  receiver.jitterBufferTarget = jitterBufferTarget;
                }
              }
            }, 10);
      const conversation = await Conversation.startSession({
        conversationToken: token,
        connectionType: "webrtc",
        ...(livekitUrl ? { livekitUrl } : {}),
      });
      const started = performance.now();
      const collected = [];
      while (performance.now() - started < duration) {
        const reports = await Promise.all(connections.map(pc => pc.getStats()));
        const inbound = reports
          .flatMap(report => Array.from(report.values()))
          .find(stat => stat.type === "inbound-rtp" && stat.kind === "audio");
        collected.push({
          t: performance.now() - started,
          ...Object.fromEntries(
            fields
              .filter(field => field in (inbound ?? {}))
              .map(field => [field, inbound[field]])
          ),
        });
        await new Promise(resolve => setTimeout(resolve, interval));
      }
      clearInterval(pinJitterBuffer);
      await conversation.endSession();
      return collected;
    },
    {
      token,
      livekitUrl,
      duration: Number(duration),
      interval: Number(interval),
      jitterBufferTarget:
        jitterBufferTarget === undefined
          ? undefined
          : Number(jitterBufferTarget),
      fields: [...STAT_FIELDS],
    }
  );
  await context.close();

  const windows = windowed({ samples, windowMs: 500 });
  const worst = windows.reduce(
    (max, { accelerated, decelerated }) =>
      Math.max(max, accelerated, decelerated),
    0
  );
  results.push({ run, worst, windows, samples });
  console.log(
    `run ${run}: worst time-stretch ${worst}% | ` +
      windows
        .slice(0, 12)
        .map(
          ({ atMs, accelerated, decelerated }) =>
            `${atMs}ms +${decelerated}/-${accelerated}`
        )
        .join(" ")
  );
}

await browser.close();
await writeFile(out, results.map(result => JSON.stringify(result)).join("\n"));
const flagged = results.filter(({ worst }) => worst >= 2);
console.log(
  `${flagged.length}/${results.length} runs stretched audio by 2% or more in a 500 ms window. Details: ${out}`
);
