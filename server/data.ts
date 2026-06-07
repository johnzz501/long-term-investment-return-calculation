import type { HistoryResponse, InflationResponse, Market } from '../src/types.js'
import { calculateCagr, FALLBACK_TW_INFLATION, resolveSymbol } from '../src/lib/projection.js'

const YAHOO_CHART_ENDPOINT = 'https://query1.finance.yahoo.com/v8/finance/chart'
const CPI_DATASET_SOURCE = 'https://data.gov.tw/en/datasets/6019'

interface YahooChartResponse {
  chart?: {
    result?: Array<{
      meta?: { currency?: string }
      timestamp?: number[]
      indicators?: {
        adjclose?: Array<{ adjclose?: Array<number | null> }>
        quote?: Array<{ close?: Array<number | null> }>
      }
    }>
    error?: { description?: string }
  }
}

export async function getHistory(market: Market, symbol: string): Promise<HistoryResponse> {
  const resolvedSymbol = resolveSymbol(market, symbol)
  if (!resolvedSymbol) {
    throw new Error('請輸入標的代號')
  }

  const now = Math.floor(Date.now() / 1000)
  const tenYearsAgo = now - 60 * 60 * 24 * 365.25 * 10
  const url = `${YAHOO_CHART_ENDPOINT}/${encodeURIComponent(resolvedSymbol)}?period1=${Math.floor(
    tenYearsAgo,
  )}&period2=${now}&interval=1mo&events=history`
  const response = await fetch(url)
  if (!response.ok) {
    throw new Error(`Yahoo Finance 回應失敗：${response.status}`)
  }

  const payload = (await response.json()) as YahooChartResponse
  const result = payload.chart?.result?.[0]
  const timestamps = result?.timestamp ?? []
  const adjusted = result?.indicators?.adjclose?.[0]?.adjclose ?? result?.indicators?.quote?.[0]?.close

  if (!adjusted || timestamps.length === 0) {
    throw new Error(payload.chart?.error?.description ?? 'Yahoo Finance 無可用價格資料')
  }

  const points = timestamps
    .map((timestamp, index) => ({
      date: new Date(timestamp * 1000).toISOString().slice(0, 10),
      adjustedClose: adjusted[index],
    }))
    .filter((point): point is { date: string; adjustedClose: number } => Number.isFinite(point.adjustedClose))

  if (points.length < 2) {
    throw new Error('歷史價格資料不足，無法計算 CAGR')
  }

  const first = points[0]
  const last = points[points.length - 1]
  const years =
    (new Date(last.date).getTime() - new Date(first.date).getTime()) / (1000 * 60 * 60 * 24 * 365.25)

  return {
    symbol: symbol.toUpperCase(),
    resolvedSymbol,
    currency: result?.meta?.currency ?? (market === 'US' ? 'USD' : 'TWD'),
    startDate: first.date,
    endDate: last.date,
    annualizedReturn: calculateCagr(first.adjustedClose, last.adjustedClose, years),
    points,
    source: 'Yahoo Finance chart endpoint',
  }
}

function extractCpiRate(rows: unknown[]): { rate?: number; period?: string } {
  const normalized = rows
    .map((row) => {
      if (!row || typeof row !== 'object') return undefined
      const record = row as Record<string, unknown>
      const name = Object.values(record).join(' ')
      const rateValue = Object.entries(record).find(([key]) => key.includes('年增率'))?.[1]
      const periodValue = Object.entries(record).find(([key]) => key.includes('時間') || key.includes('年月'))?.[1]
      const value = Number.parseFloat(String(rateValue ?? record.value ?? record.Value))

      return {
        name,
        rate: Number.isFinite(value) ? value / 100 : undefined,
        period: String(periodValue ?? record.period ?? record.Period ?? ''),
      }
    })
    .filter((row): row is { name: string; rate: number; period: string } => Boolean(row?.rate))

  const totalIndexRows = normalized.filter((row) => row.name.includes('總指數'))
  const chosen = totalIndexRows[totalIndexRows.length - 1] ?? normalized[normalized.length - 1]
  return { rate: chosen?.rate, period: chosen?.period }
}

export async function getTaiwanInflation(): Promise<InflationResponse> {
  const candidateUrls = [
    'https://data.gov.tw/api/v2/rest/dataset/6019',
    'https://data.gov.tw/api/front/dataset/6019',
  ]

  for (const url of candidateUrls) {
    try {
      const response = await fetch(url)
      if (!response.ok) continue
      const payload = (await response.json()) as {
        result?: { records?: unknown[] }
        records?: unknown[]
      }
      const rows = Array.isArray(payload)
        ? payload
        : Array.isArray(payload?.result?.records)
          ? payload.result.records
          : Array.isArray(payload?.records)
            ? payload.records
            : []
      const extracted = extractCpiRate(rows)

      if (typeof extracted.rate === 'number') {
        return {
          annualInflationRate: extracted.rate,
          basis: '台灣 CPI 總指數年增率',
          latestPeriod: extracted.period,
          source: CPI_DATASET_SOURCE,
        }
      }
    } catch {
      // Try the next known government data URL before falling back.
    }
  }

  return {
    annualInflationRate: FALLBACK_TW_INFLATION,
    basis: '備援值，可於進階假設調整',
    source: CPI_DATASET_SOURCE,
    warning: '暫時無法解析政府 CPI 開放資料，已使用 2.00% 備援值。',
  }
}
