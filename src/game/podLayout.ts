// Four choices span four columns and alternate between high and low lanes.
// Other choice counts use two columns when text fits; long labels use one lane.
export function podLayout(count: number, column: boolean, mathVisuals = false) {
  if (count === 4) return mathVisuals ? [
    { x: 90, y: 500, targetY: 930 },
    { x: 270, y: 680, targetY: 1100 },
    { x: 450, y: 500, targetY: 930 },
    { x: 630, y: 680, targetY: 1100 },
  ] : [
    { x: 90, y: 100, targetY: 740 },
    { x: 270, y: 280, targetY: 920 },
    { x: 450, y: 100, targetY: 740 },
    { x: 630, y: 280, targetY: 920 },
  ];
  const columns = column ? 1 : 2, rows = Math.ceil(count / columns);
  return Array.from({ length: count }, (_, index) => {
    const row = Math.floor(index / columns);
    return { x: column || index === count - 1 && count % 2 === 1 ? 360 : 180 + index % 2 * 360,
      y: 100 + row * 210, targetY: (rows > 2 ? 450 : rows === 2 ? 730 : 900) + row * 210 };
  });
}

// Horizontal padding plus border, and the height of a one-line label, from
// `.answer-pod` in src/app/styles.css (24px text, 1.15 line height).
export const POD_CHROME_WIDTH = 26;
export const POD_LINE_HEIGHT = 52;

type Box = { left: number; width: number };

// Maximum label widths, in CSS pixels, for the four staggered choices.
// Each column's own quarter lane is too narrow for many short words on a
// phone, which then broke mid-word ("wha / t"). Neighboring columns sit in
// different rows, so a one-line label may extend past its lane: it stays at
// least 12px from the other label in its row and inside the visible field.
// When any word would still need two lines, every label keeps its quarter
// lane, so taller wrapped labels can never reach the other row.
export function fourChoiceMaxWidths(textWidths: number[], canvas: Box & { height: number }, field: Box, mathVisuals = false) {
  const positions = podLayout(4, false, mathVisuals);
  const lane = canvas.width * .25 - 8;
  const rowGap = Math.abs(positions[1].targetY - positions[0].targetY) / 1280 * canvas.height;
  const wide = positions.map(position => {
    const center = canvas.left - field.left + position.x / 720 * canvas.width;
    const edge = 2 * (Math.min(center, field.width - center) - 4);
    return Math.max(lane, Math.min(canvas.width * .5 - 12, edge));
  });
  const oneLine = textWidths.every((width, index) => width + POD_CHROME_WIDTH <= wide[index]);
  return oneLine && rowGap >= POD_LINE_HEIGHT + 8 ? wide : wide.map(() => lane);
}
