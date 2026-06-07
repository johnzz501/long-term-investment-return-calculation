import type { VercelRequest, VercelResponse } from '@vercel/node'
import { getTaiwanInflation } from '../../server/data.js'

export default async function handler(_req: VercelRequest, res: VercelResponse) {
  res.status(200).json(await getTaiwanInflation())
}
