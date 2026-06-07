import type { VercelRequest, VercelResponse } from '@vercel/node'
import { getHistory } from '../server/data.js'
import type { Market } from '../src/types.js'

export default async function handler(req: VercelRequest, res: VercelResponse) {
  try {
    const market = String(req.query.market ?? 'US').toUpperCase() as Market
    const symbol = String(req.query.symbol ?? '')

    if (market !== 'US' && market !== 'TW') {
      res.status(400).json({ error: 'market must be US or TW' })
      return
    }

    res.status(200).json(await getHistory(market, symbol))
  } catch (error) {
    res.status(422).json({
      error: error instanceof Error ? error.message : '無法取得歷史報酬率',
    })
  }
}
