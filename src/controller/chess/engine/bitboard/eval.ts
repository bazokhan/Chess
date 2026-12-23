import { BitboardPosition, PieceIndex } from './types'
import { iterateBits } from './bitops'

export const MATERIAL: Record<PieceIndex, number> = {
  [PieceIndex.WP]: 100,
  [PieceIndex.WN]: 320,
  [PieceIndex.WB]: 330,
  [PieceIndex.WR]: 500,
  [PieceIndex.WQ]: 900,
  [PieceIndex.WK]: 0,
  [PieceIndex.BP]: -100,
  [PieceIndex.BN]: -320,
  [PieceIndex.BB]: -330,
  [PieceIndex.BR]: -500,
  [PieceIndex.BQ]: -900,
  [PieceIndex.BK]: 0
}

const PAWN_PST = [
  0, 0, 0, 0, 0, 0, 0, 0, 30, 30, 30, 35, 35, 30, 30, 30, 10, 10, 15, 25, 25,
  15, 10, 10, 5, 5, 10, 20, 20, 10, 5, 5, 0, 0, 0, 15, 15, 0, 0, 0, 5, -5, -10,
  0, 0, -10, -5, 5, 5, 10, 10, -20, -20, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0
]
const KNIGHT_PST = [
  -50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 5, 5, 0, -20, -40, -30,
  5, 10, 15, 15, 10, 5, -30, -30, 0, 15, 20, 20, 15, 0, -30, -30, 5, 15, 20, 20,
  15, 5, -30, -30, 0, 10, 15, 15, 10, 0, -30, -40, -20, 0, 0, 0, 0, -20, -40,
  -50, -40, -30, -30, -30, -30, -40, -50
]
const BISHOP_PST = [
  -20, -10, -10, -10, -10, -10, -10, -20, -10, 5, 0, 0, 0, 0, 5, -10, -10, 10,
  10, 10, 10, 10, 10, -10, -10, 0, 10, 10, 10, 10, 0, -10, -10, 5, 5, 10, 10, 5,
  5, -10, -10, 0, 5, 10, 10, 5, 0, -10, -10, 0, 0, 0, 0, 0, 0, -10, -20, -10,
  -10, -10, -10, -10, -10, -20
]
const ROOK_PST = [
  0, 0, 0, 10, 10, 0, 0, 0, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5,
  5, 10, 10, 10, 10, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0
]
const QUEEN_PST = [
  -20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5,
  5, 5, 5, 0, -10, -5, 0, 5, 5, 5, 5, 0, -5, 0, 0, 5, 5, 5, 5, 0, -5, -10, 5, 5,
  5, 5, 5, 0, -10, -10, 0, 5, 0, 0, 0, 0, -10, -20, -10, -10, -5, -5, -10, -10,
  -20
]

const KING_MIDDLE_PST = [
  -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40,
  -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40,
  -40, -30, -20, -30, -30, -40, -40, -30, -30, -20, -10, -20, -20, -20, -20,
  -20, -20, -10, 20, 20, 0, 0, 0, 0, 20, 20, 20, 30, 10, 0, 0, 10, 30, 20
]
const KING_END_PST = [
  -50, -40, -30, -20, -20, -30, -40, -50, -30, -20, -10, 0, 0, -10, -20, -30,
  -30, -10, 20, 30, 30, 20, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30, -30,
  -10, 30, 40, 40, 30, -10, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -30,
  0, 0, 0, 0, -30, -30, -50, -30, -30, -30, -30, -30, -30, -50
]

const PST: Record<number, number[]> = {
  [PieceIndex.WP]: PAWN_PST,
  [PieceIndex.WN]: KNIGHT_PST,
  [PieceIndex.WB]: BISHOP_PST,
  [PieceIndex.WR]: ROOK_PST,
  [PieceIndex.WQ]: QUEEN_PST,
  [PieceIndex.BP]: PAWN_PST,
  [PieceIndex.BN]: KNIGHT_PST,
  [PieceIndex.BB]: BISHOP_PST,
  [PieceIndex.BR]: ROOK_PST,
  [PieceIndex.BQ]: QUEEN_PST
}

/** White's tables from a8 to h1, by piece letter, for the page that explains them. */
export const SQUARE_TABLES = {
  p: PAWN_PST,
  n: KNIGHT_PST,
  b: BISHOP_PST,
  r: ROOK_PST,
  q: QUEEN_PST,
  k: KING_MIDDLE_PST
}

const mirrorSquare = (square: number) => {
  const x = square % 8
  const y = Math.floor(square / 8)
  return (7 - y) * 8 + x
}

/** Centipawns from White's point of view. The tables start at a8, like the board. */
export const evaluate = (position: BitboardPosition) => {
  let score = 0
  let heavy = 0
  for (let square = 0; square < 64; square += 1) {
    const piece = position.board[square]
    if (piece < 0 || piece === PieceIndex.WK || piece === PieceIndex.BK)
      continue
    const kind = piece % 6
    if (kind !== PieceIndex.WP) heavy += MATERIAL[kind as PieceIndex]
    score += MATERIAL[piece as PieceIndex]
    score +=
      piece < PieceIndex.BP
        ? PST[piece][square]
        : -PST[piece][mirrorSquare(square)]
  }
  const king = heavy <= 2600 ? KING_END_PST : KING_MIDDLE_PST
  iterateBits(position.pieces[PieceIndex.WK], (square) => {
    score += king[square]
  })
  iterateBits(position.pieces[PieceIndex.BK], (square) => {
    score -= king[mirrorSquare(square)]
  })
  return score
}
