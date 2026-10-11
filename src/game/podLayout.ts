// Two columns when text fits; long words keep their 24px type in a single column.
export function podLayout(count: number, column: boolean) {
  const columns = column ? 1 : 2, rows = Math.ceil(count / columns);
  return Array.from({ length: count }, (_, index) => {
    const row = Math.floor(index / columns);
    return { x: column || index === count - 1 && count % 2 === 1 ? 360 : 180 + index % 2 * 360,
      y: 100 + row * 210, targetY: (rows > 2 ? 450 : rows === 2 ? 730 : 900) + row * 210 };
  });
}
