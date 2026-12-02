/** Count jobs completed at or before the current simulated minute. */
export function completedCount(sortedEnds: number[], minute: number): number {
  let low = 0;
  let high = sortedEnds.length;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (sortedEnds[mid] <= minute) low = mid + 1;
    else high = mid;
  }
  return low;
}
