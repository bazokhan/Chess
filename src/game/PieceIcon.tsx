import {
  FaChessBishop,
  FaChessKing,
  FaChessKnight,
  FaChessPawn,
  FaChessQueen,
  FaChessRook
} from 'react-icons/fa'
import { TPiece } from 'types/Chess'

// Font Awesome Free icons, CC BY 4.0
const ICONS = {
  p: FaChessPawn,
  n: FaChessKnight,
  b: FaChessBishop,
  r: FaChessRook,
  q: FaChessQueen,
  k: FaChessKing
}
const NAMES = {
  p: 'pawn',
  n: 'knight',
  b: 'bishop',
  r: 'rook',
  q: 'queen',
  k: 'king'
}

export const pieceName = (piece: TPiece) =>
  `${piece[0] === 'w' ? 'white' : 'black'} ${
    NAMES[piece[1] as keyof typeof NAMES]
  }`

export const PieceIcon = ({ piece }: { piece: TPiece }) => {
  const Icon = ICONS[piece[1] as keyof typeof ICONS]
  return <Icon className={`piece-icon piece-${piece[0]}`} aria-hidden />
}
