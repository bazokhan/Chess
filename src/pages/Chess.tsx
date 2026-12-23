import { Seo } from 'components/Seo'
import {
  isMateScore,
  MATE_SCORE
} from 'controller/chess/engine/bitboard/search'
import { SearchResult } from 'controller/chess/engine/bitboard/types'
import {
  loadBoardPreferences,
  saveBoardPreferences
} from 'controller/chess/boardPreferences'
import { playMoveSound } from 'controller/chess/sound'
import { puzzles } from 'data/puzzles'
import { Board } from 'game/Board'
import {
  fenAt,
  Game,
  legalMoves,
  lineToSan,
  newGame,
  parseFen,
  play,
  positionFromFen,
  resultOf,
  START_FEN,
  toPgn
} from 'game/game'
import { SiteHeader } from 'game/SiteHeader'
import { useEngine } from 'game/useEngine'
import { createFenMove } from 'controller/chess/engine/bitboard/position'
import {
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
  FlipVertical2,
  Lightbulb,
  Undo2,
  Volume2,
  VolumeX
} from 'lucide-react'
import { FormEvent, useCallback, useEffect, useRef, useState } from 'react'
import { TPlayer } from 'types/Chess'
import 'styles/play.css'

const LEVELS = {
  easy: { label: 'Easy', maxDepth: 1, timeMs: 200, slip: 0.3 },
  medium: { label: 'Medium', maxDepth: 3, timeMs: 700, slip: 0 },
  hard: { label: 'Hard', maxDepth: 64, timeMs: 1500, slip: 0 },
  expert: { label: 'Expert', maxDepth: 64, timeMs: 5000, slip: 0 }
}
type Level = keyof typeof LEVELS
type Mode = 'computer' | 'friend' | 'puzzle'
type SideChoice = TPlayer | 'random'

const FIRST_MOVES = ['e2e4', 'd2d4', 'c2c4', 'g1f3']
const other = (side: TPlayer): TPlayer => (side === 'w' ? 'b' : 'w')
const sideName = (side: TPlayer) => (side === 'w' ? 'White' : 'Black')
const sideToMove = (fen: string) => fen.split(' ')[1] as TPlayer
const pick = <T,>(items: T[]) => items[Math.floor(Math.random() * items.length)]
const sortedPuzzles = [...puzzles].sort((a, b) => a.rating - b.rating)

/** Score from White's side: "+1.4", or "M3" for mate in three. */
const describeScore = (score: number) => {
  if (!isMateScore(score)) {
    return `${score > 0 ? '+' : ''}${(score / 100).toFixed(1)}`
  }
  const mateIn = Math.ceil((MATE_SCORE - Math.abs(score)) / 2)
  return `${score < 0 ? '-' : ''}M${mateIn}`
}

