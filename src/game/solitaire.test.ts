import { describe, expect, it } from 'vitest'
import {
  canPlaceOnFoundation, canPlaceOnTableau, createDeck, drawFromStock,
  getLegalMoves, isValidGameState, isWon, moveTableauToFoundation, moveTableauToTableau,
  moveWasteToFoundation, moveWasteToTableau, newGame, type Card, type GameState,
} from './solitaire'

const card = (suit: Card['suit'], rank: number, faceUp = true): Card => ({
  id: `${suit}-${rank}`, suit, rank, faceUp,
})

const emptyFoundations = (): GameState['foundations'] => ({
  clubs: [], diamonds: [], hearts: [], spades: [],
})

describe('Klondike rules', () => {
  it('creates a standard 52-card deck', () => {
    expect(createDeck()).toHaveLength(52)
    expect(new Set(createDeck().map((item) => item.id)).size).toBe(52)
  })

  it('deals seven columns with 28 cards and 24 in stock', () => {
    const game = newGame(() => 0.5)
    expect(game.tableau.map((pile) => pile.length)).toEqual([1, 2, 3, 4, 5, 6, 7])
    expect(game.tableau.flat()).toHaveLength(28)
    expect(game.stock).toHaveLength(24)
    expect(game.tableau.every((pile) => pile.at(-1)?.faceUp)).toBe(true)
    expect(game.tableau.flat().filter((item) => !item.faceUp)).toHaveLength(21)
  })

  it('only stacks descending alternating colors and starts empty columns with kings', () => {
    expect(canPlaceOnTableau(card('hearts', 8), card('clubs', 9))).toBe(true)
    expect(canPlaceOnTableau(card('clubs', 8), card('spades', 9))).toBe(false)
    expect(canPlaceOnTableau(card('hearts', 8), card('clubs', 7))).toBe(false)
    expect(canPlaceOnTableau(card('spades', 13), undefined)).toBe(true)
    expect(canPlaceOnTableau(card('spades', 12), undefined)).toBe(false)
    expect(canPlaceOnTableau(card('spades', 13, false), undefined)).toBe(false)
  })

  it('builds foundations upward by suit, starting with aces', () => {
    expect(canPlaceOnFoundation(card('hearts', 1), [])).toBe(true)
    expect(canPlaceOnFoundation(card('hearts', 2), [])).toBe(false)
    expect(canPlaceOnFoundation(card('hearts', 2), [card('hearts', 1)])).toBe(true)
    expect(canPlaceOnFoundation(card('clubs', 2), [card('hearts', 1)])).toBe(false)
    expect(canPlaceOnFoundation(card('hearts', 1, false), [])).toBe(false)
  })

  it('draws from stock and recycles waste in draw order', () => {
    const game = newGame(() => 0.5)
    const first = drawFromStock(game)
    expect(first.stock).toHaveLength(23)
    expect(first.waste).toHaveLength(1)
    const second = drawFromStock({ ...first, stock: [], waste: first.waste })
    expect(second.stock).toHaveLength(1)
    expect(second.waste).toHaveLength(0)
    expect(second.stock[0].faceUp).toBe(false)
  })

  it('moves a valid face-up sequence and turns over the exposed card', () => {
    const state: GameState = {
      stock: [], waste: [],
      tableau: [
        [card('spades', 12, false), card('clubs', 11), card('hearts', 10)],
        [card('hearts', 12)],
        [], [], [], [], [],
      ],
      foundations: emptyFoundations(),
      moves: 0,
    }
    const next = moveTableauToTableau(state, 0, 1, 1)
    expect(next.tableau[1].map((item) => item.rank)).toEqual([12, 11, 10])
    expect(next.tableau[0]).toHaveLength(1)
    expect(next.tableau[0][0].faceUp).toBe(true)
    expect(next.moves).toBe(1)
  })

  it('moves a waste card to its matching suit pile and counts the move', () => {
    const ace = card('hearts', 1)
    const state: GameState = {
      stock: [], waste: [ace], tableau: [[], [], [], [], [], [], []],
      foundations: emptyFoundations(), moves: 4,
    }
    const next = moveWasteToFoundation(state)
    expect(next.waste).toHaveLength(0)
    expect(next.foundations.hearts).toEqual([ace])
    expect(next.moves).toBe(5)
  })

  it('moves a column top card to its suit pile and turns over the card below', () => {
    const state: GameState = {
      stock: [], waste: [],
      tableau: [[card('clubs', 2, false), card('clubs', 1)], [], [], [], [], [], []],
      foundations: emptyFoundations(), moves: 0,
    }
    const next = moveTableauToFoundation(state, 0)
    expect(next.foundations.clubs.map((item) => item.rank)).toEqual([1])
    expect(next.tableau[0]).toHaveLength(1)
    expect(next.tableau[0][0].faceUp).toBe(true)
    expect(next.moves).toBe(1)
  })

  it('rejects invalid waste destinations without losing the card', () => {
    const game = newGame(() => 0.5)
    const king = card('spades', 13)
    const state = { ...game, waste: [king] }
    expect(moveWasteToTableau(state, -1)).toBe(state)
    expect(moveWasteToTableau(state, 7)).toBe(state)
    expect(moveWasteToTableau(state, 1.5)).toBe(state)
  })

  it('rejects invalid tableau indices without changing the state', () => {
    const game = newGame(() => 0.5)
    expect(moveTableauToTableau(game, -1, 0, 1)).toBe(game)
    expect(moveTableauToTableau(game, 0, -1, 1)).toBe(game)
    expect(moveTableauToTableau(game, 0, 0, 7)).toBe(game)
    expect(moveTableauToTableau(game, 0, 0, 0)).toBe(game)
  })

  it('finds tableau-to-tableau moves, including moves that reveal hidden cards', () => {
    const state: GameState = {
      stock: [], waste: [],
      tableau: [
        [card('spades', 12, false), card('clubs', 11)],
        [card('hearts', 12)],
        [], [], [], [], [],
      ],
      foundations: emptyFoundations(),
      moves: 0,
    }
    expect(getLegalMoves(state)).toContainEqual({
      kind: 'tableau-to-tableau', cardId: 'clubs-11',
      fromColumn: 0, cardIndex: 1, toColumn: 1, revealsCard: true,
    })
  })

  it('validates complete saved games and rejects missing or duplicate cards', () => {
    const game = newGame(() => 0.5)
    expect(isValidGameState(game)).toBe(true)
    expect(isValidGameState({ ...game, foundations: undefined })).toBe(false)
    const duplicate = { ...game, stock: [...game.stock, game.tableau[0][0]] }
    expect(isValidGameState(duplicate)).toBe(false)
    expect(isValidGameState({ ...game, moves: -1 })).toBe(false)
  })

  it('rejects non-empty tableau columns with no face-up card', () => {
    const game = newGame(() => 0.5)
    const tableau = game.tableau.map((pile, index) =>
      index === 0 ? pile.map((item) => ({ ...item, faceUp: false })) : pile,
    )
    expect(isValidGameState({ ...game, tableau })).toBe(false)
  })

  it('rejects malformed face-up sequences for moves and hints', () => {
    const state: GameState = {
      stock: [], waste: [],
      tableau: [
        [card('clubs', 10), card('spades', 9)],
        [card('hearts', 11)],
        [], [], [], [], [],
      ],
      foundations: emptyFoundations(),
      moves: 0,
    }
    expect(moveTableauToTableau(state, 0, 0, 1)).toBe(state)
    expect(getLegalMoves(state)).not.toContainEqual(expect.objectContaining({
      kind: 'tableau-to-tableau', fromColumn: 0, cardIndex: 0, toColumn: 1,
    }))
  })

  it('rejects saved tableau columns with an illegal face-up sequence', () => {
    const game = newGame(() => 0.5)
    const top = game.tableau[0][0]
    const invalidCard = game.stock.find((item) => !canPlaceOnTableau({ ...item, faceUp: true }, top))!
    const invalid = {
      ...game,
      stock: game.stock.filter((item) => item.id !== invalidCard.id),
      tableau: [[top, { ...invalidCard, faceUp: true }], ...game.tableau.slice(1)],
    }
    expect(isValidGameState(invalid)).toBe(false)
  })

  it('rejects sparse saved-game arrays instead of throwing or accepting them', () => {
    const game = newGame(() => 0.5)
    const sparseTableau = [...game.tableau]
    delete sparseTableau[3]
    expect(isValidGameState({ ...game, tableau: sparseTableau })).toBe(false)

    const sparseColumn = [...game.tableau[0]]
    delete sparseColumn[0]
    const tableau = [...game.tableau]
    tableau[0] = sparseColumn
    expect(isValidGameState({ ...game, tableau })).toBe(false)
  })

  it('recognizes a completed game only when all foundations are full', () => {
    const state = newGame(() => 0.5)
    expect(isWon(state)).toBe(false)
    const won = {
      ...state,
      foundations: {
        clubs: Array.from({ length: 13 }, (_, i) => card('clubs', i + 1)),
        diamonds: Array.from({ length: 13 }, (_, i) => card('diamonds', i + 1)),
        hearts: Array.from({ length: 13 }, (_, i) => card('hearts', i + 1)),
        spades: Array.from({ length: 13 }, (_, i) => card('spades', i + 1)),
      },
    }
    expect(isWon(won)).toBe(true)
  })
})
