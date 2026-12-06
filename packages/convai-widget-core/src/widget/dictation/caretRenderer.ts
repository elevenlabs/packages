export const CARET_W = 2;

// The caret pulses between full and faded instead of blinking
const OSC_OMEGA = (Math.PI * 2) / 1300;
const MIN_ALPHA = 0.4;

// Padding around the drawn bar so rounded corners aren't clipped
const BOX_PAD = 6;
const CARET_RADIUS = 1;
const BLOCK_RADIUS = 4;
// Time constant (s) for easing the caret <-> block corner rounding
const ROUND_EASE_TAU = 0.07;

const REVEAL_STIFFNESS = 1850;
const REVEAL_DAMPING = 89;
const SPRING_MAX_STEP = 0.008;
const SETTLE_DISP = 0.4;
const SETTLE_VEL = 0.2;
// Short words wait for the cover edge; long words start revealing before it settles
const REVEAL_MAX_WAIT_MS = 75;
// Smaller unanimated moves are scroll noise, so the bar shifts instead of snapping
const MOVE_SNAP_EPS = 0.75;

interface Spring {
  val: number;
  vel: number;
  target: number;
}

/** Draws the dictation caret inside `container`; each new word is covered, then wiped into view. */
export class DictationCaretRenderer {
  private overlay: HTMLDivElement;
  private canvas: HTMLCanvasElement;
  private ctx2d: CanvasRenderingContext2D | null;

  private revealEdge: Spring = { val: 0, vel: 0, target: 0 };
  private coverEdge: Spring = { val: 0, vel: 0, target: 0 };
  private caretEndX = 0;
  private caretEndY = 0;
  private lineY = 0;
  private caretH = 20;
  private initialized = false;
  private blockAmount = 0;
  private revealFront = Number.NaN;
  private revealFrontT = 0;
  private revealQueue: number[] = [];
  private drawRaf = 0;
  private lastFrame = 0;

  constructor(
    private container: HTMLElement,
    private color: string
  ) {
    this.overlay = document.createElement("div");
    this.overlay.style.cssText =
      "position:absolute;left:0;top:0;pointer-events:none;z-index:1";
    this.canvas = document.createElement("canvas");
    this.canvas.style.cssText = "display:block;width:100%;height:100%";
    this.overlay.appendChild(this.canvas);
    container.appendChild(this.overlay);
    this.ctx2d = this.canvas.getContext("2d");
    this.drawRaf = requestAnimationFrame(this.draw);
  }

  /** Moves the caret; `animate` marks a newly revealed word. */
  setTarget(x: number, y: number, lineH: number, animate: boolean) {
    this.caretH = lineH;
    if (!this.initialized) {
      this.snapCaret(x, y);
      this.initialized = true;
    } else if (animate) {
      this.startReveal(x, y);
    } else {
      this.reposition(x, y);
    }
  }

  destroy() {
    cancelAnimationFrame(this.drawRaf);
    this.overlay.remove();
  }

  private snapCaret(x: number, y: number) {
    this.revealEdge = { val: x, vel: 0, target: x };
    this.coverEdge = { val: x, vel: 0, target: x };
    this.caretEndX = x;
    this.caretEndY = y;
    this.lineY = y;
    this.revealQueue = [];
    this.revealFront = Number.NaN;
  }

  private startReveal(toX: number, toY: number) {
    const sameLine = Math.abs(toY - this.caretEndY) <= this.caretH * 0.6;
    // Line wraps and backward moves relocate the caret instead of wiping
    if (!sameLine || toX <= this.caretEndX + CARET_W) {
      this.snapCaret(toX, toY);
      return;
    }
    this.caretEndX = toX;
    this.caretEndY = toY;
    this.lineY = toY;
    this.coverEdge = { val: toX, vel: 0, target: toX };
    this.revealQueue.push(toX);
  }

  private reposition(x: number, y: number) {
    const dx = x - this.caretEndX;
    if (Math.abs(dx) > MOVE_SNAP_EPS) {
      this.snapCaret(x, y);
      return;
    }
    this.revealEdge.val += dx;
    this.revealEdge.target += dx;
    this.coverEdge.val += dx;
    this.coverEdge.target += dx;
    this.revealQueue = this.revealQueue.map(end => end + dx);
    this.lineY += y - this.caretEndY;
    this.caretEndX = x;
    this.caretEndY = y;
  }

