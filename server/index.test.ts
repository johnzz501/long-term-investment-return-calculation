import request from 'supertest'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createServer } from './index'

const app = createServer()

afterEach(() => {
  vi.restoreAllMocks()
})

describe('api', () => {
  it('parses VOO history from Yahoo chart data', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        json: async () => ({
          chart: {
            result: [
              {
                meta: { currency: 'USD' },
                timestamp: [1_609_459_200, 1_640_995_200],
                indicators: { adjclose: [{ adjclose: [100, 120] }] },
              },
            ],
          },
        }),
      })),
    )

    const response = await request(app).get('/api/history?market=US&symbol=VOO').expect(200)

    expect(response.body.symbol).toBe('VOO')
    expect(response.body.resolvedSymbol).toBe('VOO')
    expect(response.body.currency).toBe('USD')
    expect(response.body.annualizedReturn).toBeGreaterThan(0.19)
  })

  it('resolves Taiwan symbols before fetching Yahoo chart data', async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => ({
        chart: {
          result: [
            {
              meta: { currency: 'TWD' },
              timestamp: [1_609_459_200, 1_640_995_200],
              indicators: { adjclose: [{ adjclose: [100, 110] }] },
            },
          ],
        },
      }),
    }))
    vi.stubGlobal('fetch', fetchMock)

    const response = await request(app).get('/api/history?market=TW&symbol=0050').expect(200)

    expect(response.body.resolvedSymbol).toBe('0050.TW')
    const calledUrl = (fetchMock.mock.calls as unknown[][])[0]?.[0]
    expect(String(calledUrl)).toContain('0050.TW')
  })

  it('returns an error for invalid symbols without usable data', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        json: async () => ({ chart: { result: [{ timestamp: [], indicators: {} }] } }),
      })),
    )

    const response = await request(app).get('/api/history?market=US&symbol=NOPE').expect(422)
    expect(response.body.error).toContain('無可用價格資料')
  })

  it('falls back when CPI API cannot be parsed', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: false,
        json: async () => ({}),
      })),
    )

    const response = await request(app).get('/api/inflation/tw').expect(200)
    expect(response.body.annualInflationRate).toBe(0.02)
    expect(response.body.warning).toContain('備援值')
  })
})
