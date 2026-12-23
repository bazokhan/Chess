import { FaChessKnight } from 'react-icons/fa'
import { NavLink } from 'react-router-dom'

export const REPO_URL = 'https://github.com/bazokhan/Chess'

export const SiteHeader = () => (
  <header className="site-header">
    <NavLink to="/" className="brand">
      <FaChessKnight aria-hidden /> Baz Chess
    </NavLink>
    <nav aria-label="Main">
      <NavLink to="/chess">Play</NavLink>
      <NavLink to="/" end>
        How it works
      </NavLink>
      <a href={REPO_URL} target="_blank" rel="noreferrer">
        Code
      </a>
    </nav>
  </header>
)
