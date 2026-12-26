import { useCallback, useEffect, useMemo, useState } from 'react'
import { CircleHelp, Crown, Lightbulb, Maximize2, RotateCcw, Shuffle, Undo2, Redo2 } from 'lucide-react'
import { Window } from '@wailsio/runtime'
import {
  cardName, drawFromStock, getLegalMoves, isValidGameState, isWon,
  moveTableauToFoundation, moveTableauToTableau, moveWasteToFoundation,
  moveWasteToTableau, newGame, RANK_LABEL, SUIT_SYMBOL,
  type Card, type GameState, type LegalMove, type Suit,
} from '../game/solitaire'

type Selection = { source: 'waste' } | { source: 'tableau'; column: number; index: number } | null
const SAVE_KEY = 'open-solitaire-klondike-save-v1'

function readSavedGame(): GameState | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    return isValidGameState(parsed) ? parsed : null
  } catch { return null }
}

function CardFace({ card, selected, hinted = false, onClick, onDoubleClick, compact = false }: {
  card?: Card; selected?: boolean; hinted?: boolean; onClick?: () => void; onDoubleClick?: () => void; compact?: boolean
}) {
  if (!card) return <div className="card-slot" aria-label="Empty pile" />
  const red = card.suit === 'hearts' || card.suit === 'diamonds'
  if (!card.faceUp) return <button className={`playing-card card-back ${compact ? 'compact' : ''}`} onClick={onClick} aria-label="Face-down card"><span className="back-pattern">✦</span></button>
  return (
    <button
      className={`playing-card ${red ? 'red' : 'black'} ${selected ? 'selected' : ''} ${hinted ? 'hinted' : ''} ${compact ? 'compact' : ''}`}
      onClick={onClick}
      onDoubleClick={onDoubleClick}
      aria-label={cardName(card)}
      aria-pressed={selected}
    >
      <span className="corner top"><b>{RANK_LABEL(card.rank)}</b><small>{SUIT_SYMBOL[card.suit]}</small></span>
      <span className="card-center">{SUIT_SYMBOL[card.suit]}</span>
      <span className="corner bottom"><b>{RANK_LABEL(card.rank)}</b><small>{SUIT_SYMBOL[card.suit]}</small></span>
    </button>
  )
}

function EmptyFoundation({ suit }: { suit: Suit }) {
  return <button type="button" className="foundation-slot" aria-label={`${suit} suit pile`}><span>{SUIT_SYMBOL[suit]}</span></button>
}

