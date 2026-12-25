/**
 * Samsung Internet's «Dark sites» repaints pages in colours of its own and tells the page nothing.
 * Measured on Samsung Internet 31 (22 December 2026); see
 * C:\Users\DELL\.agents\references\samsung-forced-dark\README.md.
 *
 * What it does to a fill: its light drops to about an eighth, its hue stays.
 * And what near-black and white text both come out as, more or less.
 */
const KEPT = 0.1212
const TEXT = 0.965

const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))

/**
 * An SVG colour matrix that puts a two-tone thing back after the repaint: the darkened fill becomes `fill` again,
 * and the text, which came out near white, becomes `ink`. Everything between the two follows, so edges stay smooth.
 * Only for two-tone elements such as the signal-orange buttons, not for anything that holds pictures.
 */
export function restoreMatrix(fill: string, ink: string) {
  const f = channels(fill)
  const k = channels(ink)
  const light = 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2]
  const seen = f.map((v) => Math.max(0, v - light * (1 - KEPT)) / 255)
  // Read the channel where the fill came out darkest: it is the furthest from the text.
  const from = seen.indexOf(Math.min(...seen))
  const rows = f.map((v, i) => {
    const slope = (k[i] - v) / 255 / (TEXT - seen[from])
    const row = [0, 0, 0, 0, v / 255 - slope * seen[from]]
    row[from] = slope
    return row.map((n) => Number(n.toFixed(4))).join(" ")
  })
  return `${rows.join(" ")} 0 0 0 1 0`
}

/** Restores `--primary` buttons (#ff8a3d fill + #1a0c02 ink) after Samsung's repaint. */
export const PRIMARY_FILTER_MATRIX = restoreMatrix("#ff8a3d", "#1a0c02")
