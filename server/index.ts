import cors from 'cors'
import express from 'express'
import { getHistory, getTaiwanInflation } from './data'
import type { Market } from '../src/types'

export function createServer() {
  const app = express()
  app.use(cors())

  app.get('/api/history', async (req, res) => {
    try {
      const market = String(req.query.market ?? 'US').toUpperCase() as Market
      const symbol = String(req.query.symbol ?? '')
      if (market !== 'US' && market !== 'TW') {
        res.status(400).json({ error: 'market must be US or TW' })
        return
      }

      res.json(await getHistory(market, symbol))
    } catch (error) {
      res.status(422).json({
        error: error instanceof Error ? error.message : '無法取得歷史報酬率',
      })
    }
  })

  app.get('/api/inflation/tw', async (_req, res) => {
    res.json(await getTaiwanInflation())
  })

  return app
}

const isDirectRun = process.argv[1]?.endsWith('/server/index.ts')

if (isDirectRun) {
  const port = Number(process.env.PORT ?? 4174)
  createServer().listen(port, () => {
    console.log(`API server listening on http://localhost:${port}`)
  })
}
