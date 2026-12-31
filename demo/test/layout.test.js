// The demo page in a small window, as at 200 % browser zoom in a window of
// 1024 x 700 pixels: every tool of the palette and both buttons can be reached,
// by scrolling if necessary (demo/src/style.css, demo/src/main.js).
// Run it with `npm run test:panel`.
import { beforeAll, expect, test, vi } from 'vitest';
import { page } from 'vitest/browser';
import indexHTML from '../index.html?raw';

beforeAll(async () => {
  await page.viewport(512, 350);
  // The markup of index.html, which main.js expects, without its script.
  const { body } = new DOMParser().parseFromString(indexHTML, 'text/html');
  body.querySelectorAll('script').forEach((script) => script.remove());
  document.body.replaceChildren(...body.children);

  await import('../src/main.js');
  await vi.waitFor(() => {
    expect(document.querySelector('#status').textContent).toBe('Imported, no warnings');
  });
});

const scrollsY = (element) =>
  element.scrollHeight > element.clientHeight &&
  ['auto', 'scroll'].includes(getComputedStyle(element).overflowY);

/**
 * Scrolls the boxes a person can scroll, and only those, until the element is
 * in view. Not scrollIntoView(): it also moves boxes with hidden overflow,
 * which nobody can scroll.
 */
function scrollTo(element) {
  const page = document.scrollingElement;
  for (let box = element.parentElement; box && box !== page; box = box.parentElement) {
    if (box === document.body || !scrollsY(box)) continue;
    box.scrollTop += element.getBoundingClientRect().top - box.getBoundingClientRect().top;
  }
  if (getComputedStyle(page).overflowY !== 'hidden' &&
      getComputedStyle(document.body).overflowY !== 'hidden') {
    const { top, bottom } = element.getBoundingClientRect();
    if (top < 0 || bottom > window.innerHeight) page.scrollTop += top;
  }
}

/** True if the whole element is in the window and nothing lies over its centre. */
function reachable(element) {
  scrollTo(element);
  const { top, right, bottom, left } = element.getBoundingClientRect();
  const inWindow =
    top >= 0 && left >= 0 && bottom <= window.innerHeight && right <= window.innerWidth;
  const hit = document.elementFromPoint((left + right) / 2, (top + bottom) / 2);
  return inWindow && element.contains(hit);
}

test('the window is small', () => {
  expect([window.innerWidth, window.innerHeight]).toEqual([512, 350]);
});

test('every tool of the palette can be reached', () => {
  const tools = [...document.querySelectorAll('#canvas .djs-palette .entry')];
  expect(tools.length).toBeGreaterThan(10);
  const outOfReach = tools.filter((tool) => !reachable(tool)).map((tool) => tool.dataset.action);
  expect(outOfReach).toEqual([]);
});

test('both buttons can be reached', () => {
  const buttons = [...document.querySelectorAll('.toolbar button')];
  expect(buttons).toHaveLength(2);
  const outOfReach = buttons.filter((button) => !reachable(button)).map((button) => button.id);
  expect(outOfReach).toEqual([]);
});

test('the wheel over the palette scrolls the tools, not the diagram', () => {
  const viewport = document.querySelector('#canvas .viewport');
  const before = viewport.getAttribute('transform');
  const wheel = new WheelEvent('wheel', { deltaY: 100, bubbles: true, cancelable: true });
  document.querySelector('#canvas .djs-palette .entry').dispatchEvent(wheel);

  // bpmn-js cancels the wheel events it uses to move the diagram.
  expect(wheel.defaultPrevented).toBe(false);
  expect(viewport.getAttribute('transform')).toBe(before);
});
