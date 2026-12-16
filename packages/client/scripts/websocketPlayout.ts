import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { chromium } from "playwright";

const {
  values: { runs, formats, deliveries, out },
} = parseArgs({
  options: {
    runs: { type: "string", default: "3" },
    formats: {
      type: "string",
      default: "pcm_16000,pcm_24000,pcm_44100,pcm_48000,ulaw_8000",
    },
    deliveries: { type: "string", default: "burst,paced" },
    out: { type: "string", default: "websocket-playout.jsonl" },
  },
});

// Never fetched: page.route serves it, so the page gets a secure context for getUserMedia
const HARNESS_URL = "https://playout-harness.elevenlabs.io/";
const SIGNED_URL =
  "wss://playout-harness.elevenlabs.io/v1/convai/conversation?agent_id=playout-harness";
const TONE_HZ = 440;
const TONE_MS = 3000;
const CHUNK_MS = 100;
const LEAD_MS = { burst: 1000, paced: 200 };
const JITTER_MS = [0, 60, -40, 30, -50, 20, 50, -30, 10, -20];
const WINDOW_MS = 25;
const MAX_DEVIATION = 0.005;

type Delivery = keyof typeof LEAD_MS;

function encodeUlaw(sample: number): number {
  const sign = sample < 0 ? 0x80 : 0;
  const magnitude = Math.min(Math.abs(sample), 32635) + 0x84;
  const exponent = Math.max(0, Math.floor(Math.log2(magnitude)) - 7);
  const mantissa = (magnitude >> (exponent + 3)) & 0x0f;
  return ~(sign | (exponent << 4) | mantissa) & 0xff;
}

function toneChunks(outputFormat: string): string[] {
  const [format, rate] = outputFormat.split("_");
  const sampleRate = Number(rate);
  const samplesPerChunk = (sampleRate * CHUNK_MS) / 1000;
  return Array.from({ length: TONE_MS / CHUNK_MS }, (_, chunk) => {
    const samples = Array.from({ length: samplesPerChunk }, (_, i) =>
      Math.round(
        Math.sin(
          (2 * Math.PI * TONE_HZ * (chunk * samplesPerChunk + i)) / sampleRate
        ) *
          0.5 *
          32767
      )
    );
    const bytes =
      format === "ulaw"
        ? Buffer.from(samples.map(encodeUlaw))
        : Buffer.from(Int16Array.from(samples).buffer);
    return bytes.toString("base64");
  });
}

function sendTimesMs(delivery: Delivery): number[] {
  return Array.from({ length: TONE_MS / CHUNK_MS }, (_, i) =>
    Math.max(
      0,
      i * CHUNK_MS -
        LEAD_MS[delivery] +
        (delivery === "burst" ? JITTER_MS[i % JITTER_MS.length] : 0)
    )
  );
}

function analyse({
  recorded,
  sampleRate,
}: {
  recorded: number[];
  sampleRate: number;
}) {
  const onset = recorded.findIndex(sample => Math.abs(sample) > 0.1);
  if (onset < 0) return { error: "no tone recorded" };
  const end =
    recorded.length -
    [...recorded].reverse().findIndex(sample => Math.abs(sample) > 0.1);
  const tone = recorded.slice(onset, end);
  const crossings = tone
    .slice(1)
    .map((sample, i) => ({ previous: tone[i], sample, i }))
    .filter(({ previous, sample }) => previous < 0 && sample >= 0)
    .map(({ previous, sample, i }) => i + -previous / (sample - previous));
  const expectedPeriod = sampleRate / TONE_HZ;
  const irregular = crossings
    .slice(1)
    .map((at, i) => ({
      ms: Math.round((crossings[i] / sampleRate) * 1000),
      period: at - crossings[i],
    }))
    .filter(({ period }) => Math.abs(period / expectedPeriod - 1) > 0.01)
    .map(({ ms, period }) => ({ ms, period: +period.toFixed(1) }));
  const windowSize = (sampleRate * WINDOW_MS) / 1000;
  const windows = Array.from(
    { length: Math.floor(crossings.at(-1)! / windowSize) },
    (_, i) => {
      const inWindow = crossings.filter(
        at => at >= i * windowSize && at < (i + 1) * windowSize
      );
      const hz =
        inWindow.length > 2
          ? ((inWindow.length - 1) * sampleRate) /
            (inWindow.at(-1)! - inWindow[0])
          : 0;
      return { ms: i * WINDOW_MS, hz: +hz.toFixed(1) };
    }
  );
  const offPitch = windows.filter(
    ({ hz }) => Math.abs(hz / TONE_HZ - 1) > MAX_DEVIATION
  );
  return {
    toneMs: Math.round((tone.length / sampleRate) * 1000),
    irregular,
    offPitch,
  };
}

const clientScript = await readFile(
  new URL("../dist/lib.iife.js", import.meta.url),
  "utf8"
);
const browser = await chromium.launch({
  channel: "chromium",
  headless: true,
  ignoreDefaultArgs: ["--mute-audio"],
  args: [
    "--use-fake-ui-for-media-stream",
    "--autoplay-policy=no-user-gesture-required",
  ],
});

