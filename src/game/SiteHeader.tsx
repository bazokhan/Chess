import { FaChessKnight } from 'react-icons/fa'
import { NavLink } from 'react-router-dom'

export const REPO_URL = 'https://github.com/bazokhan/Chess'

export const SiteHeader = () => (
  <header className="site-header">
    <NavLink to="/" className="brand" aria-label="Baz Chess, home">
      <FaChessKnight aria-hidden /> <span>Baz Chess</span>
    </NavLink>
    <nav aria-label="Main">
      <NavLink to="/chess">Play</NavLink>
      <NavLink to="/engine">The engine</NavLink>
      <NavLink to="/tictactoe">Tic-tac-toe</NavLink>
      <a href={REPO_URL} target="_blank" rel="noreferrer">
        Code
      </a>
    </nav>
  </header>
)