export default function App() {
  const [game, setGame] = useState<GameState>(() => readSavedGame() ?? newGame())
  const [past, setPast] = useState<GameState[]>([])
  const [future, setFuture] = useState<GameState[]>([])
  const [selection, setSelection] = useState<Selection>(null)
  const [message, setMessage] = useState('Choose a card, then choose where to move it.')
  const [hint, setHint] = useState(false)
  const [hintMove, setHintMove] = useState<LegalMove | null>(null)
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
    setHintMove(null)
    setMessage(success)
    return true
  }, [game])

  const startNew = () => {
    setGame(newGame())
    setPast([])
    setFuture([])
    setSelection(null)
    setHint(false)
    setHintMove(null)
    setMessage('A fresh game. Good luck!')
  }

  const undo = useCallback(() => {
    if (!past.length) return
    const previous = past[past.length - 1]
    setFuture([game, ...future])
    setGame(previous)
    setPast(past.slice(0, -1))
    setSelection(null)
    setHint(false)
    setHintMove(null)
    setMessage('Move undone.')
  }, [future, game, past])

  const redo = useCallback(() => {
    if (!future.length) return
    const next = future[0]
    setPast([...past, game])
    setGame(next)
    setFuture(future.slice(1))
    setSelection(null)
    setHint(false)
    setHintMove(null)
    setMessage('Move restored.')
  }, [future, game, past])

  const draw = () => {
    setHint(false)
    setHintMove(null)
    const next = drawFromStock(game)
    if (next !== game) commit(next, game.stock.length ? 'Card drawn from the draw pile.' : 'Discard pile returned to the draw pile.')
    setSelection(null)
  }

  const chooseTableau = (column: number, index: number) => {
    setHint(false)
    setHintMove(null)
    if (selection) {
      if (selection.source === 'waste') {
        const movingCard = game.waste.at(-1)
        const success = movingCard
          ? `${cardName(movingCard)} moved to column ${column + 1}.`
          : 'Card moved to a column.'
        if (commit(moveWasteToTableau(game, column), success)) return
      } else if (selection.source === 'tableau') {
        const sourcePile = game.tableau[selection.column]
        const movingCard = sourcePile[selection.index]
        const movingCount = sourcePile.length - selection.index
        const success = movingCount === 1 && movingCard
          ? `${cardName(movingCard)} moved to column ${column + 1}.`
          : `${movingCount} cards moved from column ${selection.column + 1} to column ${column + 1}.`
        if (commit(moveTableauToTableau(game, selection.column, selection.index, column), success)) return
      }
      if (selection.source === 'tableau' && selection.column === column && selection.index === index) {
        setSelection(null)
        return
      }
    }
    const card = game.tableau[column][index]
    if (card?.faceUp) {
      setSelection({ source: 'tableau', column, index })
      setMessage('Select a destination column or suit pile.')
    } else {
      setSelection(null)
    }
  }

  const sendToFoundation = (source: Selection) => {
    if (!source) return
    if (source.source === 'tableau' && source.index !== game.tableau[source.column].length - 1) {
      setMessage('Only the top card of a column can move to a suit pile.')
      return
    }
    const movingCard = source.source === 'waste'
      ? game.waste.at(-1)
      : game.tableau[source.column].at(-1)
    const next = source.source === 'waste'
      ? moveWasteToFoundation(game)
      : moveTableauToFoundation(game, source.column)
    const success = movingCard ? `${cardName(movingCard)} moved to its suit pile.` : 'Card placed on its suit pile.'
    if (commit(next, success)) return
    setMessage('Build each suit pile upward from Ace to King.')
  }

  const hintedCardIds = useMemo(() => {
    if (!hintMove) return new Set<string>()
    if (hintMove.kind === 'tableau-to-tableau') {
      return new Set(game.tableau[hintMove.fromColumn].slice(hintMove.cardIndex).map((card) => card.id))
    }
    return new Set([hintMove.cardId])
  }, [game, hintMove])

  const findHint = () => {
    const move = getLegalMoves(game)[0] ?? null
    setHint(true)
    setHintMove(move)
    if (!move) {
      setMessage(game.stock.length ? 'No card move is available. Draw a card to continue.' : game.waste.length ? 'No card move is available. Turn over the discard pile to continue.' : 'No legal moves remain. Start a new deal to play again.')
      return
    }
    const card = [...game.waste, ...game.tableau.flat()].find((item) => item.id === move.cardId)
    if (!card) { setMessage('A legal move is available.'); return }
    const name = cardName(card)
    if (move.kind === 'waste-to-foundation') {
      const suitName = move.suit[0].toUpperCase() + move.suit.slice(1)
      setMessage(`Hint: move the ${name} from the discard pile to the ${suitName} suit pile.`)
    } else if (move.kind === 'tableau-to-foundation') {
      const suitName = move.suit[0].toUpperCase() + move.suit.slice(1)
      setMessage(`Hint: move the ${name} from column ${move.fromColumn + 1} to the ${suitName} suit pile.${move.revealsCard ? ' This will also turn over a face-down card.' : ''}`)
    } else if (move.kind === 'tableau-to-tableau') {
      setMessage(`Hint: move the ${name} and the cards beneath it from column ${move.fromColumn + 1} to column ${move.toColumn + 1}.${move.revealsCard ? ' This will also turn over a face-down card.' : ''}`)
    } else {
      setMessage(`Hint: move the ${name} from the discard pile to column ${move.toColumn + 1}.`)
    }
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
          <div className="stats"><div><span>MOVES</span><b>{game.moves}</b></div><div><span>SUIT PILES</span><b>{completed}<small> / 52</small></b></div></div>
        </div>

        <div className="tableau-board">
          <div className="upper-row">
            <div className="stock-waste">
              <div className="pile-group"><span className="pile-caption">DRAW PILE</span><button className="stock-slot" onClick={draw} disabled={!game.stock.length && !game.waste.length} aria-label={game.stock.length ? 'Draw a card' : game.waste.length ? 'Turn over discard pile' : 'Draw pile empty'}>{game.stock.length ? <span className="stock-design">✦<small>OPEN<br/>SOLITAIRE</small></span> : <RotateCcw size={22} />}</button></div>
              <div className="pile-group"><span className="pile-caption">DISCARD PILE</span><div className="waste-slot"><CardFace card={game.waste.at(-1)} selected={selection?.source === 'waste'} hinted={hintMove?.kind.startsWith('waste-') === true} onClick={() => { if (game.waste.length) { setHint(false); setHintMove(null); setSelection({ source: 'waste' }); setMessage('Select a destination column or suit pile.') } }} onDoubleClick={() => sendToFoundation({ source: 'waste' })} /></div></div>
            </div>
            <div className="foundations">
              {foundationSuits.map((suit) => {
                const pile = game.foundations[suit]
                return <div className="pile-group" key={suit}><span className="pile-caption">{suit.toUpperCase()}</span><div className={`foundation-wrap ${hintMove && (hintMove.kind === 'waste-to-foundation' || hintMove.kind === 'tableau-to-foundation') && hintMove.suit === suit ? 'hint-target' : ''}`} onClick={() => sendToFoundation(selection)}>{pile.length ? <CardFace card={pile.at(-1)} /> : <EmptyFoundation suit={suit} />}</div></div>
              })}
            </div>
          </div>

          <div className="tableau">
            {game.tableau.map((pile, column) => (
              <div className={`tableau-column ${selection?.source === 'tableau' && selection.column === column ? 'active-column' : ''} ${hintMove && 'toColumn' in hintMove && hintMove.toColumn === column ? 'hint-target' : ''}`} key={column} onClick={() => { if (!pile.length && selection) chooseTableau(column, 0) }}>
                <span className="pile-caption">COLUMN {column + 1}</span>
                <div className="card-stack">
                  {pile.length === 0 && <button type="button" className="empty-column" aria-label={`Empty column ${column + 1}`} />}
                  {pile.map((card, index) => (
                    <div className="stacked-card" style={{ top: `${pile.slice(0, index).reduce((offset, previous) => offset + (previous.faceUp ? 31 : 15), 0)}px`, zIndex: index + 1 }} key={card.id}>
                      <CardFace card={card} hinted={hintedCardIds.has(card.id)} selected={selection?.source === 'tableau' && selection.column === column && index >= selection.index} onClick={() => chooseTableau(column, index)} onDoubleClick={() => { if (index === pile.length - 1) sendToFoundation({ source: 'tableau', column, index }) }} />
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