const cases = formats!
  .split(",")
  .flatMap(outputFormat =>
    (deliveries!.split(",") as Delivery[]).flatMap(delivery =>
      Array.from({ length: Number(runs) }, (_, run) => ({
        outputFormat,
        delivery,
        run: run + 1,
      }))
    )
  );

const results = [];
for (const { outputFormat, delivery, run } of cases) {
  const context = await browser.newContext({ permissions: ["microphone"] });
  const page = await context.newPage();
  await page.route(HARNESS_URL, route =>
    route.fulfill({
      contentType: "text/html",
      body: "<!doctype html><title>playout</title>",
    })
  );
  const chunks = toneChunks(outputFormat);
  const times = sendTimesMs(delivery);
  let startTone: () => void = () => {};
  const toneStarted = new Promise<void>(resolve => (startTone = resolve));
  await page.routeWebSocket(
    /^wss:\/\/playout-harness\.elevenlabs\.io\//,
    ws => {
      let initiated = false;
      ws.onMessage(() => {
        if (initiated) return;
        initiated = true;
        ws.send(
          JSON.stringify({
            type: "conversation_initiation_metadata",
            conversation_initiation_metadata_event: {
              conversation_id: `playout-${outputFormat}-${delivery}-${run}`,
              agent_output_audio_format: outputFormat,
              user_input_audio_format: "pcm_16000",
            },
          })
        );
        void toneStarted.then(() => {
          for (const [i, audio] of chunks.entries()) {
            setTimeout(
              () =>
                ws.send(
                  JSON.stringify({
                    type: "audio",
                    audio_event: { audio_base_64: audio, event_id: 1 },
                  })
                ),
              times[i]
            );
          }
        });
      });
    }
  );
  await page.exposeFunction("__startTone", () => startTone());
  await page.goto(HARNESS_URL);
  await page.addScriptTag({ content: clientScript });

  const recordedPromise = page.evaluate(
    async ({ signedUrl, toneMs, leadMs }) => {
      const probe = await navigator.mediaDevices.getUserMedia({ audio: true });
      for (const track of probe.getTracks()) track.stop();
      const devices = await navigator.mediaDevices.enumerateDevices();
      const input = devices.find(
        ({ kind, label }) =>
          kind === "audioinput" && label.includes("BlackHole")
      );
      const output = devices.find(
        ({ kind, label }) =>
          kind === "audiooutput" && label.includes("BlackHole")
      );
      if (!input || !output) throw new Error("BlackHole not found");

      const recordContext = new AudioContext({
        sinkId: { type: "none" },
      } as AudioContextOptions);
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          deviceId: { exact: input.deviceId },
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      });
      await recordContext.audioWorklet.addModule(
        URL.createObjectURL(
          new Blob(
            [
              `registerProcessor("recorder", class extends AudioWorkletProcessor {
                process([input]) { if (input[0]) this.port.postMessage(input[0].slice()); return true; }
              });`,
            ],
            { type: "application/javascript" }
          )
        )
      );
      const recorder = new AudioWorkletNode(recordContext, "recorder");
      const blocks: Float32Array[] = [];
      recorder.port.onmessage = ({ data }) => blocks.push(data);
      recordContext.createMediaStreamSource(stream).connect(recorder);
      await recordContext.resume();

      const { Conversation } = Reflect.get(window, "ElevenLabsClient");
      const conversation = await Conversation.startSession({
        signedUrl,
        connectionType: "websocket",
        connectionDelay: { default: 0 },
        inputDeviceId: input.deviceId,
        outputDeviceId: output.deviceId,
      });
      Reflect.get(window, "__startTone")();
      await new Promise(resolve => setTimeout(resolve, toneMs + leadMs + 1000));
      await conversation.endSession();
      for (const track of stream.getTracks()) track.stop();
      await recordContext.close();
      return {
        sampleRate: recordContext.sampleRate,
        recorded: blocks.flatMap(block => Array.from(block)),
      };
    },
    { signedUrl: SIGNED_URL, toneMs: TONE_MS, leadMs: LEAD_MS[delivery] }
  );
  const recording = await recordedPromise;
  await context.close();

  const analysis = analyse(recording);
  results.push({ outputFormat, delivery, run, ...analysis });
  const summary =
    "error" in analysis
      ? analysis.error
      : `tone ${analysis.toneMs} ms (sent ${TONE_MS}) | dropouts ${analysis.irregular.length} | off-pitch windows ${analysis.offPitch.length}` +
        (analysis.offPitch.length
          ? ` first ${JSON.stringify(analysis.offPitch.slice(0, 4))}`
          : "");
  console.log(`${outputFormat} ${delivery} #${run}: ${summary}`);
}

await browser.close();
await writeFile(out!, results.map(result => JSON.stringify(result)).join("\n"));
const flagged = results.filter(
  result =>
    "error" in result || result.irregular.length || result.offPitch.length
);
console.log(
  `${flagged.length}/${results.length} runs had dropouts or off-pitch windows. Details: ${out}`
);
assert(results.length === cases.length);
