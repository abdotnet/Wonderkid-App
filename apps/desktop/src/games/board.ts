// The one Phaser renderer for every interaction. Games supply data; this draws and judges it.
import * as Phaser from "phaser";
import { find, moves, open, shortest, type Move, type Point } from "./puzzles";
import type { Challenge } from "./types";

export const WIDTH = 800;
export const HEIGHT = 480;

export interface BoardHost {
  /** A wrong attempt. The child may always try again. */
  wrong: () => void;
  /** `clean` is false when it was solved with a lot of trial and error. */
  solved: (clean: boolean) => void;
}

const INK = "#1e293b";
const FONT = "system-ui, 'Segoe UI', 'Segoe UI Emoji', sans-serif";
const WHITE = 0xffffff, INDIGO = 0x6366f1, GREEN = 0xbbf7d0, AMBER = 0xfde68a, PALE = 0xc7d2fe;

interface Tile {
  box: Phaser.GameObjects.Container;
  back: Phaser.GameObjects.Rectangle;
  text: Phaser.GameObjects.Text;
}

class Board extends Phaser.Scene {
  private finished = false;
  /** Everything that can be tapped, for keyboard players. */
  private targets: Phaser.GameObjects.Rectangle[] = [];
  private focused = -1;
  private ring?: Phaser.GameObjects.Rectangle;

  constructor(private challenge: Challenge, private host: BoardHost) {
    super("board");
  }

  create() {
    this.listen();
    const c = this.challenge;
    switch (c.kind) {
      case "choose": return this.chooseBoard(c);
      case "order": return this.orderBoard(c);
      case "match": return this.matchBoard(c);
      case "sort": return this.sortBoard(c);
      case "memory": return this.memoryBoard(c);
      case "maze": return this.mazeBoard(c);
      case "robot": return this.robotBoard(c);
      case "paint": return this.paintBoard(c);
    }
  }

  /** Arrows move between tiles and Enter or Space taps. In a maze the arrows walk the mouse. */
  private listen() {
    const usable = () => this.targets.filter((t) => t.active && t.input?.enabled);
    const move = (step: number) => {
      const list = usable();
      if (!list.length) return;
      this.focused = (this.focused + step + list.length) % list.length;
      const bounds = list[this.focused].getBounds();
      this.ring ??= this.add.rectangle(0, 0, 1, 1).setStrokeStyle(6, 0xf59e0b);
      this.ring.setPosition(bounds.centerX, bounds.centerY).setSize(bounds.width + 8, bounds.height + 8).setVisible(true);
      this.children.bringToTop(this.ring);
    };
    const parent = this.game.canvas.parentElement;
    const onKey = (event: KeyboardEvent) => {
      const arrow = event.key.startsWith("Arrow");
      if (arrow && this.challenge.kind !== "maze") move(event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 1);
      else if (event.key === "Enter" || event.key === " ") usable()[this.focused]?.emit("pointerup");
      else if (!arrow) return;
      event.preventDefault();
    };
    parent?.addEventListener("keydown", onKey);
    this.events.once("destroy", () => parent?.removeEventListener("keydown", onKey));
    this.input.on("pointerdown", () => this.ring?.setVisible(false));
  }

  private solve(clean = true) {
    if (this.finished) return;
    this.finished = true;
    this.host.solved(clean);
  }

  private label(x: number, y: number, value: string, size: number, width?: number) {
    return this.add
      .text(x, y, value, {
        fontFamily: FONT,
        fontSize: `${size}px`,
        color: INK,
        align: "center",
        wordWrap: width ? { width } : undefined,
      })
      .setOrigin(0.5);
  }

  /** A button whose text shrinks until it fits. */
  private tile(x: number, y: number, w: number, h: number, value: string, onTap: () => void, size = 30): Tile {
    const back = this.add.rectangle(0, 0, w, h, WHITE).setStrokeStyle(3, INDIGO);
    const text = this.label(0, 0, value, size, w - 12);
    for (let s = size; s > 12 && (text.height > h - 8 || text.width > w - 6); s -= 2) text.setFontSize(s - 2);
    const box = this.add.container(x, y, [back, text]);
    back.setInteractive({ useHandCursor: true }).on("pointerup", () => !this.finished && onTap());
    this.targets.push(back);
    return { box, back, text };
  }

