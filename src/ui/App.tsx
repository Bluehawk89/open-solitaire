import { useCallback, useEffect, useMemo, useState } from 'react'
import { CircleHelp, Crown, Lightbulb, Maximize2, RotateCcw, Shuffle, Undo2, Redo2 } from 'lucide-react'
import { Window } from '@wailsio/runtime'
import {
  drawFromStock, isWon, moveTableauToFoundation, moveTableauToTableau,
  moveWasteToFoundation, moveWasteToTableau, newGame, RANK_LABEL, SUIT_SYMBOL,
  type Card, type GameState, type Suit,
} from '../game/solitaire'

type Selection = { source: 'waste' } | { source: 'tableau'; column: number; index: number } | null
const SAVE_KEY = 'open-solitaire-klondike-save-v1'

function readSavedGame(): GameState | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as GameState
    if (!Array.isArray(parsed.stock) || !Array.isArray(parsed.tableau) || parsed.tableau.length !== 7) return null
    return parsed
  } catch { return null }
}

function CardFace({ card, selected, onClick, onDoubleClick, compact = false }: {
  card?: Card; selected?: boolean; onClick?: () => void; onDoubleClick?: () => void; compact?: boolean
}) {
  if (!card) return <div className="card-slot" aria-label="Empty pile" />
  const red = card.suit === 'hearts' || card.suit === 'diamonds'
  if (!card.faceUp) return <button className={`playing-card card-back ${compact ? 'compact' : ''}`} onClick={onClick} aria-label="Face-down card"><span className="back-pattern">✦</span></button>
  return (
    <button
      className={`playing-card ${red ? 'red' : 'black'} ${selected ? 'selected' : ''} ${compact ? 'compact' : ''}`}
      onClick={onClick}
      onDoubleClick={onDoubleClick}
      aria-label={`${RANK_LABEL(card.rank)} of ${card.suit}`}
      aria-pressed={selected}
    >
      <span className="corner top"><b>{RANK_LABEL(card.rank)}</b><small>{SUIT_SYMBOL[card.suit]}</small></span>
      <span className="card-center">{SUIT_SYMBOL[card.suit]}</span>
      <span className="corner bottom"><b>{RANK_LABEL(card.rank)}</b><small>{SUIT_SYMBOL[card.suit]}</small></span>
    </button>
  )
}

function EmptyFoundation({ suit }: { suit: Suit }) {
  return <div className="foundation-slot" aria-label={`${suit} foundation`}><span>{SUIT_SYMBOL[suit]}</span></div>
}

