import { evaluate } from './eval'
import { createBitboardPositionFromFen, createFenMove } from './position'
import { searchBestMove } from './search'

const best = (fen: string, maxDepth = 4, timeMs = 4000) => {
  const result = searchBestMove(createBitboardPositionFromFen(fen), {
    maxDepth,
    timeMs
  })
  return { ...result, move: result.bestMove && createFenMove(result.bestMove) }
}

describe('evaluation', () => {
  it('is balanced at the start and rewards central pawns', () => {
    const at = (fen: string) => evaluate(createBitboardPositionFromFen(fen))
    expect(at('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1')).toBe(
      0
    )
    expect(
      at('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1')
    ).toBeGreaterThan(0)
    expect(
      at('rnbqkbnr/pppp1ppp/8/4p3/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1')
    ).toBeLessThan(0)
  })
})

describe('search', () => {
  it('finds mate in one', () => {
    expect(best('6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1').move).toBe('a1a8')
  })

  it('finds mate in two', () => {
    const { move, evaluation } = best(
      'r5rk/5p1p/5R2/4B3/8/8/7P/7K w - - 0 1',
      5
    )
    expect(move).toBe('f6a6')
    expect(evaluation).toBeGreaterThan(29000)
  })

  it('does not grab a defended pawn with the queen', () => {
    expect(best('4k3/2p5/3p4/8/8/8/3Q4/4K3 w - - 0 1', 1).move).not.toBe('d2d6')
  })

  it('has no move when the game is over', () => {
    expect(best('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')).toMatchObject({
      move: null,
      evaluation: 0
    })
  })
})
