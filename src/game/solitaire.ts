export type Suit = 'clubs' | 'diamonds' | 'hearts' | 'spades'
export type PileName = 'tableau' | 'waste' | 'foundation'
export type Card = {
  id: string
  suit: Suit
  rank: number
  faceUp: boolean
}
export type GameState = {
  stock: Card[]
  waste: Card[]
  tableau: Card[][]
  foundations: Record<Suit, Card[]>
  moves: number
}

export type LegalMove =
  | { kind: 'waste-to-tableau'; cardId: string; toColumn: number }
  | { kind: 'waste-to-foundation'; cardId: string; suit: Suit }
  | { kind: 'tableau-to-tableau'; cardId: string; fromColumn: number; cardIndex: number; toColumn: number; revealsCard: boolean }
  | { kind: 'tableau-to-foundation'; cardId: string; fromColumn: number; suit: Suit; revealsCard: boolean }

export const SUITS: Suit[] = ['clubs', 'diamonds', 'hearts', 'spades']
export const SUIT_SYMBOL: Record<Suit, string> = {
  clubs: '♣', diamonds: '♦', hearts: '♥', spades: '♠',
}
export const RANK_LABEL = (rank: number) =>
  rank === 1 ? 'A' : rank === 11 ? 'J' : rank === 12 ? 'Q' : rank === 13 ? 'K' : String(rank)

export function cardName(card: Card): string {
  return `${card.rank === 1 ? 'Ace' : card.rank === 11 ? 'Jack' : card.rank === 12 ? 'Queen' : card.rank === 13 ? 'King' : card.rank} of ${card.suit[0].toUpperCase()}${card.suit.slice(1)}`
}

export function createDeck(): Card[] {
  return SUITS.flatMap((suit) =>
    Array.from({ length: 13 }, (_, index) => ({
      id: `${suit}-${index + 1}`,
      suit,
      rank: index + 1,
      faceUp: false,
    })),
  )
}