  private shake(target: Phaser.GameObjects.Container) {
    if (this.tweens.isTweening(target)) return;
    this.tweens.add({ targets: target, x: target.x + 8, duration: 60, yoyo: true, repeat: 3 });
  }

  private reject(tile: Tile) {
    tile.back.setFillStyle(AMBER);
    this.shake(tile.box);
    this.time.delayedCall(500, () => tile.back.active && tile.back.setFillStyle(WHITE));
    this.host.wrong();
  }

  private settle(tile: Tile) {
    tile.back.setFillStyle(GREEN).disableInteractive();
  }

  private chooseBoard(c: Extract<Challenge, { kind: "choose" }>) {
    if (c.visual) this.label(400, 90, c.visual, c.visual.length > 24 ? 40 : 64, 760);
    const long = c.options.some((o) => o.length > 22);
    const columns = long ? 1 : 2;
    const h = long ? 62 : 90;
    const rows = Math.ceil(c.options.length / columns);
    const top = (c.visual ? 320 : 240) - ((rows - 1) * (h + 12)) / 2;
    c.options.forEach((option, i) => {
      const x = columns === 1 ? 400 : 210 + (i % 2) * 380;
      const tile = this.tile(x, top + Math.floor(i / columns) * (h + 12), long ? 720 : 350, h, option, () => {
        if (i !== c.answer) return this.reject(tile);
        this.settle(tile);
        this.solve();
      });
    });
  }

  /** Lets a tile be dragged; `drop` returns false to send it home. A plain tap still works. */
  private draggable(tile: Tile, drop: (x: number, y: number) => void) {
    this.input.setDraggable(tile.back);
    let home: Point = [tile.box.x, tile.box.y];
    let moved = false;
    tile.back.on("dragstart", () => {
      home = [tile.box.x, tile.box.y];
      moved = false;
      this.children.bringToTop(tile.box);
    });
    tile.back.on("drag", (pointer: Phaser.Input.Pointer) => {
      if (Phaser.Math.Distance.Between(pointer.x, pointer.y, pointer.downX, pointer.downY) < 10) return;
      moved = true;
      tile.box.setPosition(pointer.x, pointer.y);
    });
    tile.back.on("dragend", (pointer: Phaser.Input.Pointer) => {
      if (!moved) return;
      tile.box.setPosition(...home);
      drop(pointer.x, pointer.y);
    });
    return () => moved;
  }

  private orderBoard(c: Extract<Challenge, { kind: "order" }>) {
    const n = c.items.length;
    const vertical = c.items.some((item) => item.length > 10);
    const w = vertical ? 370 : Math.min(130, 770 / n - 8);
    const h = vertical ? Math.min(70, 440 / n - 8) : 80;
    const slot = (i: number): Point =>
      vertical ? [205, 240 + (i - (n - 1) / 2) * (h + 8)] : [400 + (i - (n - 1) / 2) * (w + 8), 130];
    const source = (i: number): Point => (vertical ? [595, slot(i)[1]] : [slot(i)[0], 330]);

    for (let i = 0; i < n; i++) {
      const [x, y] = slot(i);
      this.add.rectangle(x, y, w, h, PALE, 0.4).setStrokeStyle(2, INDIGO);
      this.label(x, y, String(i + 1), 18).setAlpha(0.5);
    }

    let next = 0;
    c.shuffled.forEach((item, i) => {
      const place = () => {
        // Compare text, so repeated letters may be used in either order.
        if (item !== c.items[next]) return this.reject(tile);
        this.settle(tile);
        this.input.setDraggable(tile.back, false);
        const [x, y] = slot(next++);
        this.tweens.add({ targets: tile.box, x, y, duration: 200 });
        if (next === n) this.solve();
      };
      let dragged = () => false;
      const tile: Tile = this.tile(...source(i), w, h, item, () => !dragged() && place(), vertical ? 22 : 34);
      dragged = this.draggable(tile, (x, y) => {
        if (vertical ? x < 400 : y < 230) place();
      });
    });
  }

