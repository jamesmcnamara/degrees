import { afterEach, beforeEach, expect, test } from "bun:test";
import { startScrollToTopOnFocus } from "./useScrollToTopOnFocus";

class TestElement {
  isContentEditable = false;
  scrollTop = 0;
  scrollLeft = 0;
  selectionStart = 0;
  selectionEnd = 0;
  scrollCalls: ScrollIntoViewOptions[] = [];

  scrollIntoView(options: ScrollIntoViewOptions) {
    this.scrollCalls.push(options);
    this.scrollTop = 0;
    this.scrollLeft = 0;
  }
}

class TestTextarea extends TestElement {}
class TestInput extends TestElement {
  type = "text";
}

class TestDocument extends EventTarget {
  activeElement: TestElement | null = null;
  hidden = false;
}

let doc: TestDocument;
let win: EventTarget;
let frames: Map<number, FrameRequestCallback>;
let cleanup: () => void;
let restoreGlobals: () => void;

beforeEach(() => {
  doc = new TestDocument();
  win = new EventTarget();
  frames = new Map();
  let frameId = 0;
  const replacements = {
    document: doc,
    window: win,
    HTMLElement: TestElement,
    HTMLTextAreaElement: TestTextarea,
    HTMLInputElement: TestInput,
    requestAnimationFrame: (callback: FrameRequestCallback) => {
      frames.set(++frameId, callback);
      return frameId;
    },
    cancelAnimationFrame: (id: number) => frames.delete(id),
  };
  const originals = Object.keys(replacements).map((key) => [
    key,
    Object.getOwnPropertyDescriptor(globalThis, key),
  ] as const);
  Object.entries(replacements).forEach(([key, value]) =>
    Object.defineProperty(globalThis, key, { configurable: true, value }),
  );
  restoreGlobals = () => {
    originals.forEach(([key, descriptor]) => {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    });
  };
  cleanup = startScrollToTopOnFocus();
});

afterEach(() => {
  cleanup();
  restoreGlobals();
});

function flushFrames() {
  const pending = [...frames.values()];
  frames.clear();
  pending.forEach((callback) => callback(0));
}

test("focus scrolling preserves the diary's internal position and caret", () => {
  const diary = new TestTextarea();
  diary.scrollTop = 420;
  diary.scrollLeft = 16;
  diary.selectionStart = 750;
  diary.selectionEnd = 750;
  doc.activeElement = diary;

  doc.dispatchEvent(new Event("focusin"));
  flushFrames();

  expect(diary.scrollCalls).toEqual([
    { block: "start", inline: "nearest", behavior: "instant" },
  ]);
  expect(diary.scrollTop).toBe(420);
  expect(diary.scrollLeft).toBe(16);
  expect(diary.selectionStart).toBe(750);
  expect(diary.selectionEnd).toBe(750);
});

test("keyboard and wake resizes preserve the diary's current scroll position", () => {
  const diary = new TestTextarea();
  doc.activeElement = diary;
  doc.dispatchEvent(new Event("focusin"));
  flushFrames();
  diary.scrollTop = 620;

  win.dispatchEvent(new Event("resize"));
  flushFrames();

  expect(diary.scrollCalls).toHaveLength(2);
  expect(diary.scrollTop).toBe(620);
});

test("sleep cancels a pending scroll and waking does not replay it", () => {
  const diary = new TestTextarea();
  diary.scrollTop = 420;
  doc.activeElement = diary;
  doc.dispatchEvent(new Event("focusin"));

  doc.hidden = true;
  doc.dispatchEvent(new Event("visibilitychange"));
  expect(frames.size).toBe(0);
  win.dispatchEvent(new Event("resize"));
  doc.dispatchEvent(new Event("focusin"));
  expect(frames.size).toBe(0);

  doc.hidden = false;
  doc.dispatchEvent(new Event("visibilitychange"));
  flushFrames();

  expect(diary.scrollCalls).toHaveLength(0);
  expect(diary.scrollTop).toBe(420);
});

test("a queued frame does not scroll if the document has become hidden", () => {
  const diary = new TestTextarea();
  doc.activeElement = diary;
  win.dispatchEvent(new Event("resize"));
  doc.hidden = true;
  flushFrames();
  expect(diary.scrollCalls).toHaveLength(0);
});

test("rapid focus and resize events scroll only the currently focused field", () => {
  const first = new TestTextarea();
  const second = new TestInput();
  doc.activeElement = first;
  doc.dispatchEvent(new Event("focusin"));
  doc.activeElement = second;
  doc.dispatchEvent(new Event("focusin"));
  win.dispatchEvent(new Event("resize"));
  expect(frames.size).toBe(1);
  flushFrames();

  expect(first.scrollCalls).toHaveLength(0);
  expect(second.scrollCalls).toHaveLength(1);
});

test("contenteditable fields scroll but non-text controls do not", () => {
  const editable = new TestElement();
  editable.isContentEditable = true;
  doc.activeElement = editable;
  doc.dispatchEvent(new Event("focusin"));
  flushFrames();
  expect(editable.scrollCalls).toHaveLength(1);

  const checkbox = new TestInput();
  checkbox.type = "checkbox";
  doc.activeElement = checkbox;
  doc.dispatchEvent(new Event("focusin"));
  flushFrames();
  expect(checkbox.scrollCalls).toHaveLength(0);
});

test("cleanup removes listeners and cancels queued scrolling", () => {
  const diary = new TestTextarea();
  doc.activeElement = diary;
  doc.dispatchEvent(new Event("focusin"));
  cleanup();
  expect(frames.size).toBe(0);

  doc.dispatchEvent(new Event("focusin"));
  win.dispatchEvent(new Event("resize"));
  expect(frames.size).toBe(0);
  flushFrames();
  expect(diary.scrollCalls).toHaveLength(0);
});
