import {
  BitboardMove,
  BitboardPosition,
  CastlingRights,
  INDEX_TO_PIECE,
  MoveFlags,
  PieceIndex
} from 'controller/chess/engine/bitboard/types'
import {
  boardLabel,
  createBitboardPositionFromFen,
  createFenMove,
  makeMove,
  squareToIndex,
  unmakeMove
} from 'controller/chess/engine/bitboard/position'
import {
  generateLegalMoves,
  isInCheck
} from 'controller/chess/engine/bitboard/movegen'
import { TPlayer, TSquare } from 'types/Chess'

/**
 * The game itself: rules, notation and results. Every legal move comes from the
 * bitboard engine, so the board can never disagree with the computer.
 */
export const START_FEN =
  'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

export type Ply = {
  move: BitboardMove
  /** Coordinate notation: e2e4, e7e8q */
  uci: string
  /** Standard notation: Nf3, exd5, O-O, e8=Q# */
  san: string
  /** Position after the move */
  fen: string
}

export type Game = { startFen: string; plies: Ply[] }

export type Result =
  | { over: false; check: boolean }
  | { over: true; winner: TPlayer | null; reason: string }

export const newGame = (startFen = START_FEN): Game => ({ startFen, plies: [] })

export const fenAt = (game: Game, ply = game.plies.length) =>
  ply === 0 ? game.startFen : game.plies[ply - 1].fen

export const positionFromFen = createBitboardPositionFromFen

export const toFen = (position: BitboardPosition) => {
  const rows: string[] = []
  for (let y = 0; y < 8; y += 1) {
    let row = ''
    let empty = 0
    for (let x = 0; x < 8; x += 1) {
      const piece = position.board[y * 8 + x]
      if (piece < 0) {
        empty += 1
        continue
      }
      if (empty) row += empty
      empty = 0
      const name = INDEX_TO_PIECE[piece]
      row += name[0] === 'w' ? name[1].toUpperCase() : name[1]
    }
    rows.push(empty ? row + empty : row)
  }
  const rights =
    (position.castlingRights & CastlingRights.WhiteKing ? 'K' : '') +
    (position.castlingRights & CastlingRights.WhiteQueen ? 'Q' : '') +
    (position.castlingRights & CastlingRights.BlackKing ? 'k' : '') +
    (position.castlingRights & CastlingRights.BlackQueen ? 'q' : '')
  // Only name the en passant square when the capture is really possible, so equal
  // positions get equal FENs and repetition counting stays right.
  const enPassant = generateLegalMoves(position).some(
    (move) => move.flags & MoveFlags.EnPassant
  )
    ? boardLabel(position.enPassantSquare)
    : '-'
  return [
    rows.join('/'),
    position.sideToMove,
    rights || '-',
    enPassant,
    position.halfmoveClock,
    position.fullmoveNumber
  ].join(' ')
}

export const legalMoves = (fen: string) =>
  generateLegalMoves(positionFromFen(fen))

const toSan = (fen: string, move: BitboardMove) => {
  const position = positionFromFen(fen)
  const moves = generateLegalMoves(position)
  const letter = INDEX_TO_PIECE[move.piece][1].toUpperCase()
  const target = boardLabel(move.to)
  const from = boardLabel(move.from)
  const capture = move.flags & MoveFlags.Capture ? 'x' : ''

  let san: string
  if (move.flags & MoveFlags.CastleKing) san = 'O-O'
  else if (move.flags & MoveFlags.CastleQueen) san = 'O-O-O'
  else if (letter === 'P') {
    san = (capture ? from[0] : '') + capture + target
    if (move.promotionPiece !== undefined) {
      san += `=${INDEX_TO_PIECE[move.promotionPiece][1].toUpperCase()}`
    }
  } else {
    const rivals = moves.filter(
      (m) => m.piece === move.piece && m.to === move.to && m.from !== move.from
    )
    let origin = ''
    if (rivals.length) {
      const sameFile = rivals.some((m) => m.from % 8 === move.from % 8)
      const sameRank = rivals.some((m) => m.from >> 3 === move.from >> 3)
      origin = !sameFile ? from[0] : !sameRank ? from[1] : from
    }
    san = letter + origin + capture + target
  }

  makeMove(position, move)
  if (isInCheck(position, position.sideToMove)) {
    san += generateLegalMoves(position).length ? '+' : '#'
  }
  return san
}

/** Plays a move given in coordinate notation. Returns null when it is not legal. */
export const play = (game: Game, uci: string): Game | null => {
  const fen = fenAt(game)
  const position = positionFromFen(fen)
  const move = generateLegalMoves(position).find(
    (m) => createFenMove(m) === uci
  )
  if (!move) return null
  const san = toSan(fen, move)
  makeMove(position, move)
  return {
    ...game,
    plies: [...game.plies, { move, uci, san, fen: toFen(position) }]
  }
}

export const lineToSan = (fen: string, line: string[]) => {
  let game: Game | null = newGame(fen)
  for (const uci of line) game = game && play(game, uci)
  return game?.plies.map((ply) => ply.san) ?? []
}

const repetitionKey = (fen: string) => fen.split(' ').slice(0, 4).join(' ')

const cannotMate = (position: BitboardPosition) => {
  const minors: { piece: number; square: number }[] = []
  for (let square = 0; square < 64; square += 1) {
    const piece = position.board[square]
    if (piece < 0) continue
    const kind = piece % 6
    if (kind === PieceIndex.WK) continue
    if (kind !== PieceIndex.WN && kind !== PieceIndex.WB) return false
    minors.push({ piece, square })
  }
  if (minors.length <= 1) return true
  const shade = (square: number) => ((square % 8) + (square >> 3)) % 2
  return minors.every(
    ({ piece, square }) =>
      piece % 6 === PieceIndex.WB && shade(square) === shade(minors[0].square)
  )
}

