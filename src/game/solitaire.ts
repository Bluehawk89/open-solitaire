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

export const SUITS: Suit[] = ['clubs', 'diamonds', 'hearts', 'spades']
export const SUIT_SYMBOL: Record<Suit, string> = {
  clubs: '♣', diamonds: '♦', hearts: '♥', spades: '♠',
}
export const RANK_LABEL = (rank: number) =>
  rank === 1 ? 'A' : rank === 11 ? 'J' : rank === 12 ? 'Q' : rank === 13 ? 'K' : String(rank)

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
    const j = Math.floor(random() * (i + 1))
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
  const dealt = 28
  return {
    stock: deck.slice(dealt),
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
  if (!target) return moving.rank === 13
  return target.faceUp && isRed(moving) !== isRed(target) && moving.rank === target.rank - 1
}

export function canPlaceOnFoundation(card: Card, pile: Card[]): boolean {
  if (pile.length === 0) return card.rank === 1
  const top = pile[pile.length - 1]
  return top.suit === card.suit && card.rank === top.rank + 1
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
  const card = state.waste[state.waste.length - 1]
  if (!card || !canPlaceOnTableau(card, state.tableau[column]?.at(-1))) return state
  const tableau = state.tableau.map((pile, index) =>
    index === column ? [...pile, card] : pile,
  )
  return { ...state, tableau, waste: state.waste.slice(0, -1), moves: state.moves + 1 }
}

export function moveTableauToTableau(
  state: GameState, from: number, cardIndex: number, to: number,
): GameState {
  if (from === to || !state.tableau[from] || !state.tableau[to]) return state
  const source = state.tableau[from]
  const moving = source[cardIndex]
  if (!moving?.faceUp || !source.slice(cardIndex).every((card) => card.faceUp)) return state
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
  const pile = state.tableau[column]
  const card = pile?.at(-1)
  if (!pile || !card?.faceUp || !canPlaceOnFoundation(card, state.foundations[card.suit])) return state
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

export function isWon(state: GameState): boolean {
  return SUITS.every((suit) => state.foundations[suit].length === 13)
}
