import { evaluate } from './eval'
import { computeZobristHash } from './hash'
import {
  generateLegalMoves,
  generatePseudoLegalMoves,
  isInCheck
} from './movegen'
import { createFenMove, makeMove, unmakeMove } from './position'
import {
  BitboardMove,
  BitboardPosition,
  MoveFlags,
  PieceIndex,
  SearchResult
} from './types'

type TTFlag = 'exact' | 'lower' | 'upper'

type TTEntry = {
  depth: number
  score: number
  flag: TTFlag
  bestMove: BitboardMove | null
}

export type SearchOptions = {
  maxDepth: number
  timeMs: number
  /** Zobrist hashes of the positions already played, so the search sees repetitions. */
  history?: bigint[]
  /** Called after every finished depth. */
  onDepth?: (result: SearchResult) => void
}

type SearchState = {
  stopAt: number
  timedOut: boolean
  nodes: number
  ttHits: number
  ttMisses: number
  maxDepthReached: number
  tt: Map<bigint, TTEntry>
  path: bigint[]
  killers: (BitboardMove | undefined)[]
  historyScore: Int32Array
}

export const MATE_SCORE = 30000
const MATE_BOUND = MATE_SCORE - 1000
const MAX_PLY = 64

export const isMateScore = (score: number) => Math.abs(score) > MATE_BOUND

/** Pawn, knight, bishop, rook, queen, king: only used to order captures. */
const ORDER_VALUE = [1, 3, 3, 5, 9, 10]

const sameMove = (a: BitboardMove | null | undefined, b: BitboardMove) =>
  !!a &&
  a.from === b.from &&
  a.to === b.to &&
  a.promotionPiece === b.promotionPiece

const isQuiet = (move: BitboardMove) =>
  !(move.flags & (MoveFlags.Capture | MoveFlags.Promotion))

const orderMoves = (
  moves: BitboardMove[],
  ttMove: BitboardMove | null,
  ply: number,
  state: SearchState
) => {
  for (const move of moves) {
    if (sameMove(ttMove, move)) move.score = 1e9
    else if (!isQuiet(move)) {
      const victim = ORDER_VALUE[(move.capturedPiece ?? 0) % 6]
      const promotion = move.promotionPiece
        ? ORDER_VALUE[move.promotionPiece % 6]
        : 0
      move.score =
        1e7 + (victim + promotion) * 100 - ORDER_VALUE[move.piece % 6]
    } else if (sameMove(state.killers[ply], move)) move.score = 9e6
    else move.score = state.historyScore[move.piece * 64 + move.to]
  }
  return moves.sort((a, b) => (b.score ?? 0) - (a.score ?? 0))
}

const outOfTime = (state: SearchState) => {
  if (!state.timedOut && performance.now() >= state.stopAt)
    state.timedOut = true
  return state.timedOut
}

/** Mate scores count plies from the root; the table stores them from the node. */
const toTable = (score: number, ply: number) =>
  score > MATE_BOUND ? score + ply : score < -MATE_BOUND ? score - ply : score
const fromTable = (score: number, ply: number) =>
  score > MATE_BOUND ? score - ply : score < -MATE_BOUND ? score + ply : score

const signedEval = (position: BitboardPosition) =>
  position.sideToMove === 'w' ? evaluate(position) : -evaluate(position)

/** Keep resolving captures at the end of a line, so it never stops mid-exchange. */
const quiescence = (
  position: BitboardPosition,
  alpha: number,
  beta: number,
  ply: number,
  state: SearchState
): number => {
  if (outOfTime(state)) return 0
  state.nodes += 1
  state.maxDepthReached = Math.max(state.maxDepthReached, ply)

  const side = position.sideToMove
  const inCheck = isInCheck(position, side)
  if (ply >= MAX_PLY) return signedEval(position)

  let best = -MATE_SCORE + ply
  if (!inCheck) {
    best = signedEval(position)
    if (best >= beta) return best
    alpha = Math.max(alpha, best)
  }

  const moves = generatePseudoLegalMoves(position).filter(
    (move) => inCheck || !isQuiet(move)
  )
  for (const move of orderMoves(moves, null, ply, state)) {
    const undo = makeMove(position, move)
    if (isInCheck(position, side)) {
      unmakeMove(position, move, undo)
      continue
    }
    const score = -quiescence(position, -beta, -alpha, ply + 1, state)
    unmakeMove(position, move, undo)
    if (state.timedOut) return 0
    if (score > best) best = score
    if (score > alpha) alpha = score
    if (alpha >= beta) break
  }
  return best
}

const hasPieces = (position: BitboardPosition) => {
  const base = position.sideToMove === 'w' ? PieceIndex.WN : PieceIndex.BN
  for (let piece = base; piece < base + 4; piece += 1) {
    if (position.pieces[piece]) return true
  }
  return false
}

