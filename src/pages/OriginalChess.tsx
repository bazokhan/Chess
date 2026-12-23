import { Board } from '../components/chess/Board'
import { BoardProvider } from 'context/BoardContext'
import { PositionProvider } from 'context/PositionContext'
import { Layout } from '../components/chess/Layout'
import { TurnProvider } from 'context/TurnContext'
import { DebugProvider } from 'context/DebugContext'
import { Seo } from 'components/Seo'
import { Link } from 'react-router-dom'

export const OriginalChessPage = () => {
  return (
    <div className="flex h-full w-full flex-col">
      <p className="bg-[#f0b35a] px-4 py-2 text-sm font-semibold text-black">
        Archive: the first version, with its original rules and debug tools (no
        en passant, unfinished history).{' '}
        <Link className="underline" to="/chess">
          Play the current version
        </Link>
      </p>
      <div className="min-h-0 flex-1">
        <TurnProvider>
          <Seo
            title="Original chess playground (archive) | Mohamed Elbaz"
            description="The first version of the chess playground, kept as an archive next to the bitboard rewrite."
            path="/original"
            keywords="chess playground, chess engine analysis, move generation, telemetry, board evaluation"
          />
          <PositionProvider>
            <BoardProvider>
              <DebugProvider>
                <Layout>
                  <Board />
                </Layout>
              </DebugProvider>
            </BoardProvider>
          </PositionProvider>
        </TurnProvider>
      </div>
    </div>
  )
}
