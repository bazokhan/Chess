import {
  boardLabel,
  createFenMove
} from 'controller/chess/engine/bitboard/position'
import {
  BitboardMove,
  INDEX_TO_PIECE,
  MoveFlags
} from 'controller/chess/engine/bitboard/types'
import {
  CSSProperties,
  KeyboardEvent,
  PointerEvent as ReactPointerEvent,
  useEffect,
  useMemo,
  useRef,
  useState
} from 'react'
import { TPiece, TPlayer } from 'types/Chess'
import { legalMoves, positionFromFen } from './game'
import { PieceIcon, pieceName } from './PieceIcon'

type BoardProps = {
  fen: string
  flipped: boolean
  /** The move that led here, for the highlight and the slide */
  lastMove?: BitboardMove
  /** The side the user may move now, or null when the board is locked */
  movable: TPlayer | null
  checkSquare: number | null
  hint: string | null
  animate: boolean
  onMove: (uci: string) => void
}

type Drag = {
  from: number
  startX: number
  startY: number
  x: number
  y: number
  moved: boolean
}

const PROMOTIONS = ['q', 'n', 'r', 'b']

export const Board = ({
  fen,
  flipped,
  lastMove,
  movable,
  checkSquare,
  hint,
  animate,
  onMove
}: BoardProps) => {
  const boardRef = useRef<HTMLDivElement>(null)
  const [selected, setSelected] = useState<number | null>(null)
  const [focused, setFocused] = useState(52)
  const [drag, setDrag] = useState<Drag | null>(null)
  const [promotion, setPromotion] = useState<{
    from: number
    to: number
  } | null>(null)
  /** The square a piece was just dropped on: it is already there, so no slide */
  const [dropped, setDropped] = useState<number | null>(null)
  const wasSelected = useRef(false)

  const position = useMemo(() => positionFromFen(fen), [fen])
  const moves = useMemo(() => (movable ? legalMoves(fen) : []), [fen, movable])

  useEffect(() => {
    setSelected(null)
    setDrag(null)
    setPromotion(null)
  }, [fen, movable])

  const pieceAt = (square: number): TPiece | null =>
    position.board[square] < 0 ? null : INDEX_TO_PIECE[position.board[square]]
  const isMine = (square: number) =>
    movable !== null && pieceAt(square)?.[0] === movable
  const targets = new Map(
    moves
      .filter((move) => move.from === selected)
      .map((move) => [move.to, Boolean(move.flags & MoveFlags.Capture)])
  )
  const place = (square: number) => ({
    column: flipped ? 7 - (square % 8) : square % 8,
    row: flipped ? 7 - (square >> 3) : square >> 3
  })

  const tryMove = (from: number, to: number, byDrag = false) => {
    const options = moves.filter((move) => move.from === from && move.to === to)
    if (!options.length) return false
    setDropped(byDrag ? to : null)
    if (options.length > 1) setPromotion({ from, to })
    else onMove(createFenMove(options[0]))
    return true
  }

  const choose = (square: number) => {
    if (selected !== null && tryMove(selected, square)) return
    setSelected(isMine(square) && square !== selected ? square : null)
  }

  const squareUnder = (x: number, y: number) => {
    const box = boardRef.current?.getBoundingClientRect()
    if (!box) return null
    const column = Math.floor(((x - box.left) / box.width) * 8)
    const row = Math.floor(((y - box.top) / box.height) * 8)
    if (column < 0 || column > 7 || row < 0 || row > 7) return null
    return flipped ? (7 - row) * 8 + 7 - column : row * 8 + column
  }

  const onPointerDown = (event: ReactPointerEvent, square: number) => {
    if (event.button !== 0 || promotion) return
    event.preventDefault()
    ;(event.currentTarget as HTMLElement).focus({ preventScroll: true })
    setFocused(square)
    if (!isMine(square)) return choose(square)
    wasSelected.current = selected === square
    setSelected(square)
    const { clientX: x, clientY: y } = event
    setDrag({ from: square, startX: x, startY: y, x, y, moved: false })
  }

  useEffect(() => {
    if (!drag) return
    const move = (event: PointerEvent) =>
      setDrag(
        (d) =>
          d && {
            ...d,
            x: event.clientX,
            y: event.clientY,
            moved:
              d.moved ||
              Math.hypot(event.clientX - d.startX, event.clientY - d.startY) > 4
          }
      )
    const up = (event: PointerEvent) => {
      const target = squareUnder(event.clientX, event.clientY)
      if (drag.moved && target !== null && target !== drag.from) {
        tryMove(drag.from, target, true)
      } else if (!drag.moved && wasSelected.current) {
        setSelected(null)
      }
      setDrag(null)
    }
    const stop = () => setDrag(null)
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', stop)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', stop)
    }
  })

  const onKeyDown = (event: KeyboardEvent) => {
    const step = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -8,
      ArrowDown: 8
    }[event.key]
    if (step) {
      event.preventDefault()
      event.stopPropagation()
      const next = focused + (flipped ? -step : step)
      const leavesRow = Math.abs(step) === 1 && next >> 3 !== focused >> 3
      if (next < 0 || next > 63 || leavesRow) return
      setFocused(next)
      boardRef.current
        ?.querySelector<HTMLElement>(`[data-square="${next}"]`)
        ?.focus()
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      choose(focused)
    } else if (event.key === 'Escape') {
      setSelected(null)
      setPromotion(null)
    }
  }

  // The moving piece slides from where it came, and so does a castling rook.
  const slideFrom = (square: number) => {
    if (!lastMove || !animate || dropped === square) return null
    if (square === lastMove.to) return lastMove.from
    if (lastMove.flags & MoveFlags.CastleKing && square === lastMove.to - 1) {
      return lastMove.to + 1
    }
    if (lastMove.flags & MoveFlags.CastleQueen && square === lastMove.to + 1) {
      return lastMove.to - 2
    }
    return null
  }

  const box = boardRef.current?.getBoundingClientRect()
  const order = Array.from({ length: 64 }, (_, i) => (flipped ? 63 - i : i))

  return (
    <div
      ref={boardRef}
      className="board"
      role="group"
      aria-label="Chess board. Use the arrow keys to move around and Enter to pick up or place a piece."
      onKeyDown={onKeyDown}
    >
      {order.map((square, i) => {
        const piece = pieceAt(square)
        const label = boardLabel(square)
        const { column, row } = place(square)
        const from = piece ? slideFrom(square) : null
        const start = from === null ? null : place(from)
        const dragging = drag?.moved && drag.from === square && box
        const style: CSSProperties = dragging
          ? {
              transform: `translate(${
                drag.x - box.left - ((column + 0.5) * box.width) / 8
              }px, ${
                drag.y - box.top - ((row + 0.5) * box.height) / 8
              }px) scale(1.12)`
            }
          : start
          ? ({
              '--from-x': `${(start.column - column) * 100}%`,
              '--from-y': `${(start.row - row) * 100}%`
            } as CSSProperties)
          : {}
        const isTarget = targets.has(square)
        const classes = [
          'square',
          ((square % 8) + (square >> 3)) % 2 ? 'square-dark' : 'square-light',
          lastMove &&
            (square === lastMove.from || square === lastMove.to) &&
            'is-last',
          selected === square && 'is-selected',
          checkSquare === square && 'is-check',
          hint &&
            (hint.slice(0, 2) === label || hint.slice(2, 4) === label) &&
            'is-hint',
          isTarget && (targets.get(square) ? 'is-capture' : 'is-target'),
          isMine(square) && 'is-mine',
          dragging ? 'has-dragging' : start && 'has-sliding'
        ]
        return (
          <button
            key={square}
            type="button"
            data-square={square}
            className={classes.filter(Boolean).join(' ')}
            tabIndex={square === focused ? 0 : -1}
            aria-label={`${label}${piece ? `, ${pieceName(piece)}` : ''}${
              isTarget ? ', can move here' : ''
            }`}
            aria-pressed={selected === square}
            onPointerDown={(event) => onPointerDown(event, square)}
            // Screen readers send a click with no pointer event
            onClick={(event) => event.detail === 0 && choose(square)}
          >
            {i % 8 === 0 && <span className="rank">{label[1]}</span>}
            {i >= 56 && <span className="file">{label[0]}</span>}
            {piece && (
              <span
                key={start ? `${fen}-${square}` : square}
                className={`piece ${
                  dragging ? 'is-dragging' : start ? 'is-sliding' : ''
                }`}
                style={style}
              >
                <PieceIcon piece={piece} />
              </span>
            )}
          </button>
        )
      })}

      {/* `movable` can turn null one render before `promotion` is cleared */}
      {promotion && movable && (
        <div className="promotion" role="dialog" aria-label="Choose a piece">
          <p>Promote to</p>
          <div>
            {PROMOTIONS.map((kind, i) => {
              const piece = `${movable}${kind}` as TPiece
              return (
                <button
                  key={kind}
                  type="button"
                  autoFocus={i === 0}
                  aria-label={pieceName(piece)}
                  onKeyDown={(event) =>
                    event.key !== 'Escape' && event.stopPropagation()
                  }
                  onClick={() =>
                    onMove(
                      boardLabel(promotion.from) +
                        boardLabel(promotion.to) +
                        kind
                    )
                  }
                >
                  <PieceIcon piece={piece} />
                </button>
              )
            })}
          </div>
          <button
            type="button"
            className="link"
            onClick={() => setPromotion(null)}
          >
            Cancel
          </button>
        </div>
      )}
    </div>
  )
}
