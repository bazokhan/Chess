/** 1 is X, -1 is O, 0 is empty */
export type Mark = 1 | -1
export type Cells = (Mark | 0)[]

export const EMPTY: Cells = Array(9).fill(0)

const LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6]
]

export const winningLine = (cells: Cells) =>
  LINES.find(
    ([a, b, c]) => cells[a] && cells[a] === cells[b] && cells[b] === cells[c]
  )

export const isFull = (cells: Cells) => cells.every(Boolean)

export const place = (cells: Cells, at: number, mark: Mark) =>
  cells.map((cell, i) => (i === at ? mark : cell))

const known = new Map<string, number>()

/**
 * Minimax: the value of a position for the side to move, if both play perfectly.
 * Above 0 is a win, 0 a draw, below 0 a loss. Quick wins are worth more.
 */
const valueOf = (cells: Cells, mark: Mark): number => {
  const empty = cells.filter((cell) => !cell).length
  // Only the side that just moved can have completed a line.
  if (winningLine(cells)) return -1 - empty
  if (!empty) return 0
  const key = `${cells}${mark}`
  const seen = known.get(key)
  if (seen !== undefined) return seen
  const best = Math.max(...moveValues(cells, mark).map(({ value }) => value))
  known.set(key, best)
  return best
}

/** Every free square with its value for `mark`. */
export const moveValues = (cells: Cells, mark: Mark) =>
  cells.flatMap((cell, at) =>
    cell ? [] : [{ at, value: -valueOf(place(cells, at, mark), -mark as Mark) }]
  )

/** One of the equally good best moves. */
export const bestMove = (cells: Cells, mark: Mark) => {
  const values = moveValues(cells, mark)
  const top = Math.max(...values.map(({ value }) => value))
  const best = values.filter(({ value }) => value === top)
  return best[Math.floor(Math.random() * best.length)].at
}