const negamax = (
  position: BitboardPosition,
  depth: number,
  alpha: number,
  beta: number,
  ply: number,
  state: SearchState,
  allowNull = true
): number => {
  if (outOfTime(state)) return 0

  const hash = computeZobristHash(position)
  if (ply > 0 && (position.halfmoveClock >= 100 || state.path.includes(hash))) {
    // A checkmate on the 100th half-move still wins.
    const mated =
      position.halfmoveClock >= 100 &&
      isInCheck(position, position.sideToMove) &&
      !generateLegalMoves(position).length
    return mated ? -MATE_SCORE + ply : 0
  }

  const side = position.sideToMove
  const inCheck = isInCheck(position, side)
  if (inCheck && ply < MAX_PLY) depth += 1
  if (depth <= 0 || ply >= MAX_PLY) {
    return quiescence(position, alpha, beta, ply, state)
  }

  state.nodes += 1
  state.maxDepthReached = Math.max(state.maxDepthReached, ply)

  const entry = state.tt.get(hash)
  if (entry && entry.depth >= depth && ply > 0) {
    state.ttHits += 1
    const score = fromTable(entry.score, ply)
    if (entry.flag === 'exact') return score
    if (entry.flag === 'lower' && score >= beta) return score
    if (entry.flag === 'upper' && score <= alpha) return score
  } else {
    state.ttMisses += 1
  }

  // Null move: if passing the turn is still good enough, a real move will be too.
  if (
    allowNull &&
    ply > 0 &&
    depth >= 3 &&
    !inCheck &&
    beta < MATE_BOUND &&
    hasPieces(position) &&
    signedEval(position) >= beta
  ) {
    const { enPassantSquare } = position
    position.sideToMove = side === 'w' ? 'b' : 'w'
    position.enPassantSquare = -1
    const score = -negamax(
      position,
      depth - 3,
      -beta,
      -beta + 1,
      ply + 1,
      state,
      false
    )
    position.sideToMove = side
    position.enPassantSquare = enPassantSquare
    if (state.timedOut) return 0
    if (score >= beta) return score > MATE_BOUND ? beta : score
  }

  const moves = orderMoves(
    generateLegalMoves(position),
    entry?.bestMove ?? null,
    ply,
    state
  )
  if (!moves.length) return inCheck ? -MATE_SCORE + ply : 0

  const alphaOrig = alpha
  let bestMove = moves[0]
  let bestScore = -Infinity
  state.path.push(hash)
  for (const move of moves) {
    const undo = makeMove(position, move)
    let score: number
    if (bestScore === -Infinity) {
      score = -negamax(position, depth - 1, -beta, -alpha, ply + 1, state)
    } else {
      // Principal variation search: prove the move is worse with a tiny window first.
      score = -negamax(position, depth - 1, -alpha - 1, -alpha, ply + 1, state)
      if (score > alpha && score < beta) {
        score = -negamax(position, depth - 1, -beta, -alpha, ply + 1, state)
      }
    }
    unmakeMove(position, move, undo)
    if (state.timedOut) {
      state.path.pop()
      return 0
    }
    if (score > bestScore) {
      bestScore = score
      bestMove = move
    }
    if (score > alpha) alpha = score
    if (alpha >= beta) {
      if (isQuiet(move)) {
        state.killers[ply] = move
        state.historyScore[move.piece * 64 + move.to] += depth * depth
      }
      break
    }
  }
  state.path.pop()

  state.tt.set(hash, {
    depth,
    score: toTable(bestScore, ply),
    flag:
      bestScore <= alphaOrig ? 'upper' : bestScore >= beta ? 'lower' : 'exact',
    bestMove
  })
  return bestScore
}

/** Follow the best moves in the table to show the line the engine expects. */
const readLine = (
  position: BitboardPosition,
  state: SearchState,
  depth: number
) => {
  const line: BitboardMove[] = []
  const undos: ReturnType<typeof makeMove>[] = []
  while (line.length < depth) {
    const best = state.tt.get(computeZobristHash(position))?.bestMove
    const move =
      best && generateLegalMoves(position).find((m) => sameMove(best, m))
    if (!move) break
    line.push(move)
    undos.push(makeMove(position, move))
  }
  for (let i = line.length - 1; i >= 0; i -= 1) {
    unmakeMove(position, line[i], undos[i])
  }
  return line
}

export const searchBestMove = (
  position: BitboardPosition,
  options: SearchOptions
): SearchResult => {
  const startedAt = performance.now()
  const state: SearchState = {
    stopAt: startedAt + Math.max(1, options.timeMs),
    timedOut: false,
    nodes: 0,
    ttHits: 0,
    ttMisses: 0,
    maxDepthReached: 0,
    tt: new Map<bigint, TTEntry>(),
    path: [...(options.history ?? [])],
    killers: [],
    historyScore: new Int32Array(12 * 64)
  }

  // Always have a legal answer, even if the clock stops the first depth.
  const legal = generateLegalMoves(position)
  let bestMove: BitboardMove | null = legal[0] ?? null
  let evaluation = legal.length
    ? signedEval(position)
    : isInCheck(position, position.sideToMove)
    ? -MATE_SCORE
    : 0
  let line: BitboardMove[] = []
  let depthReached = 0

  const result = (): SearchResult => {
    const elapsedMs = Math.max(1, performance.now() - startedAt)
    return {
      bestMove,
      evaluation,
      depth: depthReached,
      line: line.map(createFenMove),
      metrics: {
        nodes: state.nodes,
        ttHits: state.ttHits,
        ttMisses: state.ttMisses,
        maxDepthReached: state.maxDepthReached,
        elapsedMs,
        nps: Math.round((state.nodes * 1000) / elapsedMs)
      }
    }
  }

  for (let depth = 1; legal.length && depth <= options.maxDepth; depth += 1) {
    const work = {
      ...position,
      pieces: [...position.pieces],
      board: [...position.board]
    }
    const score = negamax(work, depth, -Infinity, Infinity, 0, state)
    if (state.timedOut) break
    evaluation = score
    depthReached = depth
    bestMove = state.tt.get(computeZobristHash(position))?.bestMove ?? bestMove
    line = readLine(work, state, depth)
    options.onDepth?.(result())
    if (isMateScore(score)) break
  }
  return result()
}
