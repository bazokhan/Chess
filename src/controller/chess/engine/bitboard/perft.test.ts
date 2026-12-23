import { generateLegalMoves } from './movegen'
import { createBitboardPositionFromFen, makeMove, unmakeMove } from './position'
import { BitboardPosition } from './types'

const perft = (position: BitboardPosition, depth: number): number => {
  const moves = generateLegalMoves(position)
  if (depth === 1) return moves.length
  let nodes = 0
  for (const move of moves) {
    const undo = makeMove(position, move)
    nodes += perft(position, depth - 1)
    unmakeMove(position, move, undo)
  }
  return nodes
}

// Published reference counts: https://www.chessprogramming.org/Perft_Results
describe('move generator matches the published perft counts', () => {
  const cases: [string, string, number[]][] = [
    [
      'start',
      'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
      [20, 400, 8902]
    ],
    [
      'kiwipete',
      'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1',
      [48, 2039]
    ],
    ['endgame', '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', [14, 191, 2812]],
    [
      'promotions',
      'r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1',
      [6, 264, 9467]
    ],
    [
      'position 5',
      'rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8',
      [44, 1486]
    ]
  ]
  it.each(cases)('%s', (_name, fen, expected) => {
    const position = createBitboardPositionFromFen(fen)
    expect(expected.map((_, i) => perft(position, i + 1))).toEqual(expected)
  })
})
