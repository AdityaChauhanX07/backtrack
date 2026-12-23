// The string from a lost thing to the hole in its tag.

export const wide = matchMedia("(min-width: 760px)");

// A path from a point on the screen. On a computer it leaves over the tag's corner, clear of
// the words. Plain sheets have no hole to tie it to.
export function stringTo(panel, [a, b]) {
  if (panel.matches(".plain")) return "";
  const [c, d] = [panel.offsetLeft + panel.offsetWidth / 2, panel.offsetTop + 21];
  const far = Math.hypot(c - a, d - b);
  const [first, second] = wide.matches
    ? [[a, Math.max(66, b - Math.min(260, far * 0.45))], [c + 270, Math.max(66, d - 60)]]
    : [[a - Math.min(72, far * 0.24), b + far * 0.3], [c + (a - c) * 0.22, d - Math.min(90, far * 0.3)]];
  return `M${a} ${b}C${first} ${second} ${c} ${d}`;
}
