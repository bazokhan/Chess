import { computeZobristHash } from 'controller/chess/engine/bitboard/hash'
import { createBitboardPositionFromFen } from 'controller/chess/engine/bitboard/position'
import { searchBestMove } from 'controller/chess/engine/bitboard/search'
import { SearchResult } from 'controller/chess/engine/bitboard/types'

export type EngineRequest = {
  fen: string
  /** Earlier positions of the game, for spotting repetitions */
  history: string[]
  maxDepth: number
  timeMs: number
}
export type EngineReply = { done: boolean; result: SearchResult }

self.onmessage = ({ data }: MessageEvent<EngineRequest>) => {
  const { fen, history, maxDepth, timeMs } = data
  const reply = (result: SearchResult, done: boolean) =>
    self.postMessage({ done, result } satisfies EngineReply)
  reply(
    searchBestMove(createBitboardPositionFromFen(fen), {
      maxDepth,
      timeMs,
      history: history.map((f) =>
        computeZobristHash(createBitboardPositionFromFen(f))
      ),
      onDepth: (result) => reply(result, false)
    }),
    true
  )
}