  private stepSpring(s: Spring, dt: number) {
    const steps = Math.max(1, Math.ceil(dt / SPRING_MAX_STEP));
    const h = dt / steps;
    for (let i = 0; i < steps; i++) {
      const force =
        -REVEAL_STIFFNESS * (s.val - s.target) - REVEAL_DAMPING * s.vel;
      s.vel += force * h;
      s.val += s.vel * h;
    }
  }

  private advanceReveal(now: number, rawDt: number) {
    if (this.revealQueue.length === 0) return;
    const front = this.revealQueue[0];
    if (front !== this.revealFront) {
      this.revealFront = front;
      this.revealFrontT = now;
    }
    this.revealEdge.target = front;
    const coverReached = this.coverEdge.val >= front - SETTLE_DISP;
    const waitedEnough = now - this.revealFrontT >= REVEAL_MAX_WAIT_MS;
    if (!coverReached && !waitedEnough) return;

    // A backlog speeds the sweep up so it keeps pace with fast speech
    const backlog = Math.min(this.revealQueue.length - 1, 6);
    this.stepSpring(this.revealEdge, rawDt * (1 + backlog * 0.5));
    // Flow through word ends reached this frame without stopping at each
    while (
      this.revealQueue.length > 1 &&
      this.revealEdge.val >= this.revealQueue[0] - SETTLE_DISP
    ) {
      this.revealQueue.shift();
      this.revealEdge.target = this.revealQueue[0];
    }
    const settled =
      Math.abs(this.revealEdge.val - this.revealEdge.target) < SETTLE_DISP &&
      Math.abs(this.revealEdge.vel) < SETTLE_VEL;
    if (this.revealQueue.length === 1 && settled) {
      this.revealQueue = [];
      this.revealEdge = { val: this.caretEndX, vel: 0, target: this.caretEndX };
    }
  }

  private draw = () => {
    const c = this.ctx2d;
    if (!c || !this.container.isConnected) return;

    const now = performance.now();
    const rawDt = Math.min(
      this.lastFrame ? (now - this.lastFrame) / 1000 : 1 / 60,
      0.1
    );
    this.lastFrame = now;
    this.advanceReveal(now, rawDt);

    // Clamp so an overshoot never draws past the cover edge
    const x0 = Math.min(this.revealEdge.val, this.coverEdge.val);
    const x1 = this.coverEdge.val + CARET_W;
    const boxLeft = x0 - BOX_PAD;
    const boxW = x1 - x0 + BOX_PAD * 2;
    const boxH = this.caretH + BOX_PAD * 2;
    const style = this.overlay.style;
    style.transform = `translate(${boxLeft}px, ${this.lineY - BOX_PAD}px)`;
    style.width = `${boxW}px`;
    style.height = `${boxH}px`;

    const dpr = window.devicePixelRatio || 1;
    const targetW = Math.max(1, Math.round(boxW * dpr));
    const targetH = Math.max(1, Math.round(boxH * dpr));
    if (this.canvas.width !== targetW) this.canvas.width = targetW;
    if (this.canvas.height !== targetH) this.canvas.height = targetH;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, boxW, boxH);

    const barW = Math.max(x1 - x0, CARET_W);
    const blockTarget = x1 - x0 > CARET_W * 1.5 ? 1 : 0;
    this.blockAmount +=
      (blockTarget - this.blockAmount) *
      (1 - Math.exp(-rawDt / ROUND_EASE_TAU));
    const radius = Math.min(
      CARET_RADIUS + (BLOCK_RADIUS - CARET_RADIUS) * this.blockAmount,
      barW / 2,
      this.caretH / 2
    );

    const pulse = (Math.sin(now * OSC_OMEGA) + 1) / 2;
    c.globalAlpha = MIN_ALPHA + (1 - MIN_ALPHA) * pulse;
    c.fillStyle = this.color;
    c.beginPath();
    c.roundRect(BOX_PAD, BOX_PAD, barW, this.caretH, radius);
    c.fill();
    // Soften the reveal edge while the caret is a block
    const fadeW = Math.min(barW * 0.5 * this.blockAmount, barW);
    if (fadeW > 0.5) {
      const mask = c.createLinearGradient(BOX_PAD, 0, BOX_PAD + fadeW, 0);
      mask.addColorStop(0, "rgba(0,0,0,0.35)");
      mask.addColorStop(1, "rgba(0,0,0,1)");
      c.globalAlpha = 1;
      c.globalCompositeOperation = "destination-in";
      c.fillStyle = mask;
      c.fillRect(0, 0, boxW, boxH);
      c.globalCompositeOperation = "source-over";
    }

    this.drawRaf = requestAnimationFrame(this.draw);
  };
}
