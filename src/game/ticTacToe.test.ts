import {
  bestMove,
  Cells,
  EMPTY,
  isFull,
  Mark,
  moveValues,
  place,
  winningLine
} from './ticTacToe'

/** Tries every reply a person could make and collects how each game ends. */
const outcomes = (cells: Cells, turn: Mark, computer: Mark): Set<number> => {
  if (winningLine(cells)) return new Set([-turn * computer])
  if (isFull(cells)) return new Set([0])
  const moves =
    turn === computer
      ? [bestMove(cells, turn)]
      : moveValues(cells, turn).map(({ at }) => at)
  return new Set(
    moves.flatMap((at) => [
      ...outcomes(place(cells, at, turn), -turn as Mark, computer)
    ])
  )
}

describe('tic-tac-toe', () => {
  it('never loses, whichever side the computer has', () => {
    expect(outcomes(EMPTY, 1, 1).has(-1)).toBe(false)
    expect(outcomes(EMPTY, 1, -1).has(-1)).toBe(false)
  })

  it('takes a win now rather than later, and blocks', () => {
    expect(bestMove([1, 1, 0, -1, -1, 0, 0, 0, 0], 1)).toBe(2)
    expect(bestMove([1, 1, 0, -1, 0, 0, 0, 0, 0], -1)).toBe(2)
  })

  it('knows that every first move is a draw', () => {
    expect(moveValues(EMPTY, 1).every(({ value }) => value === 0)).toBe(true)
  })
})