export const resultOf = (game: Game): Result => {
  const fen = fenAt(game)
  const position = positionFromFen(fen)
  const side = position.sideToMove
  const check = isInCheck(position, side)
  const draw = (reason: string): Result => ({
    over: true,
    winner: null,
    reason
  })

  if (!generateLegalMoves(position).length) {
    return check
      ? { over: true, winner: side === 'w' ? 'b' : 'w', reason: 'Checkmate' }
      : draw('Stalemate')
  }
  if (cannotMate(position)) return draw('Not enough pieces to win')
  if (position.halfmoveClock >= 100) return draw('50 moves without progress')
  const key = repetitionKey(fen)
  const seen = [game.startFen, ...game.plies.map((ply) => ply.fen)]
  if (seen.filter((f) => repetitionKey(f) === key).length >= 3) {
    return draw('Same position three times')
  }
  return { over: false, check }
}

/**
 * After a move, can the side that made it still force mate within `moves` more
 * of its own moves, whatever the reply? Tries every line, so keep `moves` small.
 */
export const forcesMate = (fen: string, moves: number): boolean => {
  const position = positionFromFen(fen)
  const replies = generateLegalMoves(position)
  if (!replies.length) return isInCheck(position, position.sideToMove)
  if (moves <= 0) return false
  return replies.every((reply) => {
    const undo = makeMove(position, reply)
    const answered = generateLegalMoves(position).some((move) => {
      const undoMove = makeMove(position, move)
      const mates = forcesMate(toFen(position), moves - 1)
      unmakeMove(position, move, undoMove)
      return mates
    })
    unmakeMove(position, reply, undo)
    return answered
  })
}

/** Returns a clean FEN, or an explanation of what is wrong with it. */
export const parseFen = (
  input: string
): { fen: string } | { error: string } => {
  const [
    board,
    side = 'w',
    rights = '-',
    enPassant = '-',
    half = '0',
    full = '1'
  ] = input.trim().split(/\s+/)
  const rows = board.split('/')
  const validRow = (row: string) =>
    /^[pnbrqkPNBRQK1-8]+$/.test(row) &&
    [...row].reduce((sum, c) => sum + (Number(c) || 1), 0) === 8
  if (rows.length !== 8 || !rows.every(validRow)) {
    return { error: 'The board needs 8 rows of 8 squares.' }
  }
  if (board.split('K').length !== 2 || board.split('k').length !== 2) {
    return { error: 'Each side needs exactly one king.' }
  }
  if (/p/i.test(rows[0] + rows[7])) {
    return { error: 'Pawns cannot stand on the first or last row.' }
  }
  if (!/^[wb]$/.test(side)) return { error: 'The side to move must be w or b.' }

  // Keep only the castling rights that match the pieces on the board.
  const position = positionFromFen(`${board} ${side} - - 0 1`)
  const at = (square: string) =>
    position.board[squareToIndex(square as TSquare)]
  const allowed: Record<string, boolean> = {
    K: at('e1') === PieceIndex.WK && at('h1') === PieceIndex.WR,
    Q: at('e1') === PieceIndex.WK && at('a1') === PieceIndex.WR,
    k: at('e8') === PieceIndex.BK && at('h8') === PieceIndex.BR,
    q: at('e8') === PieceIndex.BK && at('a8') === PieceIndex.BR
  }
  const castling = 'KQkq'
    .split('')
    .filter((c) => rights.includes(c) && allowed[c])
    .join('')
  let target = '-'
  if (
    /^[a-h][36]$/.test(enPassant) &&
    enPassant[1] === (side === 'w' ? '6' : '3')
  ) {
    const index = squareToIndex(enPassant as TSquare)
    const pawn = side === 'w' ? index + 8 : index - 8
    if (
      position.board[index] < 0 &&
      position.board[pawn] === (side === 'w' ? PieceIndex.BP : PieceIndex.WP)
    ) {
      target = enPassant
    }
  }
  if (isInCheck(position, side === 'w' ? 'b' : 'w')) {
    return { error: 'The side that just moved is still in check.' }
  }
  const clean = positionFromFen(
    `${board} ${side} ${castling || '-'} ${target} ${Number(half) || 0} ${
      Number(full) || 1
    }`
  )
  return { fen: toFen(clean) }
}

export const toPgn = (game: Game, names: { w: string; b: string }) => {
  const result = resultOf(game)
  const score = !result.over
    ? '*'
    : result.winner === 'w'
    ? '1-0'
    : result.winner === 'b'
    ? '0-1'
    : '1/2-1/2'
  const [, side, , , , first] = game.startFen.split(' ')
  const offset = side === 'b' ? 1 : 0
  const moves = game.plies.map(({ san }, i) => {
    const number = Number(first) + Math.floor((i + offset) / 2)
    if ((i + offset) % 2 === 0) return `${number}. ${san}`
    return i === 0 ? `${number}... ${san}` : san
  })
  const tags = [
    ['Event', 'Casual game'],
    ['Site', 'https://chess.mo-baz.com'],
    ['White', names.w],
    ['Black', names.b],
    ['Result', score],
    ...(game.startFen === START_FEN
      ? []
      : [
          ['SetUp', '1'],
          ['FEN', game.startFen]
        ])
  ]
  return `${tags.map(([k, v]) => `[${k} "${v}"]`).join('\n')}\n\n${[
    ...moves,
    score
  ].join(' ')}\n`
}
