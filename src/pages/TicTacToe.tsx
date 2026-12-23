import { Seo } from 'components/Seo'
import { SiteHeader } from 'game/SiteHeader'
import {
  bestMove,
  Cells,
  EMPTY,
  isFull,
  Mark,
  moveValues,
  place,
  winningLine
} from 'game/ticTacToe'
import { Undo2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import 'styles/play.css'

type Mode = 'computer' | 'watch' | 'friend'
type Level = 'easy' | 'perfect'

const PIECES = {
  classic: { label: 'X and O', x: '', o: '' },
  sky: { label: 'Rocket and star', x: '🚀', o: '⭐' },
  beasts: { label: 'Unicorn and dino', x: '🦄', o: '🦖' }
}
type Pieces = keyof typeof PIECES
const SPOTS = ['top', 'middle', 'bottom'].flatMap((row) =>
  ['left', 'centre', 'right'].map((column) => `${row} ${column}`)
)
const nameOf = (mark: Mark) => (mark === 1 ? 'X' : 'O')

const MarkIcon = ({ mark, pieces }: { mark: Mark; pieces: Pieces }) => {
  const emoji = PIECES[pieces][mark === 1 ? 'x' : 'o']
  if (emoji) return <span className="ttt-emoji">{emoji}</span>
  return (
    <svg viewBox="0 0 100 100" className={`ttt-mark ttt-${nameOf(mark)}`}>
      {mark === 1 ? (
        <>
          <path d="M24 24 76 76" pathLength={1} />
          <path d="M76 24 24 76" pathLength={1} />
        </>
      ) : (
        <circle cx="50" cy="50" r="28" pathLength={1} />
      )}
    </svg>
  )
}

export const TicTacToePage = () => {
  /** Every position so far, so a move can be taken back */
  const [steps, setSteps] = useState<Cells[]>([EMPTY])
  const [mode, setMode] = useState<Mode>('computer')
  const [level, setLevel] = useState<Level>('perfect')
  const [player, setPlayer] = useState<Mark>(1)
  const [pieces, setPieces] = useState<Pieces>('classic')
  const [showValues, setShowValues] = useState(false)

  const cells = steps[steps.length - 1]
  const turn: Mark = steps.length % 2 ? 1 : -1
  const line = winningLine(cells)
  const over = Boolean(line) || isFull(cells)
  const computerTurn =
    !over && (mode === 'watch' || (mode === 'computer' && turn !== player))
  const values =
    showValues && !over && !computerTurn ? moveValues(cells, turn) : []

  const move = (at: number) => {
    if (!cells[at] && !over) setSteps([...steps, place(cells, at, turn)])
  }

  useEffect(() => {
    if (!computerTurn) return
    const timer = window.setTimeout(
      () => {
        const free = moveValues(cells, turn)
        const random = free[Math.floor(Math.random() * free.length)].at
        const slips =
          (mode === 'computer' && level === 'easy' && Math.random() < 0.5) ||
          // A watched game starts anywhere, so the games differ.
          (mode === 'watch' && steps.length === 1)
        move(slips ? random : bestMove(cells, turn))
      },
      mode === 'watch' ? 750 : 450
    )
    return () => window.clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [steps, computerTurn, level, mode])

  const restart = (nextMode = mode, side = player) => {
    setSteps([EMPTY])
    setMode(nextMode)
    setPlayer(side)
  }

  const undoCount = mode === 'computer' && turn === player ? 2 : 1
  const canUndo = mode !== 'watch' && steps.length > undoCount

  const headline = (() => {
    if (line) {
      const winner = -turn as Mark
      if (mode !== 'computer') return `${nameOf(winner)} wins`
      return winner === player ? 'You win!' : 'The computer wins'
    }
    if (over) return 'It’s a draw'
    if (mode === 'computer')
      return computerTurn ? 'The computer is moving…' : 'Your move'
    return `${nameOf(turn)} to move`
  })()

  return (
    <div className="play">
      <Seo
        title="Tic-tac-toe against a perfect opponent | Mohamed Elbaz"
        description="Play tic-tac-toe against a computer that never loses, and see how it scores every square with minimax."
        path="/tictactoe"
        keywords="tic-tac-toe, minimax, game ai"
      />
      <SiteHeader />
      <main className="table ttt">
        <section aria-label="Board" className="ttt-side">
          <div className={`ttt-grid ${over ? 'is-over' : ''}`}>
            {cells.map((cell, at) => {
              const value = values.find((v) => v.at === at)?.value
              const verdict =
                value === undefined
                  ? null
                  : value > 0
                  ? 'win'
                  : value < 0
                  ? 'loss'
                  : 'draw'
              return (
                <button
                  key={at}
                  type="button"
                  aria-label={`${SPOTS[at]}, ${
                    cell ? nameOf(cell) : verdict ?? 'empty'
                  }`}
                  aria-disabled={Boolean(cell) || over || computerTurn}
                  className={line?.includes(at) ? 'is-winning' : ''}
                  onClick={() => !computerTurn && move(at)}
                >
                  {cell !== 0 && <MarkIcon mark={cell} pieces={pieces} />}
                  {verdict && (
                    <span className={`ttt-value is-${verdict}`}>{verdict}</span>
                  )}
                </button>
              )
            })}
          </div>
        </section>

        <aside className="panel">
          <div className="modes" role="group" aria-label="Game type">
            {(
              [
                ['computer', 'Play'],
                ['watch', 'Watch'],
                ['friend', '2 players']
              ] as [Mode, string][]
            ).map(([value, text]) => (
              <button
                key={value}
                type="button"
                aria-pressed={mode === value}
                onClick={() => value !== mode && restart(value)}
              >
                {text}
              </button>
            ))}
          </div>

          <div className="status" aria-live="polite">
            <h1>{headline}</h1>
          </div>

          <div className="options">
            {mode === 'computer' && (
              <>
                <label>
                  Computer
                  <select
                    value={level}
                    onChange={(e) => setLevel(e.target.value as Level)}
                  >
                    <option value="easy">Easy</option>
                    <option value="perfect">Never loses</option>
                  </select>
                </label>
                <label>
                  You play as
                  <select
                    value={player}
                    onChange={(e) =>
                      restart(mode, Number(e.target.value) as Mark)
                    }
                  >
                    <option value={1}>X, first</option>
                    <option value={-1}>O, second</option>
                  </select>
                </label>
              </>
            )}
            <label className="wide">
              Pieces
              <select
                value={pieces}
                onChange={(e) => setPieces(e.target.value as Pieces)}
              >
                {Object.entries(PIECES).map(([id, { label }]) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="actions">
            <button type="button" className="primary" onClick={() => restart()}>
              New game
            </button>
            {mode !== 'watch' && (
              <button
                type="button"
                disabled={!canUndo}
                onClick={() =>
                  setSteps(steps.slice(0, steps.length - undoCount))
                }
              >
                <Undo2 /> Take back
              </button>
            )}
          </div>

          {mode !== 'watch' && (
            <label className="check">
              <input
                type="checkbox"
                checked={showValues}
                onChange={(e) => setShowValues(e.target.checked)}
              />
              Show what the computer sees
            </label>
          )}
          <p className="hint-text">
            At full strength the computer plays every possible game to its end,
            then picks a square that can’t lose. This is minimax, the same idea
            my <Link to="/engine">chess engine</Link> starts from.
          </p>
        </aside>
      </main>
    </div>
  )
}
