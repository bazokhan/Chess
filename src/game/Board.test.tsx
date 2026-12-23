import { fireEvent, render, screen } from '@testing-library/react'
import { Board } from './Board'

const board = (movable: 'w' | null, onMove = vi.fn()) => (
  <Board
    fen="8/P6k/8/8/8/8/8/K7 w - - 0 1"
    flipped={false}
    movable={movable}
    checkSquare={null}
    hint={null}
    animate
    onMove={onMove}
  />
)

it('survives losing the turn while the promotion choice is open', () => {
  const onMove = vi.fn()
  const { rerender } = render(board('w', onMove))
  fireEvent.click(screen.getByLabelText('a7, white pawn'))
  fireEvent.click(screen.getByLabelText('a8, can move here'))
  fireEvent.click(screen.getByLabelText('white queen'))
  expect(onMove).toHaveBeenCalledWith('a7a8q')
  // The computer is to move now: this render used to crash the page.
  rerender(board(null, onMove))
  expect(screen.queryByRole('dialog')).toBeNull()
})
