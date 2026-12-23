import { RouteErrorBoundary } from 'components/RouteErrorBoundary'
import { ChessPage } from 'pages/Chess'
import { HomePage } from 'pages/Home'
import { OriginalChessPage } from 'pages/OriginalChess'
import { TicTacToePage } from 'pages/TicTacToe'
import { RouteObject } from 'react-router-dom'

const pages: [string, JSX.Element][] = [
  ['/', <HomePage key="home" />],
  ['/chess', <ChessPage key="chess" />],
  ['/original', <OriginalChessPage key="original" />],
  ['/tictactoe', <TicTacToePage key="tictactoe" />]
]

export const routes: RouteObject[] = pages.map(([path, element]) => ({
  path,
  element,
  errorElement: <RouteErrorBoundary />
}))
