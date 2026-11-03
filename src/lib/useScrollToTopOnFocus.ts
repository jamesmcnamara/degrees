import { useEffect } from "react";

const NON_TEXT_INPUT_TYPES = new Set([
  "button",
  "checkbox",
  "color",
  "file",
  "hidden",
  "image",
  "radio",
  "range",
  "reset",
  "submit",
]);

const isTextEntryElement = (target: Element | null): target is HTMLElement =>
  target instanceof HTMLElement &&
  (target.isContentEditable ||
    target instanceof HTMLTextAreaElement ||
    (target instanceof HTMLInputElement &&
      !NON_TEXT_INPUT_TYPES.has(target.type)));

export function useScrollToTopOnFocus() {
  useEffect(startScrollToTopOnFocus, []);
}

export function startScrollToTopOnFocus() {
  let frame = 0;
  const scrollFocusedField = () => {
    cancelAnimationFrame(frame);
    if (document.hidden) return;
    frame = requestAnimationFrame(() => {
      if (document.hidden) return;
      const field = document.activeElement;
      if (isTextEntryElement(field)) {
        const { scrollTop, scrollLeft } = field;
        field.scrollIntoView({
          block: "start",
          inline: "nearest",
          behavior: "instant",
        });
        // Safari can reset a textarea's own scroll when scrolling it into view.
        field.scrollTop = scrollTop;
        field.scrollLeft = scrollLeft;
      }
    });
  };
  const onVisibilityChange = () => {
    if (document.hidden) cancelAnimationFrame(frame);
  };

  document.addEventListener("focusin", scrollFocusedField);
  document.addEventListener("visibilitychange", onVisibilityChange);
  window.addEventListener("resize", scrollFocusedField);
  return () => {
    document.removeEventListener("focusin", scrollFocusedField);
    document.removeEventListener("visibilitychange", onVisibilityChange);
    window.removeEventListener("resize", scrollFocusedField);
    cancelAnimationFrame(frame);
  };
}
