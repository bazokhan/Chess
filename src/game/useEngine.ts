import { MATE_SCORE } from 'controller/chess/engine/bitboard/search'
import { createFenMove } from 'controller/chess/engine/bitboard/position'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { EngineReply, EngineRequest } from './engine.worker'
import EngineWorker from './engine.worker?worker'
import { fenAt, Game } from './game'

export type EnginePlayer = {
  label: string
  engine: 'baz' | 'stockfish'
  timeMs: number
  maxDepth?: number
  /** Chance of playing a random move instead */
  slip?: number
  /** Stockfish only: play at about this rating */
  elo?: number
}

/** What an engine thinks of a position. The score is for the side to move. */
export type Thought = {
  move: string | null
  score: number
  depth: number
  line: string[]
  nodes: number
  nps: number
}

type Listeners = {
  progress?: (thought: Thought) => void
  done: (thought: Thought) => void
  error: () => void
}

// Stockfish 19 lite by Chess.com and the Stockfish authors, GPLv3.
// It is a separate program: we only exchange UCI text messages with it.
const STOCKFISH_URL = '/stockfish/stockfish-19-lite-single.js'
const LOAD_LIMIT_MS = 20000

/** Reads a UCI "info" line. Mate scores use the same scale as my engine. */
export const readInfo = (text: string): Thought | null => {
  const line = text
    .match(/ pv (.+)$/)?.[1]
    .trim()
    .split(' ')
  const score = text.match(/ score (cp|mate) (-?\d+)/)
  if (!line || !score || /(lower|upper)bound/.test(text)) return null
  const number = (name: string) =>
    Number(text.match(new RegExp(` ${name} (\\d+)`))?.[1] ?? 0)
  const value = Number(score[2])
  return {
    move: line[0],
    line,
    score:
      score[1] === 'cp'
        ? value
        : value > 0
        ? MATE_SCORE - (2 * value - 1)
        : -MATE_SCORE - 2 * value,
    depth: number('depth'),
    nodes: number('nodes'),
    nps: number('nps')
  }
}

/** Runs either engine in a web worker, so the board stays responsive. */
export const useEngine = () => {
  const baz = useRef<Worker | null>(null)
  const stockfish = useRef<Worker | null>(null)
  const stockfishBusy = useRef(false)
  const limit = useRef(0)
  const [thinking, setThinking] = useState(false)

  const cancel = useCallback(() => {
    window.clearTimeout(limit.current)
    baz.current?.terminate()
    baz.current = null
    // An idle Stockfish stays loaded for its next move.
    if (stockfishBusy.current) {
      stockfish.current?.terminate()
      stockfish.current = null
      stockfishBusy.current = false
    }
    setThinking(false)
  }, [])

  useEffect(
    () => () => {
      cancel()
      stockfish.current?.terminate()
      stockfish.current = null
    },
    [cancel]
  )

  const askBaz = (game: Game, player: EnginePlayer, on: Listeners) => {
    const worker = new EngineWorker()
    baz.current = worker
    worker.onmessage = ({ data }: MessageEvent<EngineReply>) => {
      if (baz.current !== worker) return
      const { bestMove, evaluation, depth, line, metrics } = data.result
      const thought = {
        move: bestMove && createFenMove(bestMove),
        score: evaluation,
        depth,
        line,
        nodes: metrics.nodes,
        nps: metrics.nps
      }
      if (!data.done) return on.progress?.(thought)
      cancel()
      on.done(thought)
    }
    worker.onerror = () => {
      if (baz.current !== worker) return
      cancel()
      on.error()
    }
    const fens = [game.startFen, ...game.plies.map((ply) => ply.fen)]
    worker.postMessage({
      fen: fenAt(game),
      history: fens.slice(0, -1),
      maxDepth: player.maxDepth ?? 64,
      timeMs: player.timeMs
    } satisfies EngineRequest)
  }

  const askStockfish = (game: Game, player: EnginePlayer, on: Listeners) => {
    const worker = stockfish.current ?? new Worker(STOCKFISH_URL)
    stockfish.current = worker
    stockfishBusy.current = true
    let latest: Thought | null = null
    const fail = () => {
      if (stockfish.current !== worker) return
      cancel()
      on.error()
    }
    limit.current = window.setTimeout(fail, player.timeMs + LOAD_LIMIT_MS)
    worker.onerror = fail
    worker.onmessage = ({ data }: MessageEvent<string>) => {
      if (stockfish.current !== worker) return
      const info = data.startsWith('info ') && readInfo(data)
      if (info) {
        latest = info
        on.progress?.(info)
      }
      const move = data.match(/^bestmove (\S+)/)?.[1]
      if (!move) return
      stockfishBusy.current = false
      cancel()
      // A limited Stockfish may play something other than its best line.
      const line = latest?.move === move ? latest.line : [move]
      on.done({
        ...(latest ?? { score: 0, depth: 0, nodes: 0, nps: 0 }),
        move: move === '(none)' ? null : move,
        line
      })
    }
    const moves = game.plies.map((ply) => ply.uci).join(' ')
    for (const command of [
      `setoption name UCI_LimitStrength value ${Boolean(player.elo)}`,
      ...(player.elo ? [`setoption name UCI_Elo value ${player.elo}`] : []),
      `position fen ${game.startFen}${moves && ` moves ${moves}`}`,
      `go movetime ${player.timeMs}`
    ]) {
      worker.postMessage(command)
    }
  }

  const search = (game: Game, player: EnginePlayer, on: Listeners) => {
    cancel()
    setThinking(true)
    if (player.engine === 'baz') askBaz(game, player, on)
    else askStockfish(game, player, on)
  }

  return { thinking, search, cancel }
}
