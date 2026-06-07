import { describe, expect, it } from 'vitest'
import {
  calculateCagr,
  defaultAssumptions,
  projectInvestment,
  resolveSymbol,
} from './projection'
import type { AdvancedAssumptions, InvestmentInput } from '../types'

const baseInput: InvestmentInput = {
  market: 'TW',
  symbol: '0050',
  assetType: 'ETF',
  initialAmount: 120000,
  monthlyContribution: 10000,
  years: 2,
  contributionMode: 'monthly',
}

const noCost: AdvancedAssumptions = {
  dividendYield: 0,
  reinvestDividends: true,
  expenseRatio: 0,
  buyFeeRate: 0,
  sellFeeRate: 0,
  transactionTaxRate: 0,
  dividendTaxRate: 0,
  fxBuyRate: 1,
  fxSellRate: 1,
}

describe('projection model', () => {
  it('calculates CAGR', () => {
    expect(calculateCagr(100, 121, 2)).toBeCloseTo(0.1, 6)
  })

  it('resolves Taiwan symbols with .TW suffix', () => {
    expect(resolveSymbol('TW', '0050')).toBe('0050.TW')
    expect(resolveSymbol('US', 'voo')).toBe('VOO')
  })

  it('projects lump sum investing', () => {
    const points = projectInvestment(
      { ...baseInput, contributionMode: 'lumpSum', monthlyContribution: 0, years: 1 },
      noCost,
      0.1,
      0,
    )

    expect(points[0].principal).toBe(120000)
    expect(points[0].netValue).toBeCloseTo(132000, 0)
  })

  it('projects monthly contribution principal', () => {
    const points = projectInvestment(baseInput, noCost, 0, 0)
    expect(points[1].principal).toBe(360000)
    expect(points[1].netValue).toBe(360000)
  })

  it('applies reinvested dividends and dividend tax', () => {
    const points = projectInvestment(
      { ...baseInput, contributionMode: 'lumpSum', monthlyContribution: 0, years: 1 },
      { ...noCost, dividendYield: 0.1, dividendTaxRate: 0.3 },
      0,
      0,
    )

    expect(points[0].taxesPaid).toBeCloseTo(3600, 0)
    expect(points[0].dividendsReinvested).toBeCloseTo(8400, 0)
    expect(points[0].netValue).toBeCloseTo(128400, 0)
  })

  it('keeps dividends as cash when reinvestment is off', () => {
    const points = projectInvestment(
      { ...baseInput, contributionMode: 'lumpSum', monthlyContribution: 0, years: 1 },
      { ...noCost, dividendYield: 0.1, reinvestDividends: false },
      0,
      0,
    )

    expect(points[0].dividendsCash).toBeCloseTo(12000, 0)
    expect(points[0].dividendsReinvested).toBe(0)
    expect(points[0].netValue).toBeCloseTo(132000, 0)
  })

  it('applies buy fee, sell fee, transaction tax, and expense ratio', () => {
    const points = projectInvestment(
      { ...baseInput, contributionMode: 'lumpSum', monthlyContribution: 0, years: 1 },
      {
        ...noCost,
        buyFeeRate: 0.01,
        sellFeeRate: 0.02,
        transactionTaxRate: 0.03,
        expenseRatio: 0.01,
      },
      0.1,
      0,
    )

    expect(points[0].feesPaid).toBeGreaterThan(1200)
    expect(points[0].taxesPaid).toBeGreaterThan(0)
    expect(points[0].netValue).toBeLessThan(120000 * 1.1)
  })

  it('converts US investment with buy and sell FX rates', () => {
    const points = projectInvestment(
      { ...baseInput, market: 'US', contributionMode: 'lumpSum', monthlyContribution: 0, years: 1 },
      { ...noCost, fxBuyRate: 30, fxSellRate: 33 },
      0,
      0,
    )

    expect(points[0].principal).toBe(120000)
    expect(points[0].netValue).toBeCloseTo(132000, 0)
  })

  it('discounts real purchasing power by inflation', () => {
    const points = projectInvestment(
      { ...baseInput, contributionMode: 'lumpSum', monthlyContribution: 0, years: 1 },
      noCost,
      0,
      0.1,
    )

    expect(points[0].realPurchasingPower).toBeCloseTo(120000 / 1.1, 0)
  })

  it('switches default Taiwan ETF and stock transaction tax', () => {
    expect(defaultAssumptions('TW', 'ETF').transactionTaxRate).toBe(0.001)
    expect(defaultAssumptions('TW', 'STOCK').transactionTaxRate).toBe(0.003)
    expect(defaultAssumptions('US', 'ETF').dividendTaxRate).toBe(0.3)
  })
})
