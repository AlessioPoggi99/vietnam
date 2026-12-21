export function swipeAction(
  list: boolean,
  dx: number,
  dy: number,
  width: number,
) {
  if (
    Math.abs(dx) < Math.min(88, Math.max(52, width * 0.15)) ||
    Math.abs(dx) < Math.abs(dy) * 1.6
  )
    return "cancel";
  if (dx < 0) return list ? "bounce" : "checklist";
  return list ? "trip" : "bounce";
}

export function bindSwipe(
  root: HTMLElement,
  go: (page: "trip" | "checklist") => void,
) {
  const controller = new AbortController();
  const { signal } = controller;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  let drag: { page: HTMLElement; id: number; x: number; y: number } | undefined;
  let blockUntil = 0;
  function reset() {
    if (drag) drag.page.style.removeProperty("translate");
    drag = undefined;
  }
  root.addEventListener(
    "pointerdown",
    (e) => {
      blockUntil = 0;
      reset();
      if (
        e.pointerType !== "touch" ||
        !e.isPrimary ||
        e.clientX < 22 ||
        innerWidth - e.clientX < 22 ||
        !matchMedia("(max-width: 1024px)").matches
      )
        return;
      const target = e.target as Element;
      const page = target.closest<HTMLElement>("#trip,#packing");
      if (
        !page ||
        target.closest("form, input, textarea, #selector, #notes, a") ||
        (window.visualViewport?.scale && window.visualViewport.scale > 1)
      )
        return;
      drag = { page, id: e.pointerId, x: e.clientX, y: e.clientY };
    },
    { signal },
  );
  root.addEventListener(
    "pointermove",
    (e) => {
      if (!drag || drag.id !== e.pointerId) return;
      const dx = e.clientX - drag.x,
        dy = e.clientY - drag.y;
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) return reset();
      if (Math.abs(dx) < 9 || reduce.matches) return;
      const outer = drag.page.id === "packing" ? dx < 0 : dx > 0;
      const offset =
        Math.sign(dx) *
        Math.min(outer ? 24 : 72, Math.abs(dx) * (outer ? 0.18 : 0.45));
      drag.page.style.translate = offset + "px";
    },
    { signal },
  );
  root.addEventListener(
    "pointerup",
    (e) => {
      if (!drag || drag.id !== e.pointerId) return;
      const { page, x, y } = drag;
      const dx = e.clientX - x,
        dy = e.clientY - y;
      const action = swipeAction(page.id === "packing", dx, dy, innerWidth);
      const offset = page.style.translate;
      reset();
      if (Math.abs(dx) > 10) blockUntil = performance.now() + 400;
      if (action === "trip" || action === "checklist") {
        go(action);
      } else if (!reduce.matches && (offset || action === "bounce")) {
        page.animate(
          [
            { translate: offset || Math.sign(dx) * 16 + "px" },
            { translate: "0px" },
          ],
          { duration: 210, easing: "ease-out" },
        );
      }
    },
    { signal },
  );
  root.addEventListener(
    "click",
    (e) => {
      if (e.detail && performance.now() < blockUntil) {
        e.preventDefault();
        e.stopPropagation();
      }
    },
    { capture: true, signal },
  );
  root.addEventListener("pointercancel", reset, { signal });
  window.addEventListener("hashchange", reset, { signal });
  return () => {
    reset();
    controller.abort();
  };
}