export function shuffle<T>(items: T[], random: () => number = Math.random): T[] {
  const result = [...items]
  for (let i = result.length - 1; i > 0; i--) {
    const value = random()
    const j = Math.min(i, Math.max(0, Math.floor((Number.isFinite(value) ? value : 0) * (i + 1))))
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}

export function newGame(random: () => number = Math.random): GameState {
  const deck = shuffle(createDeck(), random)
  const tableau = Array.from({ length: 7 }, (_, column) =>
    deck.slice(column * (column + 1) / 2, (column + 1) * (column + 2) / 2)
      .map((card, index, pile) => ({ ...card, faceUp: index === pile.length - 1 })),
  )
  return {
    stock: deck.slice(28),
    waste: [],
    tableau,
    foundations: { clubs: [], diamonds: [], hearts: [], spades: [] },
    moves: 0,
  }
}

export function isRed(card: Card): boolean {
  return card.suit === 'hearts' || card.suit === 'diamonds'
}

export function canPlaceOnTableau(moving: Card, target: Card | undefined): boolean {
  if (!moving.faceUp) return false
  if (!target) return moving.rank === 13
  return target.faceUp && isRed(moving) !== isRed(target) && moving.rank === target.rank - 1
}

export function canPlaceOnFoundation(card: Card, pile: Card[]): boolean {
  if (!card.faceUp) return false
  if (pile.length === 0) return card.rank === 1
  const top = pile[pile.length - 1]
  return top.suit === card.suit && card.rank === top.rank + 1
}

/** Return true only when every card is face-up and the sequence follows Klondike order. */
function isFaceUpSequence(cards: Card[]): boolean {
  if (cards.length === 0) return false
  for (let index = 0; index < cards.length; index++) {
    const current = cards[index]
    if (!current?.faceUp) return false
    if (index > 0 && !canPlaceOnTableau(current, cards[index - 1])) return false
  }
  return true
}

/** Validate the complete 52-card position before trusting a saved or external state. */
export function isValidGameState(value: unknown): value is GameState {
  if (!value || typeof value !== 'object') return false
  const state = value as Partial<GameState>
  if (!Array.isArray(state.stock) || !Array.isArray(state.waste) ||
      !Array.isArray(state.tableau) || state.tableau.length !== 7 ||
      !state.foundations || typeof state.foundations !== 'object' ||
      !Number.isSafeInteger(state.moves) || (state.moves ?? -1) < 0) return false
  // for...of visits sparse-array holes as undefined; every() would skip them.
  for (const column of state.tableau) {
    if (!Array.isArray(column)) return false
  }
  const piles: Array<{ cards: unknown; face: 'down' | 'up' | 'mixed' }> = [
    { cards: state.stock, face: 'down' },
    { cards: state.waste, face: 'up' },
    ...state.tableau.map((cards) => ({ cards, face: 'mixed' as const })),
    ...SUITS.map((suit) => ({ cards: state.foundations?.[suit], face: 'up' as const })),
  ]
  const seen = new Set<string>()
  for (const pile of piles) {
    if (!Array.isArray(pile.cards)) return false
    let faceUpSeen = false
    for (let index = 0; index < pile.cards.length; index++) {
      const item = pile.cards[index]
      if (!item || typeof item !== 'object') return false
      const card = item as Card
      if (!SUITS.includes(card.suit) || !Number.isInteger(card.rank) ||
          card.rank < 1 || card.rank > 13 ||
          card.id !== `${card.suit}-${card.rank}` ||
          typeof card.faceUp !== 'boolean' || seen.has(card.id)) return false
      if (pile.face === 'down' && card.faceUp) return false
      if (pile.face === 'up' && !card.faceUp) return false
      if (pile.face === 'mixed') {
        if (card.faceUp) {
          const previous = pile.cards[index - 1] as Card | undefined
          if (previous?.faceUp && !canPlaceOnTableau(card, previous)) return false
          faceUpSeen = true
        } else if (faceUpSeen) return false
      }
      seen.add(card.id)
    }
    // A non-empty Klondike column must always expose at least one card.
    if (pile.face === 'mixed' && pile.cards.length > 0 && !faceUpSeen) return false
  }
  if (seen.size !== 52) return false
  for (const suit of SUITS) {
    const pile = state.foundations[suit]!
    if (pile.some((card, index) => card.suit !== suit || card.rank !== index + 1)) return false
  }
  return true
}

export function drawFromStock(state: GameState): GameState {
  if (state.stock.length === 0 && state.waste.length === 0) return state
  if (state.stock.length === 0) {
    return {
      ...state,
      stock: [...state.waste].reverse().map((card) => ({ ...card, faceUp: false })),
      waste: [],
      moves: state.moves + 1,
    }
  }
  const card = state.stock[state.stock.length - 1]
  return {
    ...state,
    stock: state.stock.slice(0, -1),
    waste: [...state.waste, { ...card, faceUp: true }],
    moves: state.moves + 1,
  }
}

export function moveWasteToTableau(state: GameState, column: number): GameState {
  if (!Number.isInteger(column) || column < 0 || column >= state.tableau.length) return state
  const card = state.waste[state.waste.length - 1]
  if (!card || !canPlaceOnTableau(card, state.tableau[column].at(-1))) return state
  const tableau = state.tableau.map((pile, index) =>
    index === column ? [...pile, card] : pile,
  )
  return { ...state, tableau, waste: state.waste.slice(0, -1), moves: state.moves + 1 }
}

export function moveTableauToTableau(
  state: GameState, from: number, cardIndex: number, to: number,
): GameState {
  if (![from, cardIndex, to].every(Number.isInteger) ||
      from < 0 || from >= state.tableau.length || to < 0 || to >= state.tableau.length ||
      cardIndex < 0 || from === to) return state
  const source = state.tableau[from]
  const moving = source[cardIndex]
  if (!moving || !isFaceUpSequence(source.slice(cardIndex))) return state
  if (!canPlaceOnTableau(moving, state.tableau[to].at(-1))) return state

  const tableau = state.tableau.map((pile) => [...pile])
  tableau[from] = source.slice(0, cardIndex)
  tableau[to] = [...tableau[to], ...source.slice(cardIndex)]
  const exposed = tableau[from].at(-1)
  if (exposed && !exposed.faceUp) tableau[from][tableau[from].length - 1] = { ...exposed, faceUp: true }
  return { ...state, tableau, moves: state.moves + 1 }
}

export function moveWasteToFoundation(state: GameState): GameState {
  const card = state.waste.at(-1)
  if (!card || !canPlaceOnFoundation(card, state.foundations[card.suit])) return state
  return {
    ...state,
    waste: state.waste.slice(0, -1),
    foundations: { ...state.foundations, [card.suit]: [...state.foundations[card.suit], card] },
    moves: state.moves + 1,
  }
}

export function moveTableauToFoundation(state: GameState, column: number): GameState {
  if (!Number.isInteger(column) || column < 0 || column >= state.tableau.length) return state
  const pile = state.tableau[column]
  const card = pile.at(-1)
  if (!card || !canPlaceOnFoundation(card, state.foundations[card.suit])) return state
  const tableau = state.tableau.map((cards, index) => index === column ? cards.slice(0, -1) : cards)
  const exposed = tableau[column].at(-1)
  if (exposed && !exposed.faceUp) tableau[column][tableau[column].length - 1] = { ...exposed, faceUp: true }
  return {
    ...state,
    tableau,
    foundations: { ...state.foundations, [card.suit]: [...state.foundations[card.suit], card] },
    moves: state.moves + 1,
  }
}

/** Enumerate legal card moves using exactly the same rules as the move functions. */
export function getLegalMoves(state: GameState): LegalMove[] {
  const moves: LegalMove[] = []
  const waste = state.waste.at(-1)
  if (waste) {
    if (canPlaceOnFoundation(waste, state.foundations[waste.suit]))
      moves.push({ kind: 'waste-to-foundation', cardId: waste.id, suit: waste.suit })
    state.tableau.forEach((pile, toColumn) => {
      if (canPlaceOnTableau(waste, pile.at(-1)))
        moves.push({ kind: 'waste-to-tableau', cardId: waste.id, toColumn })
    })
  }
  state.tableau.forEach((source, fromColumn) => {
    source.forEach((card, cardIndex) => {
      if (!card.faceUp || !isFaceUpSequence(source.slice(cardIndex))) return
      const revealsCard = cardIndex > 0 && !source[cardIndex - 1].faceUp
      if (cardIndex === source.length - 1 && canPlaceOnFoundation(card, state.foundations[card.suit]))
        moves.push({ kind: 'tableau-to-foundation', cardId: card.id, fromColumn, suit: card.suit, revealsCard })
      state.tableau.forEach((target, toColumn) => {
        if (toColumn !== fromColumn && canPlaceOnTableau(card, target.at(-1)))
          moves.push({ kind: 'tableau-to-tableau', cardId: card.id, fromColumn, cardIndex, toColumn, revealsCard })
      })
    })
  })
  // Prefer moves that uncover hidden cards, then foundation progress, then other moves.
  return moves.sort((a, b) => {
    const reveal = Number('revealsCard' in b && b.revealsCard) - Number('revealsCard' in a && a.revealsCard)
    if (reveal) return reveal
    const foundation = Number(b.kind.endsWith('foundation')) - Number(a.kind.endsWith('foundation'))
    return foundation
  })
}

export function isWon(state: GameState): boolean {
  return SUITS.every((suit) => state.foundations[suit].length === 13)
}
