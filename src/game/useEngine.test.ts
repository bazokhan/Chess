import { readInfo } from './useEngine'

vi.mock('./engine.worker?worker', () => ({ default: class {} }))

describe('reading Stockfish output', () => {
  it('reads depth, score, speed and the expected line', () => {
    expect(
      readInfo(
        'info depth 8 seldepth 10 multipv 1 score cp -24 nodes 21818 nps 175951 hashfull 4 time 124 pv e7e6 b1c3'
      )
    ).toEqual({
      move: 'e7e6',
      line: ['e7e6', 'b1c3'],
      score: -24,
      depth: 8,
      nodes: 21818,
      nps: 175951
    })
  })

  it('puts mate scores on the same scale as my engine', () => {
    const score = (mate: number) =>
      readInfo(`info depth 5 score mate ${mate} nodes 1 nps 1 pv a1a2`)?.score
    expect([score(1), score(2), score(-1)]).toEqual([29999, 29997, -29998])
  })

  it('skips lines without a full answer', () => {
    expect(readInfo('info string NNUE evaluation')).toBeNull()
    expect(
      readInfo('info depth 9 score cp 3 lowerbound nodes 1 nps 1 pv a1a2')
    ).toBeNull()
  })
})
