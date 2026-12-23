import { puzzles } from 'data/puzzles'
import {
  Game,
  fenAt,
  forcesMate,
  newGame,
  parseFen,
  play,
  resultOf,
  START_FEN,
  toPgn
} from './game'

const playAll = (moves: string, fen?: string) =>
  moves.split(' ').reduce<Game>((game, uci) => {
    const next = play(game, uci)
    if (!next) throw new Error(`illegal ${uci}`)
    return next
  }, newGame(fen))
const sans = (game: Game) => game.plies.map((p) => p.san).join(' ')

describe('rules and notation', () => {
  it('writes captures, castling, checks and mate', () => {
    expect(sans(playAll('e2e4 e7e5 f1c4 b8c6 d1h5 g8f6 h5f7'))).toBe(
      'e4 e5 Bc4 Nc6 Qh5 Nf6 Qxf7#'
    )
    expect(sans(playAll('e2e4 e7e5 g1f3 b8c6 f1b5 g8f6 e1g1'))).toMatch(/O-O$/)
  })

  it('captures en passant', () => {
    const game = playAll('e2e4 a7a6 e4e5 d7d5 e5d6')
    expect(sans(game)).toMatch(/exd6$/)
    expect(fenAt(game)).toBe(
      'rnbqkbnr/1pp1pppp/p2P4/8/8/8/PPPP1PPP/RNBQKBNR b KQkq - 0 3'
    )
  })

  it('promotes to the chosen piece', () => {
    expect(sans(playAll('a7a8n', '8/P6k/8/8/8/8/8/K7 w - - 0 1'))).toBe('a8=N')
  })

  it('tells apart two pieces that reach the same square', () => {
    expect(sans(playAll('a1d1', '1k6/8/8/8/8/8/K7/R6R w - - 0 1'))).toBe('Rad1')
    expect(sans(playAll('a1a3', '7k/8/8/8/R7/8/8/R3K3 w - - 0 1'))).toBe('R1a3')
  })

  it('refuses illegal moves', () => {
    expect(play(newGame(), 'e2e5')).toBeNull()
    expect(play(newGame('4r2k/8/8/8/8/8/4B3/4K3 w - - 0 1'), 'e2d3')).toBeNull()
  })
})

describe('results', () => {
  it('knows checkmate and stalemate', () => {
    expect(resultOf(playAll('f2f3 e7e5 g2g4 d8h4'))).toEqual({
      over: true,
      winner: 'b',
      reason: 'Checkmate'
    })
    expect(resultOf(newGame('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1'))).toMatchObject({
      over: true,
      winner: null,
      reason: 'Stalemate'
    })
  })

  it('knows the three kinds of draw', () => {
    expect(
      resultOf(playAll('g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1 f6g8'))
    ).toMatchObject({ reason: 'Same position three times' })
    expect(resultOf(newGame('7k/8/8/8/8/8/8/K6R w - - 100 80'))).toMatchObject({
      reason: '50 moves without progress'
    })
    expect(resultOf(newGame('7k/8/8/8/8/8/8/KN6 w - - 0 1'))).toMatchObject({
      reason: 'Not enough pieces to win'
    })
    expect(resultOf(newGame('7k/8/8/8/8/8/8/KR6 w - - 0 1'))).toEqual({
      over: false,
      check: false
    })
  })
})

describe('import and export', () => {
  it('checks a pasted position', () => {
    expect(parseFen(START_FEN)).toEqual({ fen: START_FEN })
    expect(parseFen('8/8/8/8/8/8/8/K7 w')).toHaveProperty('error')
    expect(parseFen('hello')).toHaveProperty('error')
    expect(parseFen('4k3/8/8/8/8/8/8/4K3 w KQkq - 0 1')).toEqual({
      fen: '4k3/8/8/8/8/8/8/4K3 w - - 0 1'
    })
  })

  it('writes PGN', () => {
    const pgn = toPgn(playAll('f2f3 e7e5 g2g4 d8h4'), {
      w: 'You',
      b: 'Computer'
    })
    expect(pgn).toContain('[Result "0-1"]')
    expect(pgn).toContain('1. f3 e5 2. g4 Qh4# 0-1')
  })
})

it('every puzzle solution is legal and ends in checkmate', () => {
  for (const puzzle of puzzles) {
    expect([
      puzzle.id,
      resultOf(playAll(puzzle.moves, puzzle.fen))
    ]).toMatchObject([puzzle.id, { reason: 'Checkmate' }])
  }
})

describe('judging puzzle answers', () => {
  it('accepts the stored answer to every puzzle', () => {
    for (const { fen, moves, source } of puzzles) {
      const game = playAll(moves.split(' ').slice(0, 2).join(' '), fen)
      expect(forcesMate(fenAt(game), source === 'mateIn1' ? 0 : 1)).toBe(true)
    }
  })

  it('sees that a quiet move lets the mate slip', () => {
    const fen = '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1'
    expect(forcesMate(fenAt(playAll('a1a8', fen)), 0)).toBe(true)
    expect(forcesMate(fenAt(playAll('a1a7', fen)), 0)).toBe(false)
  })
})
