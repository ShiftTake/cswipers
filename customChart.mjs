export function createCustomChartGeometry(points, width = 800, height = 220) {
  const left = 12;
  const right = 12;
  const top = 14;
  const bottom = 14;
  const values = points.map((point) => point.value / 100);
  let minimum = values.length ? Math.min(...values) : 0;
  let maximum = values.length ? Math.max(...values) : 0;

  if (minimum === maximum) {
    const padding = Math.max(Math.abs(minimum) * 0.1, 1);
    minimum -= padding;
    maximum += padding;
  } else {
    const padding = (maximum - minimum) * 0.12;
    minimum -= padding;
    maximum += padding;
  }

  const usableWidth = width - left - right;
  const usableHeight = height - top - bottom;
  const times = points.map((point) => Date.parse(point.date));
  const validTimes = times.every((time) => Number.isFinite(time));
  const minimumTime = validTimes ? Math.min(...times) : 0;
  const maximumTime = validTimes ? Math.max(...times) : 0;
  const coordinates = values.map((value, index) => {
    const timeRatio = validTimes && minimumTime !== maximumTime
      ? (times[index] - minimumTime) / (maximumTime - minimumTime)
      : points.length === 1 ? 0.5 : index / (points.length - 1);
    return {
      x: points.length === 1 ? left + usableWidth / 2 : left + timeRatio * usableWidth,
      y: top + ((maximum - value) / (maximum - minimum)) * usableHeight,
    };
  });
  const linePath = coordinates.map((point, index) => `${index ? 'L' : 'M'} ${point.x.toFixed(2)} ${point.y.toFixed(2)}`).join(' ');
  const areaPath = coordinates.length
    ? `${linePath} L ${coordinates.at(-1).x.toFixed(2)} ${(height - bottom).toFixed(2)} L ${coordinates[0].x.toFixed(2)} ${(height - bottom).toFixed(2)} Z`
    : '';

  return { left, right, top, bottom, width, height, minimum, maximum, coordinates, linePath, areaPath };
}
