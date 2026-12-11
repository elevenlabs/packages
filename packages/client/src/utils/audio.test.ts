import { afterEach, describe, expect, it, vi } from "vitest";

import { arrayBufferToBase64, base64ToArrayBuffer } from "./audio.js";

function bytesOfLength(length: number) {
  const bytes = new Uint8Array(length);
  for (let i = 0; i < length; i++) {
    bytes[i] = (i * 31 + 7) & 0xff;
  }
  return bytes;
}

// An independent, deliberately simple encoder to compare against.
const ALPHABET =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
function referenceBase64(bytes: Uint8Array) {
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const b = bytes[i + 1] ?? 0;
    const c = bytes[i + 2] ?? 0;
    const triple = (a << 16) | (b << 8) | c;
    out += ALPHABET[(triple >> 18) & 63] + ALPHABET[(triple >> 12) & 63];
    out += i + 1 < bytes.length ? ALPHABET[(triple >> 6) & 63] : "=";
    out += i + 2 < bytes.length ? ALPHABET[triple & 63] : "=";
  }
  return out;
}

function referenceDecode(base64: string) {
  return Uint8Array.from(atob(base64), char => char.charCodeAt(0));
}

const SIZES = [0, 1, 2, 3, 4096, 8000, 0x8000, 0x8000 + 1, 300_000];

type MutableStatics = Record<string, unknown>;
const prototype = Uint8Array.prototype as unknown as MutableStatics;
const constructor = Uint8Array as unknown as MutableStatics;
// Runtimes that ship the native methods (current browsers, newer Node) have
// them as non-enumerable built-ins, so they are restored by descriptor.
const originalToBase64 = Object.getOwnPropertyDescriptor(prototype, "toBase64");
const originalFromBase64 = Object.getOwnPropertyDescriptor(
  constructor,
  "fromBase64"
);
const runtimeHasNativeBase64 = !!originalToBase64 && !!originalFromBase64;

function setNativeBase64(toBase64: unknown, fromBase64: unknown) {
  delete prototype.toBase64;
  delete constructor.fromBase64;
  if (toBase64 !== undefined) {
    Object.defineProperty(prototype, "toBase64", {
      value: toBase64,
      configurable: true,
      writable: true,
    });
  }
  if (fromBase64 !== undefined) {
    Object.defineProperty(constructor, "fromBase64", {
      value: fromBase64,
      configurable: true,
      writable: true,
    });
  }
}

afterEach(() => {
  delete prototype.toBase64;
  delete constructor.fromBase64;
  if (originalToBase64) {
    Object.defineProperty(prototype, "toBase64", originalToBase64);
  }
  if (originalFromBase64) {
    Object.defineProperty(constructor, "fromBase64", originalFromBase64);
  }
});

describe("base64 audio helpers without native Uint8Array base64 support", () => {
  it.each(SIZES)("encodes %i bytes like a reference encoder", size => {
    setNativeBase64(undefined, undefined);
    const bytes = bytesOfLength(size);

    expect(arrayBufferToBase64(bytes.buffer)).toBe(referenceBase64(bytes));
  });

  it.each(SIZES)("round-trips %i bytes", size => {
    setNativeBase64(undefined, undefined);
    const bytes = bytesOfLength(size);

    const decoded = base64ToArrayBuffer(arrayBufferToBase64(bytes.buffer));

    expect(new Uint8Array(decoded)).toEqual(bytes);
  });
});

describe("base64 audio helpers with native Uint8Array base64 support", () => {
  it("uses Uint8Array.prototype.toBase64 and Uint8Array.fromBase64", () => {
    const toBase64 = vi.fn(function (this: Uint8Array) {
      return referenceBase64(this);
    });
    const fromBase64 = vi.fn(referenceDecode);
    setNativeBase64(toBase64, fromBase64);
    const bytes = bytesOfLength(8000);

    const encoded = arrayBufferToBase64(bytes.buffer);
    const decoded = base64ToArrayBuffer(encoded);

    expect(toBase64).toHaveBeenCalledTimes(1);
    expect(fromBase64).toHaveBeenCalledWith(encoded);
    expect(encoded).toBe(referenceBase64(bytes));
    expect(new Uint8Array(decoded)).toEqual(bytes);
  });
});

// Runs in the browser test project, where Chromium ships the native methods,
// and is skipped in Node versions that don't.
describe.runIf(runtimeHasNativeBase64)(
  "base64 audio helpers with the runtime's own native base64 support",
  () => {
    it.each(SIZES)("encodes and decodes %i bytes like the fallback", size => {
      const bytes = bytesOfLength(size);

      const encoded = arrayBufferToBase64(bytes.buffer);

      expect(encoded).toBe(referenceBase64(bytes));
      expect(new Uint8Array(base64ToArrayBuffer(encoded))).toEqual(bytes);
    });
  }
);
