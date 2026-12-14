export const limit = (x) => Math.max(0, Math.min(1, x))
export const lerp = (a, b, t) => a + (b - a) * t
export const smooth = (x) => x * x * (3 - 2 * x)
export const ease = (x, a, b) => smooth(limit((x - a) / (b - a)))
export function seed(s) {
  return () => {
    s = (16807 * s) % 2147483647
    return s / 2147483647
  }
}
