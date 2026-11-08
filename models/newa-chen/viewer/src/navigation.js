const radius = 0.18;
const stepUp = 0.212;
const stepDown = 0.24;

// Coordinates are Blender metres: x across the facade, y into it, z up.
export function moveOnFoot(position, dx, dy, { floors, solids, eye }) {
  let [x, y, z] = position;
  function tryMove(nextX, nextY) {
    let top = -Infinity;
    for (const [x0, x1, y0, y1, surface] of floors) {
      if (nextX >= x0 && nextX <= x1 && nextY >= y0 && nextY <= y1 &&
          surface <= z + stepUp && surface >= z - stepDown) top = Math.max(top, surface);
    }
    if (!Number.isFinite(top)) return;
    for (const [x0, x1, y0, y1, low, high] of solids) {
      if (top + 0.095 >= high || top + eye + 0.045 <= low) continue;
      if (nextX > x0 - radius && nextX < x1 + radius && nextY > y0 - radius && nextY < y1 + radius) return;
    }
    [x, y, z] = [nextX, nextY, top];
  }
  if (dx) tryMove(x + dx, y);
  if (dy) tryMove(x, y + dy);
  return [x, y, z];
}