  private matchBoard(c: Extract<Challenge, { kind: "match" }>) {
    const n = c.left.length;
    const y = (i: number) => 240 + (i - (n - 1) / 2) * 105;
    let chosen: { index: number; tile: Tile } | null = null;
    let done = 0;
    const right: Tile[] = [];
    c.left.forEach((value, index) => {
      const tile: Tile = this.tile(210, y(index), 320, 90, value, () => {
        chosen?.tile.back.setFillStyle(WHITE);
        chosen = { index, tile };
        tile.back.setFillStyle(PALE);
      });
    });
    c.right.forEach((value, i) => {
      right[i] = this.tile(590, y(i), 320, 90, value, () => {
        if (!chosen) return this.shake(right[i].box);
        if (c.answer[chosen.index] !== i) return this.reject(right[i]);
        this.settle(chosen.tile);
        this.settle(right[i]);
        chosen = null;
        if (++done === n) this.solve();
      });
    });
  }

  private sortBoard(c: Extract<Challenge, { kind: "sort" }>) {
    const binWidth = 780 / c.bins.length - 12;
    const binX = (i: number) => 10 + (i + 0.5) * (780 / c.bins.length);
    const filled = c.bins.map(() => 0);
    let chosen: { place: (bin: number) => void; tile: Tile } | null = null;
    let done = 0;

    c.bins.forEach((name, i) => {
      const bin = this.add.rectangle(binX(i), 345, binWidth, 250, PALE, 0.5).setStrokeStyle(3, INDIGO);
      this.label(binX(i), 238, name, 24, binWidth - 8);
      bin.setInteractive({ useHandCursor: true }).on("pointerup", () => chosen?.place(i));
      this.targets.push(bin);
    });

    const columns = Math.min(4, c.items.length);
    c.items.forEach((item, i) => {
      const x = 400 + ((i % columns) - (columns - 1) / 2) * 192;
      const y = 50 + Math.floor(i / columns) * 82;
      const place = (bin: number) => {
        chosen?.tile.back.setFillStyle(WHITE);
        chosen = null;
        if (bin !== item.bin) return this.reject(tile);
        this.settle(tile);
        this.input.setDraggable(tile.back, false);
        const row = filled[bin]++;
        this.tweens.add({ targets: tile.box, x: binX(bin), y: 275 + row * 48, scaleX: 0.75, scaleY: 0.6, duration: 200 });
        if (++done === c.items.length) this.solve();
      };
      let dragged = () => false;
      const tile: Tile = this.tile(x, y, 180, 70, item.label, () => {
        if (dragged()) return;
        chosen?.tile.back.setFillStyle(WHITE);
        chosen = { place, tile };
        tile.back.setFillStyle(PALE);
      }, 24);
      dragged = this.draggable(tile, (dropX, dropY) => {
        if (dropY > 220) place(Math.min(c.bins.length - 1, Math.max(0, Math.floor(dropX / (800 / c.bins.length)))));
      });
    });
  }