export const ChessPage = () => {
  const [game, setGame] = useState<Game>(newGame)
  const [viewed, setViewed] = useState<number | null>(null)
  const [animate, setAnimate] = useState(true)
  const [mode, setMode] = useState<Mode>('computer')
  const [level, setLevel] = useState<Level>('medium')
  const [sideChoice, setSideChoice] = useState<SideChoice>('w')
  const [player, setPlayer] = useState<TPlayer>('w')
  const [flipped, setFlipped] = useState(false)
  const [info, setInfo] = useState<{
    fen: string
    result: SearchResult
  } | null>(null)
  const [hint, setHint] = useState<string | null>(null)
  const [sound, setSound] = useState(() => loadBoardPreferences().moveSounds)
  const [notice, setNotice] = useState('')
  const [fenError, setFenError] = useState('')
  const [puzzleIndex, setPuzzleIndex] = useState(0)
  const [puzzleNote, setPuzzleNote] = useState('')
  const [engineFailed, setEngineFailed] = useState(false)
  const { thinking, search, cancel } = useEngine()
  const movesRef = useRef<HTMLOListElement>(null)

  const last = game.plies.length
  const shown = viewed ?? last
  const live = shown === last
  const fen = fenAt(game, shown)
  const turn = sideToMove(fenAt(game))
  const result = resultOf(game)
  const puzzle = sortedPuzzles[puzzleIndex]
  const viewedResult = live
    ? result
    : resultOf({ ...game, plies: game.plies.slice(0, shown) })
  const inCheck = viewedResult.over
    ? viewedResult.reason === 'Checkmate'
    : viewedResult.check
  const position = positionFromFen(fen)
  const checkSquare = inCheck
    ? position.board.indexOf(position.sideToMove === 'w' ? 5 : 11)
    : null

  const canMove =
    live && !result.over && !(mode !== 'friend' && turn !== player)

  /** Makes a move and its sound. */
  const commit = useCallback((from: Game, uci: string) => {
    const next = play(from, uci)
    if (!next) return null
    const { san } = next.plies[next.plies.length - 1]
    playMoveSound(
      /[+#]/.test(san)
        ? 'check'
        : san.includes('=')
        ? 'promotion'
        : san.startsWith('O-O')
        ? 'castle'
        : san.includes('x')
        ? 'capture'
        : 'move'
    )
    setAnimate(true)
    setGame(next)
    setViewed(null)
    setHint(null)
    return next
  }, [])

  const start = (next: Game, nextMode: Mode, side: TPlayer) => {
    cancel()
    setGame(next)
    setViewed(null)
    setMode(nextMode)
    setPlayer(side)
    setFlipped(side === 'b')
    setInfo(null)
    setHint(null)
    setNotice('')
    setPuzzleNote('')
    setEngineFailed(false)
  }

  const startGame = (nextMode: Mode = mode === 'puzzle' ? 'computer' : mode) =>
    start(
      newGame(),
      nextMode,
      nextMode === 'friend'
        ? 'w'
        : sideChoice === 'random'
        ? pick<TPlayer>(['w', 'b'])
        : sideChoice
    )

  const startPuzzle = (index: number) => {
    const next = (index + sortedPuzzles.length) % sortedPuzzles.length
    setPuzzleIndex(next)
    start(
      newGame(sortedPuzzles[next].fen),
      'puzzle',
      other(sideToMove(sortedPuzzles[next].fen))
    )
  }

  const history = game.plies
    .slice(0, -1)
    .map((ply) => ply.fen)
    .concat(last ? game.startFen : [])

  // The computer answers as soon as it is its turn.
  useEffect(() => {
    if (mode !== 'computer' || turn === player || result.over || engineFailed)
      return
    const at = fenAt(game)
    const { maxDepth, timeMs, slip } = LEVELS[level]
    const startedAt = Date.now()
    let timer = 0
    const answer = (uci: string) => {
      timer = window.setTimeout(
        () => commit(game, uci),
        Math.max(0, 450 - (Date.now() - startedAt))
      )
    }
    if (at === START_FEN) answer(pick(FIRST_MOVES))
    else if (Math.random() < slip) answer(createFenMove(pick(legalMoves(at))))
    else {
      search(
        { fen: at, history, maxDepth, timeMs },
        {
          progress: (r) => setInfo({ fen: at, result: r }),
          done: (r) => {
            setInfo({ fen: at, result: r })
            if (r.bestMove) answer(createFenMove(r.bestMove))
          },
          error: () => setEngineFailed(true)
        }
      )
    }
    return () => {
      window.clearTimeout(timer)
      cancel()
    }
    // One search per position: `history` follows from `game`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game, mode, player, level, engineFailed])

  // In a puzzle the opponent plays the stored replies.
  useEffect(() => {
    if (mode !== 'puzzle' || turn === player || result.over) return
    const reply = puzzle.moves.split(' ')[last]
    if (!reply) return
    const timer = window.setTimeout(() => commit(game, reply), 600)
    return () => window.clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game, mode, player])

  const onMove = (uci: string) => {
    if (!canMove) return
    if (mode === 'puzzle') {
      const next = play(game, uci)
      const outcome = next && resultOf(next)
      const mates = outcome?.over && outcome.reason === 'Checkmate'
      if (uci !== puzzle.moves.split(' ')[last] && !mates) {
        const tried = next?.plies[next.plies.length - 1].san
        setPuzzleNote(
          `${tried} is legal, but it is not the fastest mate. Try again.`
        )
        return
      }
      setPuzzleNote(mates ? '' : 'Correct. Keep going.')
    }
    commit(game, uci)
  }

  const askHint = () => {
    if (mode === 'puzzle') return setHint(puzzle.moves.split(' ')[last] ?? null)
    const at = fenAt(game)
    search(
      { fen: at, history, maxDepth: 64, timeMs: 1000 },
      {
        done: (r) => {
          setInfo({ fen: at, result: r })
          setHint(r.bestMove && createFenMove(r.bestMove))
        },
        error: () => setNotice('The engine could not start in this browser.')
      }
    )
  }

  const takeBack = () => {
    cancel()
    // Against the computer, go back to your own last turn.
    const count = mode === 'computer' && turn === player ? 2 : 1
    setGame({ ...game, plies: game.plies.slice(0, Math.max(0, last - count)) })
    setViewed(null)
    setHint(null)
    setInfo(null)
    setAnimate(false)
  }

  const view = useCallback(
    (ply: number) => {
      const next = Math.min(last, Math.max(0, ply))
      setAnimate(next === shown + 1)
      setViewed(next === last ? null : next)
      setHint(null)
    },
    [last, shown]
  )

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement
      if (target.closest('input, select, textarea, .board')) return
      if (event.key === 'ArrowLeft') view(shown - 1)
      if (event.key === 'ArrowRight') view(shown + 1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [shown, view])

  useEffect(() => {
    const list = movesRef.current
    const active = list?.querySelector<HTMLElement>('[aria-current="true"]')
    if (list && active)
      list.scrollTop = active.offsetTop - list.clientHeight / 2
  }, [shown])

  const copy = async (text: string, name: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setNotice(`${name} copied.`)
    } catch {
      setNotice('Copying is blocked in this browser.')
    }
  }

  const loadFen = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const parsed = parseFen(
      String(new FormData(event.currentTarget).get('fen'))
    )
    if ('error' in parsed) return setFenError(parsed.error)
    setFenError('')
    start(
      newGame(parsed.fen),
      mode === 'friend' ? 'friend' : 'computer',
      sideToMove(parsed.fen)
    )
  }

  const label = (side: TPlayer) =>
    mode === 'friend'
      ? sideName(side)
      : side === player
      ? 'You'
      : mode === 'puzzle'
      ? 'Opponent'
      : `Computer (${LEVELS[level].label})`

  const headline = (() => {
    if (result.over) {
      if (mode === 'puzzle') return 'Solved. Checkmate!'
      if (!result.winner) return `Draw: ${result.reason.toLowerCase()}`
      if (mode === 'friend')
        return `${result.reason}. ${sideName(result.winner)} wins`
      return `${result.reason}. ${
        result.winner === player ? 'You win!' : 'The computer wins'
      }`
    }
    if (engineFailed) return 'The engine could not start in this browser'
    if (!live)
      return `Looking at move ${Math.ceil(shown / 2)} of ${Math.ceil(last / 2)}`
    if (mode === 'puzzle') {
      if (turn !== player) return 'Watch the opponent’s move'
      return `${sideName(player)} to play: mate in ${
        puzzle.source === 'mateIn1' ? 1 : 2
      }`
    }
    const check = result.check ? 'Check! ' : ''
    if (mode === 'friend') return `${check}${sideName(turn)} to move`
    return turn === player ? `${check}Your move` : 'The computer is thinking…'
  })()

  // Engine scores are for the side to move; show them from White's side.
  const score = info
    ? info.result.evaluation * (sideToMove(info.fen) === 'w' ? 1 : -1)
    : 0
  const whiteShare = isMateScore(score)
    ? score > 0
      ? 100
      : 0
    : 50 + 50 * (2 / (1 + Math.exp(-score / 350)) - 1)

  const rows: { number: number; plies: (number | null)[] }[] = []
  const [, firstSide, , , , firstNumber] = game.startFen.split(' ')
  game.plies.forEach((_, i) => {
    const offset = i + (firstSide === 'b' ? 1 : 0)
    if (offset % 2 === 0)
      rows.push({ number: Number(firstNumber) + offset / 2, plies: [i] })
    else if (rows.length) rows[rows.length - 1].plies.push(i)
    else rows.push({ number: Number(firstNumber), plies: [null, i] })
  })

  const bottom: TPlayer = flipped ? 'b' : 'w'
  const nameTag = (side: TPlayer) => (
    <div className={`player ${!result.over && turn === side ? 'is-turn' : ''}`}>
      <i className={`swatch swatch-${side}`} />
      <span>{label(side)}</span>
      {thinking && mode === 'computer' && side !== player && <em>thinking</em>}
    </div>
  )

  return (
    <div className="play">
      <Seo
        title="Play chess against a bitboard engine | Mohamed Elbaz"
        description="Play chess in the browser against an engine written from scratch in TypeScript, with bitboards, alpha-beta search and a move generator checked against published results."
        path="/chess"
        keywords="chess engine, bitboards, typescript, alpha-beta search, play chess"
      />
      <SiteHeader />
      <main className="table">
        <section className="board-side" aria-label="Game">
          {nameTag(other(bottom))}
          <div className="board-row">
            {mode !== 'puzzle' && (
              <div
                className={`eval ${flipped ? 'is-flipped' : ''}`}
                role="img"
                aria-label={
                  info
                    ? `Engine score ${describeScore(score)}`
                    : 'No engine score yet'
                }
              >
                <i style={{ height: `${whiteShare}%` }} />
              </div>
            )}
            <Board
              fen={fen}
              flipped={flipped}
              lastMove={shown ? game.plies[shown - 1].move : undefined}
              movable={canMove ? turn : null}
              checkSquare={checkSquare}
              hint={hint}
              animate={animate}
              onMove={onMove}
            />
          </div>
          {nameTag(bottom)}
        </section>

        <aside className="panel">
          <div className="modes" role="group" aria-label="Game type">
            {(
              [
                ['computer', 'Computer'],
                ['friend', 'Two players'],
                ['puzzle', 'Puzzles']
              ] as [Mode, string][]
            ).map(([value, text]) => (
              <button
                key={value}
                type="button"
                aria-pressed={mode === value}
                onClick={() =>
                  value === mode
                    ? undefined
                    : value === 'puzzle'
                    ? startPuzzle(puzzleIndex)
                    : startGame(value)
                }
              >
                {text}
              </button>
            ))}
          </div>

          <div className="status" aria-live="polite">
            <h1>{headline}</h1>
            {mode === 'puzzle' && (
              <p>
                {puzzleNote ||
                  `Puzzle ${puzzleIndex + 1} of ${
                    sortedPuzzles.length
                  }, rated ${puzzle.rating}`}
              </p>
            )}
          </div>

          {mode === 'computer' && (
            <div className="options">
              <label>
                Level
                <select
                  value={level}
                  onChange={(e) => setLevel(e.target.value as Level)}
                >
                  {Object.entries(LEVELS).map(([key, { label: text }]) => (
                    <option key={key} value={key}>
                      {text}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Next game, play as
                <select
                  value={sideChoice}
                  onChange={(e) => setSideChoice(e.target.value as SideChoice)}
                >
                  <option value="w">White</option>
                  <option value="b">Black</option>
                  <option value="random">Random</option>
                </select>
              </label>
            </div>
          )}

          <div className="moves">
            {rows.length ? (
              <ol ref={movesRef}>
                {rows.map(({ number, plies }) => (
                  <li key={number}>
                    <span>{number}.</span>
                    {plies.map((i, column) =>
                      i === null ? (
                        <span key={column}>…</span>
                      ) : (
                        <button
                          key={column}
                          type="button"
                          aria-current={shown === i + 1}
                          onClick={() => view(i + 1)}
                        >
                          {game.plies[i].san}
                        </button>
                      )
                    )}
                  </li>
                ))}
              </ol>
            ) : (
              <p>
                Moves will appear here. Drag a piece, or click it and then its
                square.
              </p>
            )}
            <div className="tools">
              <button
                type="button"
                aria-label="First position"
                disabled={!shown}
                onClick={() => view(0)}
              >
                <ChevronFirst />
              </button>
              <button
                type="button"
                aria-label="Previous move"
                disabled={!shown}
                onClick={() => view(shown - 1)}
              >
                <ChevronLeft />
              </button>
              <button
                type="button"
                aria-label="Next move"
                disabled={live}
                onClick={() => view(shown + 1)}
              >
                <ChevronRight />
              </button>
              <button
                type="button"
                aria-label="Latest position"
                disabled={live}
                onClick={() => view(last)}
              >
                <ChevronLast />
              </button>
              <button
                type="button"
                aria-label="Flip the board"
                title="Flip the board"
                onClick={() => setFlipped(!flipped)}
              >
                <FlipVertical2 />
              </button>
              <button
                type="button"
                aria-label={sound ? 'Turn sound off' : 'Turn sound on'}
                title={sound ? 'Turn sound off' : 'Turn sound on'}
                onClick={() => {
                  saveBoardPreferences({
                    ...loadBoardPreferences(),
                    moveSounds: !sound
                  })
                  setSound(!sound)
                }}
              >
                {sound ? <Volume2 /> : <VolumeX />}
              </button>
            </div>
          </div>

          <div className="actions">
            {mode === 'puzzle' ? (
              <>
                <button
                  type="button"
                  className="primary"
                  onClick={() => startPuzzle(puzzleIndex + 1)}
                >
                  Next puzzle
                </button>
                <button type="button" onClick={() => startPuzzle(puzzleIndex)}>
                  Restart
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  className="primary"
                  onClick={() => startGame()}
                >
                  New game
                </button>
                <button
                  type="button"
                  disabled={
                    !last ||
                    (mode === 'computer' && turn === player && last < 2)
                  }
                  onClick={takeBack}
                >
                  <Undo2 /> Take back
                </button>
              </>
            )}
            <button
              type="button"
              disabled={!canMove || thinking}
              onClick={askHint}
            >
              <Lightbulb /> Hint
            </button>
          </div>

          {mode !== 'puzzle' && info && (
            <dl className="engine">
              <div>
                <dt>Score</dt>
                <dd>{describeScore(score)}</dd>
              </div>
              <div>
                <dt>Depth</dt>
                <dd>{info.result.depth}</dd>
              </div>
              <div>
                <dt>Positions</dt>
                <dd>{info.result.metrics.nodes.toLocaleString('en')}</dd>
              </div>
              <div>
                <dt>Per second</dt>
                <dd>{info.result.metrics.nps.toLocaleString('en')}</dd>
              </div>
              <div className="line">
                <dt>Expected line</dt>
                <dd>
                  {lineToSan(info.fen, info.result.line).join(' ') || '–'}
                </dd>
              </div>
            </dl>
          )}

          <details className="share">
            <summary>Copy or load a position</summary>
            <div className="actions">
              <button type="button" onClick={() => copy(fen, 'FEN')}>
                Copy FEN
              </button>
              <button
                type="button"
                onClick={() =>
                  copy(toPgn(game, { w: label('w'), b: label('b') }), 'PGN')
                }
              >
                Copy PGN
              </button>
            </div>
            <form onSubmit={loadFen}>
              <label htmlFor="fen">Load a FEN</label>
              <div>
                <input
                  id="fen"
                  name="fen"
                  required
                  spellCheck={false}
                  placeholder={START_FEN}
                />
                <button type="submit">Load</button>
              </div>
              {fenError && <p role="alert">{fenError}</p>}
            </form>
          </details>
          <p className="notice" role="status">
            {notice}
          </p>
        </aside>
      </main>
    </div>
  )
}
