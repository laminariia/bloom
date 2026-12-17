type Target = HTMLElement | SVGElement;
export function controls() {
  const dialog = Array.from(document.querySelectorAll<HTMLElement>('[aria-modal="true"]')).at(-1);
  const scope = dialog ?? document;
  const items = Array.from(scope.querySelectorAll<Target>(
    'button:not(:disabled),a[href]:not([href^="tel:"]),[role="button"][tabindex="0"]',
  )).filter(el => !el.closest('[inert],[hidden],[data-manual-only],[aria-hidden="true"],[aria-disabled="true"]') &&
    el.getClientRects().length && getComputedStyle(el).visibility === "visible");
  const primary = items.find(el => el.hasAttribute("data-first"));
  return primary ? [primary, ...items.filter(el => el !== primary)] : items;
}

export function activate(el: Target) {
  if (!controls().includes(el)) return;
  if (el instanceof HTMLElement) el.click();
  else el.dispatchEvent(new MouseEvent("click", {bubbles:true, cancelable:true, view:window}));
}

export function highlight(el: Target) {
  clearHighlight();
  el.focus({ preventScroll:true });
  el.setAttribute("data-gesture-focus", "");
  el.scrollIntoView({block:"center",inline:"nearest",behavior:"instant"});
}

export function clearHighlight() {
  document.querySelector("[data-gesture-focus]")?.removeAttribute("data-gesture-focus");
}

// Не переносим активацию на кнопку, появившуюся во время серии.
export function gestureCommand(result: "next" | "activate", origin: Element | null) {
  const items = controls();
  if (!items.length || document.activeElement !== origin) return;
  const i = items.findIndex(el => el === origin);
  if (result === "next") highlight(items[(i + 1) % items.length]);
  else if (i >= 0 && items[i].hasAttribute("data-gesture-focus")) activate(items[i]);
  else highlight(items[Math.max(0,i)]);
}