export default function App() {
  const [game, setGame] = useState<GameState>(() => readSavedGame() ?? newGame())
  const [past, setPast] = useState<GameState[]>([])
  const [future, setFuture] = useState<GameState[]>([])
  const [selection, setSelection] = useState<Selection>(null)
  const [message, setMessage] = useState('Choose a card, then choose where to move it.')
  const [hint, setHint] = useState(false)
  const won = isWon(game)

  useEffect(() => {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(game)) } catch { /* Storage may be unavailable. */ }
  }, [game])

  const commit = useCallback((next: GameState, success: string) => {
    if (next === game) {
      setMessage('That move is not allowed by Klondike rules.')
      return false
    }
    setPast((items) => [...items, game])
    setFuture([])
    setGame(next)
    setSelection(null)
    setHint(false)
    setMessage(success)
    return true
  }, [game])

  const startNew = () => {
    setGame(newGame())
    setPast([])
    setFuture([])
    setSelection(null)
    setHint(false)
    setMessage('A fresh game. Good luck!')
  }

  const undo = useCallback(() => {
    setPast((items) => {
      if (!items.length) return items
      const previous = items[items.length - 1]
      setFuture((redo) => [game, ...redo])
      setGame(previous)
      setSelection(null)
      setMessage('Move undone.')
      return items.slice(0, -1)
    })
  }, [game])

  const redo = useCallback(() => {
    setFuture((items) => {
      if (!items.length) return items
      const next = items[0]
      setPast((undoItems) => [...undoItems, game])
      setGame(next)
      setSelection(null)
      setMessage('Move restored.')
      return items.slice(1)
    })
  }, [game])

  const draw = () => {
    const next = drawFromStock(game)
    if (next !== game) commit(next, game.stock.length ? 'Card drawn.' : 'Waste recycled into the stock.')
    setSelection(null)
  }

  const chooseTableau = (column: number, index: number) => {
    if (selection) {
      if (selection.source === 'waste') {
        if (commit(moveWasteToTableau(game, column), 'Card moved to the tableau.')) return
      } else if (selection.source === 'tableau') {
        if (commit(moveTableauToTableau(game, selection.column, selection.index, column), 'Cards moved to a new column.')) return
      }
      if (selection.source === 'tableau' && selection.column === column && selection.index === index) {
        setSelection(null)
        return
      }
    }
    const card = game.tableau[column][index]
    if (card?.faceUp) {
      setSelection({ source: 'tableau', column, index })
      setMessage('Select a destination column or foundation.')
    } else {
      setSelection(null)
    }
  }

  const sendToFoundation = (source: Selection) => {
    if (!source) return
    if (source.source === 'tableau' && source.index !== game.tableau[source.column].length - 1) {
      setMessage('Only the top card of a tableau column can move to a foundation.')
      return
    }
    const next = source.source === 'waste'
      ? moveWasteToFoundation(game)
      : moveTableauToFoundation(game, source.column)
    if (commit(next, 'Card placed on its foundation.')) return
    setMessage('Foundations build upward from Ace, by suit.')
  }

  const findHint = () => {
    const wasteTop = game.waste.at(-1)
    if (wasteTop) {
      if (game.foundations[wasteTop.suit].length === wasteTop.rank - 1) {
        setMessage('Hint: move the waste card to its foundation.')
        setHint(true); return
      }
      const target = game.tableau.findIndex((pile) => {
        const top = pile.at(-1)
        return top ? (top.rank === wasteTop.rank + 1 && ((top.suit === 'hearts' || top.suit === 'diamonds') !== (wasteTop.suit === 'hearts' || wasteTop.suit === 'diamonds'))) : wasteTop.rank === 13
      })
      if (target >= 0) { setMessage(`Hint: move the waste card to column ${target + 1}.`); setHint(true); return }
    }
    for (let c = 0; c < game.tableau.length; c++) {
      const top = game.tableau[c].at(-1)
      if (top && game.foundations[top.suit].length === top.rank - 1) {
        setMessage('Hint: move a tableau card to its foundation.')
        setHint(true); return
      }
    }
    setMessage('No immediate foundation or simple tableau move found. Try drawing from the stock.')
    setHint(true)
  }

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') { event.preventDefault(); undo() }
      else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'y') { event.preventDefault(); redo() }
      else if (event.key.toLowerCase() === 'n' && !event.ctrlKey && !event.metaKey) startNew()
      else if (event.key === 'Escape') { setSelection(null); setHint(false); setHintMove(null) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [undo, redo])

  const foundationSuits: Suit[] = ['clubs', 'diamonds', 'hearts', 'spades']
  const completed = useMemo(() => foundationSuits.reduce((sum, suit) => sum + game.foundations[suit].length, 0), [game])

  return (
    <main className="app-shell">
      <header className="topbar">
        <a className="brand" href="#" aria-label="Open Solitaire home">
          <span className="brand-mark">♠</span>
          <span><strong>OPEN SOLITAIRE</strong><small>THE CLASSICS, REIMAGINED</small></span>
        </a>
        <div className="top-actions">
          <span className="game-label">KLONDIKE <i>•</i> DRAW 1</span>
          <button className="icon-button" onClick={undo} disabled={!past.length} aria-label="Undo"><Undo2 size={18} /></button>
          <button className="icon-button" onClick={redo} disabled={!future.length} aria-label="Redo"><Redo2 size={18} /></button>
          <button className="new-game" onClick={startNew}><Shuffle size={15} /> New game</button>
        </div>
      </header>

      <section className="game-area">
        <div className="game-heading">
          <div><p className="eyebrow">A MOMENT FOR YOURSELF</p><h1>Klondike Solitaire</h1><p className="subheading">A familiar favorite. A little more beautiful.</p></div>
          <div className="stats"><div><span>MOVES</span><b>{game.moves}</b></div><div><span>FOUNDATIONS</span><b>{completed}<small> / 52</small></b></div></div>
        </div>

        <div className="tableau-board">
          <div className="upper-row">
            <div className="stock-waste">
              <div className="pile-group"><span className="pile-caption">STOCK</span><button className="stock-slot" onClick={draw} disabled={!game.stock.length && !game.waste.length} aria-label={game.stock.length ? 'Draw from stock' : game.waste.length ? 'Recycle waste' : 'Stock empty'}>{game.stock.length ? <span className="stock-design">✦<small>OPEN<br/>SOLITAIRE</small></span> : <RotateCcw size={22} />}</button></div>
              <div className="pile-group"><span className="pile-caption">WASTE</span><div className="waste-slot"><CardFace card={game.waste.at(-1)} selected={selection?.source === 'waste'} onClick={() => { if (game.waste.length) { setSelection({ source: 'waste' }); setMessage('Select a destination column or foundation.') } }} onDoubleClick={() => sendToFoundation({ source: 'waste' })} /></div></div>
            </div>
            <div className="foundations">
              {foundationSuits.map((suit) => {
                const pile = game.foundations[suit]
                return <div className="pile-group" key={suit}><span className="pile-caption">{suit.toUpperCase()}</span><div className="foundation-wrap" onClick={() => sendToFoundation(selection)}>{pile.length ? <CardFace card={pile.at(-1)} /> : <EmptyFoundation suit={suit} />}</div></div>
              })}
            </div>
          </div>

          <div className="tableau">
            {game.tableau.map((pile, column) => (
              <div className={`tableau-column ${selection?.source === 'tableau' && selection.column === column ? 'active-column' : ''}`} key={column} onClick={() => { if (!pile.length && selection) chooseTableau(column, 0) }}>
                <span className="pile-caption"> {column + 1} </span>
                <div className="card-stack">
                  {pile.length === 0 && <div className="empty-column" aria-label={`Empty column ${column + 1}`} />}
                  {pile.map((card, index) => (
                    <div className="stacked-card" style={{ top: `${index * (card.faceUp ? 31 : 15)}px`, zIndex: index + 1 }} key={card.id}>
                      <CardFace card={card} selected={selection?.source === 'tableau' && selection.column === column && index >= selection.index} onClick={() => chooseTableau(column, index)} onDoubleClick={() => { if (index === pile.length - 1) sendToFoundation({ source: 'tableau', column, index }) }} />
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className={`message-bar ${hint ? 'hint-message' : ''}`} role="status"><span className="message-icon">{won ? <Crown size={17} /> : hint ? <Lightbulb size={17} /> : <CircleHelp size={17} />}</span><span>{won ? 'Beautifully played — you won!' : message}</span></div>
        <div className="bottom-toolbar">
          <button onClick={undo} disabled={!past.length}><Undo2 size={16} /> Undo</button>
          <button onClick={redo} disabled={!future.length}><Redo2 size={16} /> Redo</button>
          <button onClick={findHint}><Lightbulb size={16} /> Hint</button>
          <button onClick={startNew}><RotateCcw size={16} /> New deal</button>
          <button onClick={() => { void Window.ToggleFullscreen().catch(() => setMessage("Fullscreen is unavailable in this window.")) }}><Maximize2 size={16} /> Full screen</button>
        </div>
      </section>
      <footer><span>OPEN SOLITAIRE</span><span>FREE FOREVER <i>·</i> NO ADS <i>·</i> YOUR GAME, YOUR DEVICE</span><span>GPL-3.0-OR-LATER</span></footer>
    </main>
  )
}
