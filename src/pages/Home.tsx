import { Seo } from 'components/Seo'
import { Board } from 'game/Board'
import { newGame, play, START_FEN } from 'game/game'
import { REPO_URL, SiteHeader } from 'game/SiteHeader'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import 'styles/play.css'

// Morphy's "Opera Game", Paris 1858
const OPERA_GAME =
  'e2e4 e7e5 g1f3 d7d6 d2d4 c8g4 d4e5 g4f3 d1f3 d6e5 f1c4 g8f6 f3b3 d8e7 b1c3 c7c6 c1g5 b7b5 c3b5 c6b5 c4b5 b8d7 e1c1 a8d8 d1d7 d8d7 h1d1 e7e6 b5d7 f6d7 b3b8 d7b8 d1d8'
const opera = OPERA_GAME.split(' ').reduce(
  (game, uci) => play(game, uci) ?? game,
  newGame()
)

const FACTS = [
  {
    title: 'Bitboards',
    text: 'Each kind of piece is one 64-bit number, one bit per square. The engine reads attacks with bit operations instead of checking square by square.'
  },
  {
    title: 'Checked move by move',
    text: 'The move generator matches the published position counts for five standard test positions, including castling, en passant and promotion.'
  },
  {
    title: 'Search',
    text: 'It looks deeper step by step with alpha-beta search. It remembers positions it has seen, tries promising moves first, and finishes every exchange before judging it.'
  },
  {
    title: 'One rulebook',
    text: 'The board asks the engine which moves are legal, so the two can never disagree. The search runs in a web worker and the page never freezes.'
  }
]

export const HomePage = () => {
  const [ply, setPly] = useState(0)
  const [playing, setPlaying] = useState(
    () => !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
  const total = opera.plies.length

  useEffect(() => {
    if (!playing) return
    const timer = window.setTimeout(
      () => setPly(ply === total ? 0 : ply + 1),
      ply === total ? 5000 : 1100
    )
    return () => window.clearTimeout(timer)
  }, [ply, playing, total])

  return (
    <div className="play">
      <Seo
        title="Baz Chess: a chess engine written from scratch in TypeScript"
        description="A chess engine by Mohamed Elbaz, rewritten with bitboards in TypeScript. Play it in your browser, solve puzzles, or read the code."
        path="/"
        keywords="chess engine, bitboards, typescript, alpha-beta search, play chess"
      />
      <SiteHeader />
      <main className="home">
        <section className="intro">
          <div>
            <h1>I wrote a chess engine, then rewrote it with bitboards.</h1>
            <p>
              It is plain TypeScript, with no chess library behind it. Play it
              in your browser, solve a puzzle, or play a friend on the same
              screen.
            </p>
            <div className="actions">
              <Link className="primary" to="/chess">
                Play the engine
              </Link>
              <Link to="/chess?mode=watch">Watch it play Stockfish</Link>
            </div>
          </div>
          <figure>
            <Board
              fen={ply ? opera.plies[ply - 1].fen : START_FEN}
              flipped={false}
              lastMove={ply ? opera.plies[ply - 1].move : undefined}
              movable={null}
              checkSquare={null}
              hint={null}
              animate
              onMove={() => undefined}
            />
            <figcaption>
              Morphy’s Opera Game, Paris 1858
              <button
                type="button"
                className="link"
                onClick={() => setPlaying(!playing)}
              >
                {playing ? 'Pause' : 'Play'}
              </button>
            </figcaption>
          </figure>
        </section>

        <section className="facts" aria-labelledby="how">
          <h2 id="how">How it works</h2>
          <dl>
            {FACTS.map(({ title, text }) => (
              <div key={title}>
                <dt>{title}</dt>
                <dd>{text}</dd>
              </div>
            ))}
          </dl>
          <p className="more">
            <Link to="/engine">See each part running, step by step</Link> or{' '}
            <a href={REPO_URL} target="_blank" rel="noreferrer">
              read the code
            </a>
          </p>
        </section>

        <footer>
          <p>
            Made by <a href="https://mo-baz.com">Mohamed Elbaz</a>. The{' '}
            <Link to="/original">original version</Link> and its older rules are
            kept as an archive. Stockfish 19 runs here under the{' '}
            <a href="/stockfish/Copying.txt">GPLv3</a> (
            <a href="https://github.com/nmrugg/stockfish.js/tree/v19.0.2">
              source
            </a>
            ). Other projects:{' '}
            <a href="https://my-game-engine-zeta.vercel.app/">MyGameEngine</a>{' '}
            and <a href="https://gamercury.trugraph.io/">Gamercury</a>.
          </p>
        </footer>
      </main>
    </div>
  )
}
