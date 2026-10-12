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