  private memoryBoard(c: Extract<Challenge, { kind: "memory" }>) {
    const columns = c.cards.length <= 6 ? 3 : c.cards.length <= 16 ? 4 : 5;
    const rows = Math.ceil(c.cards.length / columns);
    const size = Math.min(112, 460 / rows - 10);
    let shown: { tile: Tile; face: string }[] = [];
    const found = new Set<Tile>();
    let misses = 0;

    c.cards.forEach((face, i) => {
      const x = 400 + ((i % columns) - (columns - 1) / 2) * (size + 12);
      const y = 240 + (Math.floor(i / columns) - (rows - 1) / 2) * (size + 10);
      const flip = (tile: Tile, up: boolean) => {
        tile.text.setVisible(up);
        tile.back.setFillStyle(up ? WHITE : INDIGO);
      };
      const tile: Tile = this.tile(x, y, size, size, face, () => {
        if (shown.length === 2 || found.has(tile) || shown.some((s) => s.tile === tile)) return;
        flip(tile, true);
        shown.push({ tile, face });
        if (shown.length < 2) return;
        const [a, b] = shown;
        if (a.face === b.face) {
          [a.tile, b.tile].forEach((t) => {
            found.add(t);
            this.settle(t);
          });
          shown = [];
          if (found.size === c.cards.length) this.solve(misses <= c.cards.length / 2);
        } else {
          misses++;
          this.time.delayedCall(900, () => {
            flip(a.tile, false);
            flip(b.tile, false);
            shown = [];
          });
        }
      }, size * 0.6);
      flip(tile, false);
    });
  }

