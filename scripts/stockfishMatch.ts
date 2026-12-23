/**
 * Plays my engine against a rating-limited Stockfish and prints the score.
 * node dist/scripts/stockfishMatch.js <elo> <ms per move> <first opening> <openings>
 */
import { spawn } from 'node:child_process'
import { computeZobristHash } from '../src/controller/chess/engine/bitboard/hash'
import { createFenMove } from '../src/controller/chess/engine/bitboard/position'
import { searchBestMove } from '../src/controller/chess/engine/bitboard/search'
import {
  fenAt,
  Game,
  newGame,
  play,
  positionFromFen,
  resultOf
} from '../src/game/game'

const OPENINGS = [
  'e2e4 e7e5 g1f3 b8c6 f1b5',
  'e2e4 e7e5 g1f3 b8c6 f1c4',
  'e2e4 c7c5 g1f3 d7d6 d2d4',
  'e2e4 e7e6 d2d4 d7d5 b1c3',
  'e2e4 c7c6 d2d4 d7d5 b1c3',
  'd2d4 d7d5 c2c4 e7e6 b1c3',
  'd2d4 g8f6 c2c4 g7g6 b1c3',
  'c2c4 e7e5 b1c3 g8f6 g1f3'
]
const [elo, ms, first = 0, count = OPENINGS.length] = process.argv
  .slice(2)
  .map(Number)

const stockfish = spawn(process.execPath, [
  'public/stockfish/stockfish-19-lite-single.js'
])
let onBest: (move: string) => void = () => undefined
let buffer = ''
stockfish.stdout.on('data', (data) => {
  const lines = (buffer + data).split(/\r?\n/)
  buffer = lines.pop() ?? ''
  for (const line of lines) {
    const move = line.match(/^bestmove (\S+)/)?.[1]
    if (move) onBest(move)
  }
})
const send = (text: string) => stockfish.stdin.write(`${text}\n`)
const askStockfish = (game: Game) =>
  new Promise<string>((resolve) => {
    onBest = resolve
    send(`position startpos moves ${game.plies.map((p) => p.uci).join(' ')}`)
    send(`go movetime ${ms}`)
  })
const askBaz = (game: Game) => {
  const { bestMove } = searchBestMove(positionFromFen(fenAt(game)), {
    maxDepth: 64,
    timeMs: ms,
    history: game.plies
      .slice(0, -1)
      .map((p) => computeZobristHash(positionFromFen(p.fen)))
  })
  return createFenMove(bestMove!)
}

const run = async () => {
  send('setoption name UCI_LimitStrength value true')
  send(`setoption name UCI_Elo value ${elo}`)
  const score = { win: 0, draw: 0, loss: 0 }
  for (const opening of OPENINGS.slice(first, first + count)) {
    for (const baz of ['w', 'b']) {
      let game = opening
        .split(' ')
        .reduce<Game>((g, uci) => play(g, uci)!, newGame())
      let result = resultOf(game)
      while (!result.over) {
        const uci =
          fenAt(game).split(' ')[1] === baz
            ? askBaz(game)
            : await askStockfish(game)
        const next = play(game, uci)
        if (!next) throw new Error(`illegal ${uci} in ${fenAt(game)}`)
        game = next
        result = resultOf(game)
      }
      score[
        result.winner === null ? 'draw' : result.winner === baz ? 'win' : 'loss'
      ] += 1
    }
  }
  console.log(elo, JSON.stringify(score))
  stockfish.kill()
}
run()
