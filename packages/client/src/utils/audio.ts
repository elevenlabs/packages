// `Uint8Array.prototype.toBase64` and `Uint8Array.fromBase64` (TC39 "Uint8Array
// to/from base64") are much faster than going through a binary string, but are
// not in every runtime yet (and not in the ES2022 lib types), so they are
// feature-detected with a fallback.
type Base64Uint8Array = Uint8Array & { toBase64(): string };
type Base64Uint8ArrayConstructor = typeof Uint8Array & {
  fromBase64(base64: string): Uint8Array<ArrayBuffer>;
};

// Checked on every call rather than once at load: a typeof check costs nothing
// next to the conversion, and it keeps the helpers correct if a polyfill is
// installed after this module has loaded.
function hasNativeToBase64(bytes: Uint8Array): bytes is Base64Uint8Array {
  return typeof (bytes as Partial<Base64Uint8Array>).toBase64 === "function";
}

function hasNativeFromBase64(
  ctor: typeof Uint8Array
): ctor is Base64Uint8ArrayConstructor {
  return (
    typeof (ctor as Partial<Base64Uint8ArrayConstructor>).fromBase64 ===
    "function"
  );
}

// Passing a whole buffer as arguments to String.fromCharCode overflows the call
// stack for large buffers (a RangeError past roughly 125 kB in Chrome), so the
// fallback converts it in chunks.
const FROM_CHAR_CODE_CHUNK_SIZE = 0x8000;

export function arrayBufferToBase64(b: ArrayBufferLike) {
  const bytes = new Uint8Array(b);
  if (hasNativeToBase64(bytes)) {
    return bytes.toBase64();
  }
  let binary = "";
  for (let i = 0; i < bytes.length; i += FROM_CHAR_CODE_CHUNK_SIZE) {
    binary += String.fromCharCode.apply(
      null,
      bytes.subarray(i, i + FROM_CHAR_CODE_CHUNK_SIZE) as unknown as number[]
    );
  }
  return btoa(binary);
}

export function base64ToArrayBuffer(base64: string): ArrayBuffer {
  if (hasNativeFromBase64(Uint8Array)) {
    const bytes = Uint8Array.fromBase64(base64);
    // The spec returns a view over a buffer of exactly this size; slice
    // anyway in case a polyfill hands back a view into a larger pool.
    return bytes.byteOffset === 0 &&
      bytes.byteLength === bytes.buffer.byteLength
      ? bytes.buffer
      : bytes.buffer.slice(
          bytes.byteOffset,
          bytes.byteOffset + bytes.byteLength
        );
  }
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes.buffer;
}