  private mazeBoard(c: Extract<Challenge, { kind: "maze" }>) {
    const { grid } = c;
    const size = Math.floor(Math.min(600 / grid[0].length, 450 / grid.length));
    const left = 320 - (size * grid[0].length) / 2;
    const top = 240 - (size * grid.length) / 2;
    const centre = ([x, y]: Point): Point => [left + (x + 0.5) * size, top + (y + 0.5) * size];
    grid.forEach((row, y) =>
      [...row].forEach((cell, x) =>
        this.add.rectangle(...centre([x, y]), size, size, cell === "#" ? 0x4338ca : WHITE),
      ),
    );
    this.label(...centre(find(grid, "G")), "🧀", size * 0.7);
    let at = find(grid, "S");
    const mouse = this.label(...centre(at), "🐭", size * 0.7);
    const best = shortest(grid) ?? 0;
    let taken = 0;

    const step = (move: Move) => {
      const to: Point = [at[0] + moves[move][0], at[1] + moves[move][1]];
      if (this.finished || !open(grid, to)) return;
      at = to;
      taken++;
      mouse.setPosition(...centre(at));
      if (grid[at[1]][at[0]] === "G") this.solve(taken <= best * 2);
    };
    (Object.keys(moves) as Move[]).forEach((move) => {
      const [dx, dy] = moves[move];
      const arrow = { up: "⬆️", down: "⬇️", left: "⬅️", right: "➡️" }[move];
      this.tile(715 + dx * 52, 380 + dy * 52, 48, 48, arrow, () => step(move), 24);
      this.input.keyboard?.on(`keydown-${move.toUpperCase()}`, () => step(move));
    });
    this.input.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
      const dx = Math.floor((pointer.x - left) / size) - at[0];
      const dy = Math.floor((pointer.y - top) / size) - at[1];
      const move = (Object.keys(moves) as Move[]).find((m) => moves[m][0] === dx && moves[m][1] === dy);
      if (move) step(move);
    });
  }

  private robotBoard(c: Extract<Challenge, { kind: "robot" }>) {
    const { grid } = c;
    const size = Math.floor(420 / grid.length);
    const centre = ([x, y]: Point): Point => [30 + (x + 0.5) * size, 30 + (y + 0.5) * size];
    grid.forEach((row, y) =>
      [...row].forEach((cell, x) =>
        this.add.rectangle(...centre([x, y]), size - 3, size - 3, cell === "#" ? 0x475569 : WHITE).setStrokeStyle(2, PALE),
      ),
    );
    const start = find(grid, "S");
    this.label(...centre(find(grid, "G")), "⭐", size * 0.6);
    const robot = this.label(...centre(start), "🤖", size * 0.65);

    const arrows: Record<Move, string> = { up: "⬆️", down: "⬇️", left: "⬅️", right: "➡️" };
    let program: { move: Move; times: number }[] = [];
    let running = false;
    this.label(635, 30, `Your program (up to ${c.maxSteps})`, 20);
    const shown = this.label(635, 130, "", 28, 300);
    const redraw = () => shown.setText(program.map((p) => arrows[p.move] + (p.times > 1 ? `×${p.times}` : "")).join("  "));
    const edit = (change: () => void) => {
      if (running) return;
      change();
      redraw();
    };

    (Object.keys(moves) as Move[]).forEach((move, i) =>
      this.tile(530 + i * 70, 250, 62, 62, arrows[move], () =>
        edit(() => program.length < c.maxSteps && program.push({ move, times: 1 })), 28),
    );
    if (c.repeat) {
      this.tile(560, 330, 120, 56, "Repeat ↻", () =>
        edit(() => {
          const last = program[program.length - 1];
          if (last && last.times < 5) last.times++;
        }), 22);
    }
    this.tile(710, 330, 120, 56, "Undo", () => edit(() => program.pop()), 22);

    const stop = (success: boolean) => {
      if (success) return this.solve();
      this.host.wrong();
      this.shake(run.box);
      this.time.delayedCall(700, () => {
        robot.setPosition(...centre(start));
        running = false;
      });
    };
    const run = this.tile(635, 420, 270, 62, "▶ Run", () => {
      if (running || !program.length) return;
      running = true;
      const path = program.flatMap((p) => Array<Move>(p.times).fill(p.move));
      let at = start;
      const next = () => {
        const move = path.shift();
        if (!move) return stop(false);
        const to: Point = [at[0] + moves[move][0], at[1] + moves[move][1]];
        if (!open(grid, to)) return stop(false);
        at = to;
        this.tweens.add({
          targets: robot,
          x: centre(at)[0],
          y: centre(at)[1],
          duration: 250,
          onComplete: () => (grid[at[1]][at[0]] === "G" ? stop(true) : next()),
        });
      };
      next();
    }, 30);
  }

  private paintBoard(c: Extract<Challenge, { kind: "paint" }>) {
    const sheet = this.add.rectangle(400, 205, 780, 390, WHITE).setStrokeStyle(3, INDIGO).setInteractive();
    const ink = this.add.graphics();
    const stamps: Phaser.GameObjects.Text[] = [];
    let colour = 0x1e293b;
    let stamp: string | null = null;
    let last: Phaser.Math.Vector2 | null = null;

    const inside = (p: Phaser.Input.Pointer) => sheet.getBounds().contains(p.x, p.y);
    sheet.on("pointerdown", (p: Phaser.Input.Pointer) => {
      if (stamp) return void stamps.push(this.label(p.x, p.y, stamp, 52));
      last = new Phaser.Math.Vector2(p.x, p.y);
      ink.fillStyle(colour).fillCircle(p.x, p.y, 5);
    });
    this.input.on("pointermove", (p: Phaser.Input.Pointer) => {
      if (!last || !p.isDown || !inside(p)) return void (last = null);
      ink.lineStyle(10, colour).lineBetween(last.x, last.y, p.x, p.y);
      ink.fillStyle(colour).fillCircle(p.x, p.y, 5);
      last.set(p.x, p.y);
    });
    this.input.on("pointerup", () => (last = null));

    [0x1e293b, 0xef4444, 0xf97316, 0xfacc15, 0x22c55e, 0x3b82f6, 0xa855f7].forEach((value, i) => {
      this.add
        .circle(30 + i * 40, 440, 16, value)
        .setStrokeStyle(2, WHITE)
        .setInteractive({ useHandCursor: true })
        .on("pointerup", () => {
          colour = value;
          stamp = null;
        });
    });
    c.stamps.forEach((s, i) => this.tile(330 + i * 46, 440, 42, 42, s, () => (stamp = s), 24));
    this.tile(745, 440, 90, 42, "Clear", () => {
      ink.clear();
      stamps.splice(0).forEach((s) => s.destroy());
    }, 20);
  }
}

export function mountBoard(parent: HTMLElement, challenge: Challenge, host: BoardHost): { destroy: () => void } {
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    width: WIDTH,
    height: HEIGHT,
    backgroundColor: "#eef2ff",
    scale: { mode: Phaser.Scale.FIT },
    audio: { noAudio: true },
    banner: false,
    scene: new Board(challenge, host),
  });
  return { destroy: () => game.destroy(true) };
}
