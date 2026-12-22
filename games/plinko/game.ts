export const game = { id: 'plinko', title: 'Plinko', route: '/plinko' }

export interface Drop {
  /** One bounce per row: true is right. */
  path: boolean[]
  won: number
}

/** What the page needs from the server. Throw an Error with a readable message to refuse. */
export interface PlinkoApi {
  /** `id` is made up by the page. If the same one comes twice, return the same drop and don't charge again. */
  drop(id: string, bet: number): Promise<Drop>
}
