import { Seo } from 'components/Seo'
import { MATERIAL, SQUARE_TABLES } from 'controller/chess/engine/bitboard/eval'
import {
  isMateScore,
  MATE_SCORE
} from 'controller/chess/engine/bitboard/search'
import { PIECE_TO_INDEX } from 'controller/chess/engine/bitboard/types'
import { Board } from 'game/Board'
import { lineToSan, newGame, positionFromFen, START_FEN } from 'game/game'
import { PieceIcon, pieceName } from 'game/PieceIcon'
import { REPO_URL, SiteHeader } from 'game/SiteHeader'
import { Thought, useEngine } from 'game/useEngine'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { TPiece } from 'types/Chess'
import 'styles/play.css'

const POSITIONS = {
  start: { label: 'Starting position', fen: START_FEN },
  middle: {
    label: 'Busy middlegame',
    fen: 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1'
  },
  mate: {
    label: 'Mate in two',
    fen: 'r5rk/5p1p/5R2/4B3/8/8/7P/7K w - - 0 1'
  }
}
type PositionId = keyof typeof POSITIONS

// Published counts of move sequences from the starting position (perft)
const ALL_LINES = [
  20, 400, 8902, 197281, 4865609, 119060324, 3195901860, 84998978956
]
const PIECES: TPiece[] = [
  'wp',
  'wn',
  'wb',
  'wr',
  'wq',
  'wk',
  'bp',
  'bn',
  'bb',
  'br',
  'bq',
  'bk'
]
// scripts/stockfishMatch.ts, December 2026: 8 openings, both colours, 300 ms a move
const MATCHES = [
  { rating: 1400, win: 13, draw: 0, loss: 3 },
  { rating: 1800, win: 9, draw: 1, loss: 6 },
  { rating: 2200, win: 2, draw: 0, loss: 14 }
]
const TABLE_PIECES = PIECES.slice(0, 6)

const SEARCH_IDEAS = [
  {
    name: 'Minimax',
    text: 'The engine picks its best move, assuming you will answer with yours, and so on down the line. Everything below makes this faster without changing the idea.'
  },
  {
    name: 'Alpha-beta pruning',
    text: 'Once one reply shows that a move is worse than one it already has, the engine stops looking at that move. The answer is the same, for a fraction of the work.'
  },
  {
    name: 'Iterative deepening',
    text: 'It searches one move deep, then two, then three, until time runs out. There is always an answer ready, and each pass tells the next one which moves to try first.'
  },
  {
    name: 'Principal variation search',
    text: 'It trusts the first move to be best and only checks that the others are not better. A quick yes-or-no check is cheaper than an exact score.'
  },
  {
    name: 'Transposition table',
    text: 'Different move orders often reach the same position. Each position gets a 64-bit Zobrist hash, so the engine can look up what it already worked out.'
  },
  {
    name: 'Move ordering',
    text: 'Pruning works best when good moves come first: the remembered best move, then captures of big pieces by small ones, then quiet moves that worked elsewhere (killer moves and history).'
  },
  {
    name: 'Null-move pruning',
    text: 'If a side could skip its turn and still be winning, the real position is good enough to stop there. It is switched off in check and in pawn endings, where skipping a turn can really help.'
  },
  {
    name: 'Quiescence search',
    text: 'It never stops in the middle of an exchange. At the end of each line it follows the captures until the position is quiet. Checks are searched one move deeper too.'
  }
]

const describe = (score: number, blackToMove: boolean) => {
  const white = blackToMove ? -score : score
  if (!isMateScore(white)) {
    return `${white > 0 ? '+' : ''}${(white / 100).toFixed(1)}`
  }
  return `${white < 0 ? '-' : ''}M${Math.ceil(
    (MATE_SCORE - Math.abs(white)) / 2
  )}`
}

const PiecePicker = ({
  pieces,
  value,
  onChange
}: {
  pieces: TPiece[]
  value: TPiece
  onChange: (piece: TPiece) => void
}) => (
  <div className="picker" role="group" aria-label="Piece">
    {pieces.map((piece) => (
      <button
        key={piece}
        type="button"
        aria-label={pieceName(piece)}
        aria-pressed={piece === value}
        onClick={() => onChange(piece)}
      >
        <PieceIcon piece={piece} />
      </button>
    ))}
  </div>
)

