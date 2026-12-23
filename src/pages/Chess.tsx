import { Seo } from 'components/Seo'
import {
  isMateScore,
  MATE_SCORE
} from 'controller/chess/engine/bitboard/search'
import {
  loadBoardPreferences,
  saveBoardPreferences
} from 'controller/chess/boardPreferences'
import { playMoveSound } from 'controller/chess/sound'
import { puzzles } from 'data/puzzles'
import { Board } from 'game/Board'
import {
  fenAt,
  forcesMate,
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
import { EnginePlayer, Thought, useEngine } from 'game/useEngine'
import { createFenMove } from 'controller/chess/engine/bitboard/position'
import {
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
  FlipVertical2,
  Lightbulb,
  Pause,
  Play,
  Undo2,
  Volume2,
  VolumeX
} from 'lucide-react'
import {
  FormEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState
} from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { TPlayer } from 'types/Chess'
import 'styles/play.css'

const PLAYERS = {
  easy: {
    label: 'Baz (easy)',
    engine: 'baz',
    timeMs: 200,
    maxDepth: 1,
    slip: 0.3
  },
  medium: {
    label: 'Baz (medium)',
    engine: 'baz',
    timeMs: 700,
    maxDepth: 3
  },
  hard: { label: 'Baz (hard)', engine: 'baz', timeMs: 1500 },
  expert: { label: 'Baz (expert)', engine: 'baz', timeMs: 5000 },
  sf1400: {
    label: 'Stockfish (1400)',
    engine: 'stockfish',
    timeMs: 1500,
    elo: 1400
  },
  sf1800: {
    label: 'Stockfish (1800)',
    engine: 'stockfish',
    timeMs: 1500,
    elo: 1800
  },
  sf2200: {
    label: 'Stockfish (2200)',
    engine: 'stockfish',
    timeMs: 1500,
    elo: 2200
  },
  sfFull: {
    label: 'Stockfish (full)',
    engine: 'stockfish',
    timeMs: 1500
  }
} satisfies Record<string, EnginePlayer>
type PlayerId = keyof typeof PLAYERS
type Mode = 'computer' | 'watch' | 'friend' | 'puzzle'
type SideChoice = TPlayer | 'random'

const HINT: EnginePlayer = { label: 'Hint', engine: 'baz', timeMs: 1000 }
const FIRST_MOVES = ['e2e4', 'd2d4', 'c2c4', 'g1f3']
/** Watched games start from a known opening, so no two are the same. */
const OPENINGS = [
  'e2e4 e7e5 g1f3 b8c6 f1b5', // Ruy Lopez
  'e2e4 e7e5 g1f3 b8c6 f1c4', // Italian
  'e2e4 c7c5 g1f3 d7d6 d2d4', // Sicilian
  'e2e4 e7e6 d2d4 d7d5 b1c3', // French
  'e2e4 c7c6 d2d4 d7d5 b1c3', // Caro-Kann
  'd2d4 d7d5 c2c4 e7e6 b1c3', // Queen's Gambit
  'd2d4 g8f6 c2c4 g7g6 b1c3', // King's Indian
  'c2c4 e7e5 b1c3 g8f6 g1f3' // English
]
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

const PlayerSelect = ({
  label,
  value,
  onChange
}: {
  label: string
  value: PlayerId
  onChange: (value: PlayerId) => void
}) => (
  <label>
    {label}
    <select
      value={value}
      onChange={(e) => onChange(e.target.value as PlayerId)}
    >
      {(['baz', 'stockfish'] as const).map((engine) => (
        <optgroup
          key={engine}
          label={engine === 'baz' ? 'My engine' : 'Stockfish 19'}
        >
          {Object.entries(PLAYERS)
            .filter(([, player]) => player.engine === engine)
            .map(([id, player]) => (
              <option key={id} value={id}>
                {player.label}
              </option>
            ))}
        </optgroup>
      ))}
    </select>
  </label>
)

type Info = { fen: string; thought: Thought }
/** Engine scores are for the side to move; show them from White's side. */
const whiteScore = ({ fen, thought }: Info) =>
  thought.score * (sideToMove(fen) === 'w' ? 1 : -1)

export const ChessPage = () => {
  const [game, setGame] = useState<Game>(newGame)
  const [viewed, setViewed] = useState<number | null>(null)
  const [animate, setAnimate] = useState(true)
  const [mode, setMode] = useState<Mode>('computer')
  const [level, setLevel] = useState<PlayerId>('medium')
  const [seats, setSeats] = useState<Record<TPlayer, PlayerId>>({
    w: 'hard',
    b: 'sf1800'
  })
  const [paused, setPaused] = useState(false)
  const [params] = useSearchParams()
  const [sideChoice, setSideChoice] = useState<SideChoice>('w')
  const [player, setPlayer] = useState<TPlayer>('w')
  const [flipped, setFlipped] = useState(false)
  const [info, setInfo] = useState<Info | null>(null)
  /** The latest thoughts of each side, to compare two engines */
  const [infos, setInfos] = useState<Partial<Record<TPlayer, Info>>>({})
  const [hint, setHint] = useState<string | null>(null)
  const [sound, setSound] = useState(() => loadBoardPreferences().moveSounds)
  const [notice, setNotice] = useState('')
  const [fenError, setFenError] = useState('')
  const [puzzleIndex, setPuzzleIndex] = useState(0)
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
    live &&
    !result.over &&
    mode !== 'watch' &&
    (mode === 'friend' || turn === player)

  // In a puzzle the opponent moves first, then the player on every odd ply.
  const goal = puzzle.source === 'mateIn1' ? 1 : 2
  const puzzleMoves = puzzle.moves.split(' ')
  const onStoredLine = game.plies.every(({ uci }, i) => uci === puzzleMoves[i])
  /** The first move that let the opponent escape the promised mate */
  const slip = useMemo(
    () =>
      mode === 'puzzle'
        ? game.plies.find(
            (ply, i) => i % 2 && !forcesMate(ply.fen, goal - (i + 1) / 2)
          )
        : undefined,
    [game, goal, mode]
  )

  /** Who thinks for the side to move, if anyone */
  const thinker: EnginePlayer | null =
    mode === 'watch'
      ? PLAYERS[seats[turn]]
      : mode === 'computer' && turn !== player
      ? PLAYERS[level]
      : mode === 'puzzle' && turn !== player && !onStoredLine
      ? HINT
      : null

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
    setInfos({})
    setPaused(false)
    setHint(null)
    setNotice('')
    setEngineFailed(false)
  }

  const startGame = (nextMode: Mode = mode === 'puzzle' ? 'computer' : mode) =>
    start(
      nextMode === 'watch'
        ? pick(OPENINGS)
            .split(' ')
            .reduce((from, uci) => play(from, uci) ?? from, newGame())
        : newGame(),
      nextMode,
      nextMode === 'friend' || nextMode === 'watch'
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

  // Open /chess?mode=watch straight on a running game.
  useEffect(() => {
    if (params.get('mode') === 'watch') startGame('watch')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // An engine answers as soon as it is its turn.
  useEffect(() => {
    if (!thinker || result.over || engineFailed) return
    if (mode === 'watch' && paused) return
    const at = fenAt(game)
    const startedAt = Date.now()
    let timer = 0
    const answer = (uci: string) => {
      timer = window.setTimeout(
        () => commit(game, uci),
        Math.max(0, 450 - (Date.now() - startedAt))
      )
    }
    const learn = (thought: Thought) => {
      setInfo({ fen: at, thought })
      setInfos((all) => ({ ...all, [turn]: { fen: at, thought } }))
    }
    if (at === START_FEN) answer(pick(FIRST_MOVES))
    else if (Math.random() < (thinker.slip ?? 0))
      answer(createFenMove(pick(legalMoves(at))))
    else {
      search(game, thinker, {
        progress: learn,
        done: (thought) => {
          learn(thought)
          if (thought.move) answer(thought.move)
        },
        error: () => setEngineFailed(true)
      })
    }
    return () => {
      window.clearTimeout(timer)
      cancel()
    }
    // One search per position and player.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game, mode, thinker, paused, engineFailed])

  // While a puzzle follows its stored line, the opponent plays the stored reply.
  useEffect(() => {
    if (mode !== 'puzzle' || turn === player || result.over || !onStoredLine)
      return
    const timer = window.setTimeout(() => commit(game, puzzleMoves[last]), 600)
    return () => window.clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game, mode, player])

  const onMove = (uci: string) => {
    if (canMove) commit(game, uci)
  }

  const askHint = () => {
    if (mode === 'puzzle' && onStoredLine) return setHint(puzzleMoves[last])
    const at = fenAt(game)
    search(game, HINT, {
      done: (thought) => {
        setInfo({ fen: at, thought })
        setHint(thought.move)
      },
      error: () => setNotice('The engine could not start in this browser.')
    })
  }

  const takeBack = () => {
    cancel()
    // Against the computer, go back to your own last turn.
    const count = mode !== 'friend' && turn === player ? 2 : 1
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
      if (next !== last) setPaused(true)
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
      : mode === 'watch'
      ? PLAYERS[seats[side]].label
      : side === player
      ? 'You'
      : mode === 'puzzle'
      ? 'Opponent'
      : PLAYERS[level].label

  const headline = (() => {
    if (result.over) {
      if (mode === 'puzzle' && result.winner === player)
        return slip
          ? `Checkmate, but in ${Math.floor(last / 2)} moves, not ${goal}`
          : 'Solved. Checkmate!'
      if (!result.winner) return `Draw: ${result.reason.toLowerCase()}`
      if (mode === 'friend' || mode === 'watch')
        return `${result.reason}. ${sideName(result.winner)} wins`
      return `${result.reason}. ${
        result.winner === player ? 'You win!' : 'The computer wins'
      }`
    }
    const check = result.check ? 'Check! ' : ''
    if (engineFailed) return 'The engine could not start in this browser'
    if (!live)
      return `Looking at move ${Math.ceil(shown / 2)} of ${Math.ceil(last / 2)}`
    if (mode === 'puzzle') {
      if (slip) return `${slip.san} lets the mate slip`
      if (turn !== player)
        return last ? 'Correct. Keep going' : 'Watch the opponent’s move'
      return `${sideName(player)} to play: mate in ${
        goal - Math.floor(last / 2)
      }`
    }
    if (mode === 'watch')
      return `${check}${sideName(turn)} ${
        paused ? 'to move, paused' : 'is thinking…'
      }`
    if (mode === 'friend') return `${check}${sideName(turn)} to move`
    return turn === player ? `${check}Your move` : 'The computer is thinking…'
  })()

  const score = info ? whiteScore(info) : 0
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
      {thinking && thinker && side === turn && <em>thinking</em>}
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
                ['computer', 'Play'],
                ['watch', 'Watch'],
                ['friend', '2 players'],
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
                {slip && !result.over
                  ? `There was a mate in ${goal}. Play on, or take it back and look again.`
                  : `Puzzle ${puzzleIndex + 1} of ${
                      sortedPuzzles.length
                    }, rated ${puzzle.rating}`}
              </p>
            )}
          </div>

          {mode === 'computer' && (
            <div className="options">
              <PlayerSelect
                label="Opponent"
                value={level}
                onChange={(id) => {
                  setLevel(id)
                  setEngineFailed(false)
                }}
              />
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

          {mode === 'watch' && (
            <div className="options">
              {(['w', 'b'] as TPlayer[]).map((side) => (
                <PlayerSelect
                  key={side}
                  label={sideName(side)}
                  value={seats[side]}
                  onChange={(id) => {
                    setSeats({ ...seats, [side]: id })
                    setEngineFailed(false)
                  }}
                />
              ))}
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
                <button type="button" disabled={last < 2} onClick={takeBack}>
                  <Undo2 /> Take back
                </button>
              </>
            ) : mode === 'watch' ? (
              <>
                {!result.over && (
                  <button
                    type="button"
                    className="primary"
                    onClick={() => {
                      setPaused(!paused)
                      setViewed(null)
                    }}
                  >
                    {paused ? <Play /> : <Pause />}
                    {paused ? 'Resume' : 'Pause'}
                  </button>
                )}
                <button
                  type="button"
                  className={result.over ? 'primary' : ''}
                  onClick={() => startGame()}
                >
                  New game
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
            {mode !== 'watch' && (
              <button
                type="button"
                disabled={!canMove || thinking}
                onClick={askHint}
              >
                <Lightbulb /> Hint
              </button>
            )}
          </div>

          {mode === 'watch' && (
            <table className="compare">
              <thead>
                <tr>
                  <th scope="col">Engine</th>
                  <th scope="col">Score</th>
                  <th scope="col">Depth</th>
                  <th scope="col">Positions/s</th>
                </tr>
              </thead>
              <tbody>
                {(['w', 'b'] as TPlayer[]).map((side) => {
                  const own = infos[side]
                  return (
                    <tr key={side}>
                      <th scope="row">{sideName(side)}</th>
                      <td>{own ? describeScore(whiteScore(own)) : '–'}</td>
                      <td>{own ? own.thought.depth : '–'}</td>
                      <td>
                        {own ? own.thought.nps.toLocaleString('en') : '–'}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}

          {(mode === 'computer' || mode === 'friend') && info && (
            <dl className="engine">
              <div>
                <dt>Score</dt>
                <dd>{describeScore(score)}</dd>
              </div>
              <div>
                <dt>Depth</dt>
                <dd>{info.thought.depth}</dd>
              </div>
              <div>
                <dt>Positions</dt>
                <dd>{info.thought.nodes.toLocaleString('en')}</dd>
              </div>
              <div>
                <dt>Per second</dt>
                <dd>{info.thought.nps.toLocaleString('en')}</dd>
              </div>
              <div className="line">
                <dt>Expected line</dt>
                <dd>{lineToSan(info.fen, info.thought.line).join(' ')}</dd>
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

        <section className="about" aria-labelledby="about">
          <h2 id="about">The engine you are playing</h2>
          <p>
            I wrote it from scratch in TypeScript. It stores the board as 64-bit
            numbers, looks ahead with alpha-beta search one level deeper at a
            time, remembers positions in a hash table, and follows every capture
            to its end before it judges a position by material and piece
            placement. Stockfish is here only as a sparring partner.
          </p>
          <Link to="/engine">See how it works, step by step</Link>
        </section>
      </main>
    </div>
  )
}
