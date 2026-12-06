import { expect, it } from 'vitest';
import { fourChoiceMaxWidths, podLayout, POD_CHROME_WIDTH, POD_LINE_HEIGHT } from './podLayout';
import { clampShip, MISSION_BOUNDS } from '../platform/flight';

it('keeps all four choices in the flight area and apart in narrow and wide layouts', () => {
  for (const column of [false, true]) for (const count of [1, 2, 3, 4]) {
    const pods = podLayout(count, column);
    for (const pod of pods) { expect(pod.x).toBeGreaterThanOrEqual(90); expect(pod.x).toBeLessThanOrEqual(630); expect(pod.targetY).toBeLessThan(1170);
      expect(clampShip({ x: pod.x, y: pod.targetY }, MISSION_BOUNDS)).toEqual({ x: pod.x, y: pod.targetY }); }
    for (let i = 0; i < pods.length; i++) for (const other of pods.slice(i + 1)) {
      expect(Math.abs(other.x - pods[i].x) >= 180 || Math.abs(other.targetY - pods[i].targetY) >= 200).toBe(true);
    }
  }
});

// A Pixel 7 sized mission: the canvas is narrower than the visible field.
const canvas = { left: 37, width: 338, height: 601 }, field = { left: 0, width: 412 };
const boxes = (widths: number[], textWidths: number[], mathVisuals = false) => podLayout(4, false, mathVisuals).map((pod, index) => {
  const center = canvas.left - field.left + pod.x / 720 * canvas.width, width = Math.min(widths[index], textWidths[index] + POD_CHROME_WIDTH);
  return { left: center - width / 2, right: center + width / 2, top: pod.targetY / 1280 * canvas.height - POD_LINE_HEIGHT / 2,
    bottom: pod.targetY / 1280 * canvas.height + POD_LINE_HEIGHT / 2 };
});

it('lets short four-choice words use one line without overlapping or leaving the field', () => {
  for (const mathVisuals of [false, true]) {
    const text = [60, 55, 62, 48]; // about "class", "what", "black", "kids" in the 24px label font
    const widths = fourChoiceMaxWidths(text, canvas, field, mathVisuals);
    expect(widths.every((width, index) => width >= text[index] + POD_CHROME_WIDTH)).toBe(true);
    expect(widths.some(width => width > canvas.width * .25 - 8)).toBe(true);
    const placed = boxes(widths, text, mathVisuals);
    for (const box of placed) { expect(box.left).toBeGreaterThanOrEqual(0); expect(box.right).toBeLessThanOrEqual(field.width); }
    for (let i = 0; i < placed.length; i++) for (const other of placed.slice(i + 1)) {
      expect(other.left >= placed[i].right || other.right <= placed[i].left || other.top >= placed[i].bottom || other.bottom <= placed[i].top).toBe(true);
    }
    expect(placed[2].left - placed[0].right).toBeGreaterThanOrEqual(12);
    expect(placed[3].left - placed[1].right).toBeGreaterThanOrEqual(12);
  }
});

it('keeps every label in its own quarter lane when a word would still wrap or the rows are too close', () => {
  const lane = canvas.width * .25 - 8;
  expect(fourChoiceMaxWidths([60, 55, 200, 48], canvas, field)).toEqual([lane, lane, lane, lane]);
  expect(fourChoiceMaxWidths([60, 55, 62, 48], { ...canvas, height: 300 }, field)).toEqual([lane, lane, lane, lane]);
});

it('never shrinks a label below its quarter lane at the field edge', () => {
  const flush = fourChoiceMaxWidths([10, 10, 10, 10], { left: 0, width: 338, height: 601 }, { left: 0, width: 338 });
  for (const width of flush) expect(width).toBeGreaterThanOrEqual(338 * .25 - 8);
});
