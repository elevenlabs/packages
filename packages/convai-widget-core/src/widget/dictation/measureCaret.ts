const COPIED_STYLES = [
  "paddingTop",
  "paddingRight",
  "paddingBottom",
  "paddingLeft",
  "borderTopWidth",
  "borderRightWidth",
  "borderBottomWidth",
  "borderLeftWidth",
  "fontStyle",
  "fontVariant",
  "fontWeight",
  "fontStretch",
  "fontSize",
  "lineHeight",
  "fontFamily",
  "textAlign",
  "textTransform",
  "textIndent",
  "letterSpacing",
  "wordSpacing",
  "tabSize",
] as const;

/** Measures the caret at `position` with a hidden copy placed beside the textarea, so shadow-root fonts apply. */
export function measureCaret(
  el: HTMLTextAreaElement,
  position: number
): { x: number; y: number; h: number } {
  const computed = getComputedStyle(el);
  const mirror = document.createElement("div");
  const ms = mirror.style;
  ms.position = "absolute";
  ms.visibility = "hidden";
  ms.left = "0";
  ms.top = "0";
  ms.margin = "0";
  ms.pointerEvents = "none";
  ms.boxSizing = "border-box";
  ms.width = `${el.getBoundingClientRect().width}px`;
  ms.borderStyle = "solid";
  ms.whiteSpace = "pre-wrap";
  ms.overflowWrap = "break-word";
  ms.overflowY = el.scrollHeight > el.clientHeight ? "scroll" : "hidden";
  for (const key of COPIED_STYLES) ms[key] = computed[key];

  let textBefore = el.value.substring(0, position);
  if (textBefore.endsWith("\n")) textBefore += " ";
  mirror.textContent = textBefore;

  // One character's line box matches the native caret height better than line-height
  const lineProbe = document.createElement("span");
  lineProbe.textContent = "|";
  mirror.appendChild(lineProbe);
  const marker = document.createElement("span");
  marker.textContent = el.value.substring(position) || ".";

  const host = el.parentNode ?? document.body;
  host.appendChild(mirror);
  const lineH =
    lineProbe.getBoundingClientRect().height ||
    Number.parseFloat(computed.lineHeight) ||
    Math.round(Number.parseFloat(computed.fontSize) * 1.2);
  mirror.removeChild(lineProbe);
  mirror.appendChild(marker);

  const mirrorRect = mirror.getBoundingClientRect();
  const markerRect = marker.getBoundingClientRect();
  mirror.remove();

  return {
    x: markerRect.left - mirrorRect.left - el.scrollLeft,
    y: markerRect.top - mirrorRect.top - el.scrollTop,
    h: lineH,
  };
}