export const EnginePage = () => {
  const [positionId, setPositionId] = useState<PositionId>('start')
  const [thoughts, setThoughts] = useState<Thought[]>([])
  const [failed, setFailed] = useState(false)
  const [bitPiece, setBitPiece] = useState<TPiece>('wp')
  const [tablePiece, setTablePiece] = useState<TPiece>('wn')
  const { thinking, search, cancel } = useEngine()

  const { fen } = POSITIONS[positionId]
  const bits = positionFromFen(fen).pieces[PIECE_TO_INDEX[bitPiece]]
  const table = SQUARE_TABLES[tablePiece[1] as keyof typeof SQUARE_TABLES]
  const best = thoughts[thoughts.length - 1]

  const think = () => {
    setThoughts([])
    setFailed(false)
    search(
      newGame(fen),
      { label: 'Demo', engine: 'baz', timeMs: 3000 },
      {
        progress: (thought) => setThoughts((all) => [...all, thought]),
        done: () => undefined,
        error: () => setFailed(true)
      }
    )
  }

  return (
    <div className="play">
      <Seo
        title="How my chess engine works | Mohamed Elbaz"
        description="Bitboards, alpha-beta search, transposition tables and evaluation, explained with the real engine running in the page."
        path="/engine"
        keywords="chess engine, bitboards, alpha-beta pruning, transposition table, quiescence search, typescript"
      />
      <SiteHeader />
      <main className="home engine-page">
        <header>
          <h1>How my engine picks a move</h1>
          <p>
            I wrote this engine from scratch in TypeScript, with no chess
            library. Everything on this page runs the same code you play
            against.
          </p>
        </header>

        <section aria-labelledby="think">
          <h2 id="think">Watch it think</h2>
          <div className="lab">
            <div>
              <Board
                fen={fen}
                flipped={false}
                movable={null}
                checkSquare={null}
                hint={best?.move ?? null}
                animate={false}
                onMove={() => undefined}
              />
            </div>
            <div className="lab-side">
              <div className="lab-controls">
                <label>
                  Position
                  <select
                    value={positionId}
                    onChange={(e) => {
                      cancel()
                      setThoughts([])
                      setPositionId(e.target.value as PositionId)
                    }}
                  >
                    {Object.entries(POSITIONS).map(([id, { label }]) => (
                      <option key={id} value={id}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="actions">
                  <button
                    type="button"
                    className="primary"
                    disabled={thinking}
                    onClick={think}
                  >
                    {thinking ? 'Thinking…' : 'Think for 3 seconds'}
                  </button>
                </div>
              </div>
              {failed && (
                <p role="alert">The engine could not start in this browser.</p>
              )}
              {thoughts.length ? (
                <div className="scroll">
                  <table>
                    <thead>
                      <tr>
                        <th scope="col">Depth</th>
                        <th scope="col">Score</th>
                        <th scope="col">Positions seen</th>
                        {positionId === 'start' && (
                          <th scope="col">All possible lines</th>
                        )}
                        <th scope="col">Best line so far</th>
                      </tr>
                    </thead>
                    <tbody>
                      {thoughts.map((thought) => (
                        <tr key={thought.depth}>
                          <td>{thought.depth}</td>
                          <td>
                            {describe(thought.score, fen.split(' ')[1] === 'b')}
                          </td>
                          <td>{thought.nodes.toLocaleString('en')}</td>
                          {positionId === 'start' && (
                            <td>
                              {ALL_LINES[thought.depth - 1]?.toLocaleString(
                                'en'
                              ) ?? '–'}
                            </td>
                          )}
                          <td className="san">
                            {lineToSan(fen, thought.line).join(' ')}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p>
                  Each row will be one pass, a move deeper than the last. The
                  score is in pawns, from White’s side; M2 means mate in two.
                </p>
              )}
            </div>
          </div>
        </section>

        <section aria-labelledby="bitboards">
          <h2 id="bitboards">The board is twelve numbers</h2>
          <div className="lab">
            <div className="grid64" role="img" aria-label="The bits as a board">
              {Array.from({ length: 64 }, (_, square) => {
                const on = Boolean((bits >> BigInt(square)) & 1n)
                return (
                  <span key={square} className={on ? 'is-on' : ''}>
                    {on ? 1 : 0}
                  </span>
                )
              })}
            </div>
            <div className="lab-side">
              <p>
                Each kind of piece is one 64-bit number, with one bit per
                square. A single bit operation then answers a question about the
                whole board, such as “which of these squares are taken?”. These
                are called bitboards. My first version looked squares up one at
                a time instead.
              </p>
              <PiecePicker
                pieces={PIECES}
                value={bitPiece}
                onChange={setBitPiece}
              />
              <p>
                The {pieceName(bitPiece)} number for the position above:
                <code>0x{bits.toString(16).padStart(16, '0')}</code>
              </p>
            </div>
          </div>
        </section>

        <section aria-labelledby="search">
          <h2 id="search">The search, one idea at a time</h2>
          <ol className="ideas">
            {SEARCH_IDEAS.map(({ name, text }) => (
              <li key={name}>
                <h3>{name}</h3>
                <p>{text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="judging">
          <h2 id="judging">How it judges a position</h2>
          <div className="lab">
            <div className="grid64 is-table">
              {table.map((value, square) => (
                <span
                  key={square}
                  style={{
                    background: `color-mix(in oklab, ${
                      value < 0 ? '#c8553d' : '#4fae8b'
                    } ${Math.min(100, Math.abs(value) * 2)}%, var(--panel))`
                  }}
                >
                  {value}
                </span>
              ))}
            </div>
            <div className="lab-side">
              <p>
                At the end of each line it adds up the pieces, then adds or
                takes away a little for where each one stands. 100 points are
                worth one pawn.
              </p>
              <PiecePicker
                pieces={TABLE_PIECES}
                value={tablePiece}
                onChange={setTablePiece}
              />
              <p>
                {tablePiece === 'wk'
                  ? 'The king has no price: losing it ends the game. This table keeps it safe in the middlegame. In the endgame a second table sends it to the centre.'
                  : `A ${pieceName(tablePiece).split(' ')[1]} is worth ${
                      MATERIAL[PIECE_TO_INDEX[tablePiece]]
                    } points, plus the number on its square.`}
              </p>
            </div>
          </div>
        </section>

        <section aria-labelledby="proof">
          <h2 id="proof">How I know it works</h2>
          <div className="prose">
            <p>
              The move generator is tested against published position counts for
              five standard positions, covering castling, en passant and
              promotion. It is also compared with my original engine.
            </p>
            <p>
              To see how strong it is, I had it play Stockfish limited to three
              ratings: 16 games each, 0.3 seconds a move. It holds its own
              around 1800. That is a rough guide, not an official rating.
            </p>
            <table className="compare">
              <thead>
                <tr>
                  <th scope="col">Stockfish set to</th>
                  <th scope="col">Won</th>
                  <th scope="col">Drawn</th>
                  <th scope="col">Lost</th>
                </tr>
              </thead>
              <tbody>
                {MATCHES.map(({ rating, win, draw, loss }) => (
                  <tr key={rating}>
                    <th scope="row">{rating}</th>
                    <td>{win}</td>
                    <td>{draw}</td>
                    <td>{loss}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section aria-labelledby="missing">
          <h2 id="missing">What it can’t do yet</h2>
          <div className="prose">
            <p>
              It has no opening book and no endgame tables. It does not yet
              understand weak pawns, open files or an exposed king: it only sees
              them when they cost material within its search. It also recomputes
              each position’s hash from scratch, which costs speed.
            </p>
          </div>
        </section>

        <div className="actions">
          <Link className="primary" to="/chess">
            Play against it
          </Link>
          <Link to="/chess?mode=watch">Watch it play Stockfish</Link>
          <a
            href={`${REPO_URL}/tree/master/src/controller/chess/engine/bitboard`}
            target="_blank"
            rel="noreferrer"
          >
            Read the engine code
          </a>
        </div>
      </main>
    </div>
  )
}
