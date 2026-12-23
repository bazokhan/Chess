# Baz Chess

A chess engine written from scratch in TypeScript, playable at
[chess.mo-baz.com](https://chess.mo-baz.com). I wrote the first version years
ago, then rewrote it with bitboards.

## The engine

`src/controller/chess/engine/bitboard`

- **Position**: one 64-bit number per kind of piece, plus a board array for
  fast lookups and Zobrist hashes for recognising positions.
- **Move generator**: checked against the published position counts (perft) for
  five standard test positions, and against the original engine.
- **Search**: iterative deepening alpha-beta (principal variation search) with a
  transposition table, quiescence search, null-move pruning, killer and history
  move ordering, and draw detection.
- **Evaluation**: material and piece-square tables. This is the simplest part
  and the next thing to improve.

## The game

`src/game`

- `game.ts` holds rules, notation (SAN, FEN, PGN) and results. Legal moves come
  from the engine, so there is a single rulebook.
- `engine.worker.ts` runs the search in a web worker, so the page never freezes.
- `Board.tsx` supports mouse, touch, keyboard and screen readers.

## Pages

- `/` what this is and how it works
- `/engine` the engine explained, with the real code running in the page
- `/chess` play the computer, watch two engines play each other, play a friend,
  or solve puzzles
- `/original` the first version, kept as an archive with its own older rules
- `/tictactoe` tic-tac-toe with full minimax, showing how it scores each square

## Tech stack

- [Vite](https://vitejs.dev)
- [React](https://react.dev)
- [TypeScript](https://www.typescriptlang.org)
- [TailwindCSS](https://tailwindcss.com)
- [Vitest](https://vitest.dev)
- [React Router](https://reactrouter.com)

## Getting started

### 1) Install dependencies

```bash
pnpm install
```

### 2) Run the app

```bash
pnpm run dev
```

Open <http://localhost:5173>.

## Useful scripts

- `pnpm run dev` - start development server
- `pnpm run build` - typecheck and build
- `pnpm run typecheck` - run TypeScript checks only
- `pnpm run lint` - run eslint
- `pnpm run test` - run Vitest in terminal
- `pnpm run test:ui` - run Vitest UI
- `pnpm run solvePuzzle` - run puzzle-solving script
- `pnpm run readChessPuzzles` - parse/read chess puzzle data
- `pnpm run botMatch` - run bot-vs-bot script
- `pnpm run stockfishMatch 1800 300` - play the engine against Stockfish set to
  1800, at 300 ms a move

## Other projects

- [mo-baz.com](https://mo-baz.com) - personal site with portfolio links, product
  experiments, and developer profiles.
- [MyGameEngine](https://my-game-engine-zeta.vercel.app/) - playful game engine
  lab with multiple experiment modules.
- [Gamercury Studio](https://gamercury.trugraph.io/) - indie portfolio for
  mobile apps and games.

## Credits

Chess piece icons: [Font Awesome Free](https://fontawesome.com), CC BY 4.0.

Sparring partner: [Stockfish.js 19.0.2](https://github.com/nmrugg/stockfish.js/tree/v19.0.2)
by Chess.com and the Stockfish authors, GPLv3. It is an unmodified, separate
program in `public/stockfish`, with its own licence, and only exchanges UCI text
messages with this app. My engine shares no code with it.

## License

MIT, except `public/stockfish` (GPLv3)
