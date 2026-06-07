import type {
  AdvancedAssumptions,
  AssetType,
  InvestmentInput,
  Market,
  ProjectionPoint,
} from '../types.js'

export const FALLBACK_ANNUAL_RETURN = 0.07
export const FALLBACK_TW_INFLATION = 0.02

export function calculateCagr(startValue: number, endValue: number, years: number) {
  if (startValue <= 0 || endValue <= 0 || years <= 0) {
    throw new Error('CAGR requires positive start value, end value, and years')
  }

  return (endValue / startValue) ** (1 / years) - 1
}

export function resolveSymbol(market: Market, symbol: string) {
  const cleanSymbol = symbol.trim().toUpperCase()
  if (market === 'TW' && cleanSymbol && !cleanSymbol.includes('.')) {
    return `${cleanSymbol}.TW`
  }
  return cleanSymbol
}

export function defaultAssumptions(market: Market, assetType: AssetType): AdvancedAssumptions {
  if (market === 'TW') {
    return {
      dividendYield: 0.018,
      reinvestDividends: true,
      expenseRatio: assetType === 'ETF' ? 0.0043 : 0,
      buyFeeRate: 0.001425,
      sellFeeRate: 0.001425,
      transactionTaxRate: assetType === 'ETF' ? 0.001 : 0.003,
      dividendTaxRate: 0,
      fxBuyRate: 1,
      fxSellRate: 1,
    }
  }

  return {
    dividendYield: 0.014,
    reinvestDividends: true,
    expenseRatio: assetType === 'ETF' ? 0.0003 : 0,
    buyFeeRate: 0,
    sellFeeRate: 0,
    transactionTaxRate: 0,
    dividendTaxRate: 0.3,
    fxBuyRate: 32,
    fxSellRate: 31.5,
  }
}

export function projectInvestment(
  input: InvestmentInput,
  assumptions: AdvancedAssumptions,
  marketAnnualReturn = FALLBACK_ANNUAL_RETURN,
  annualInflationRate = FALLBACK_TW_INFLATION,
): ProjectionPoint[] {
  const annualReturn = assumptions.annualReturnOverride ?? marketAnnualReturn
  const annualGrowthAfterExpense = annualReturn - assumptions.expenseRatio
  const points: ProjectionPoint[] = []
  const fxBuy = input.market === 'US' ? assumptions.fxBuyRate : 1
  const fxSell = input.market === 'US' ? assumptions.fxSellRate : 1
  const initialBase = input.initialAmount / fxBuy
  const monthlyBase = input.monthlyContribution / fxBuy

  let investedBase = 0
  let principalTwd = 0
  let valueBase = 0
  let feesPaidTwd = 0
  let taxesPaidBase = 0
  let dividendsReinvestedBase = 0
  let dividendsCashBase = 0

  const invest = (amountBase: number) => {
    if (amountBase <= 0) return

    const buyFeeBase = amountBase * assumptions.buyFeeRate
    valueBase += amountBase - buyFeeBase
    investedBase += amountBase
    principalTwd += amountBase * fxBuy
    feesPaidTwd += buyFeeBase * fxBuy
  }

  invest(initialBase)

  for (let year = 1; year <= input.years; year += 1) {
    if (input.contributionMode === 'monthly') {
      invest(monthlyBase * 12)
    }

    valueBase *= 1 + annualGrowthAfterExpense

    const grossDividendBase = valueBase * assumptions.dividendYield
    const dividendTaxBase = grossDividendBase * assumptions.dividendTaxRate
    const netDividendBase = grossDividendBase - dividendTaxBase
    taxesPaidBase += dividendTaxBase

    if (assumptions.reinvestDividends) {
      valueBase += netDividendBase
      dividendsReinvestedBase += netDividendBase
    } else {
      dividendsCashBase += netDividendBase
    }

    const sellFeeBase = valueBase * assumptions.sellFeeRate
    const transactionTaxBase = valueBase * assumptions.transactionTaxRate
    const liquidatedBase = Math.max(valueBase - sellFeeBase - transactionTaxBase, 0)
    const netValueTwd = liquidatedBase * fxSell + dividendsCashBase * fxSell
    const grossValueTwd = (valueBase + dividendsCashBase) * fxSell
    const totalTaxesTwd = (taxesPaidBase + transactionTaxBase) * fxSell
    const totalFeesTwd = feesPaidTwd + sellFeeBase * fxSell

    points.push({
      year,
      principal: principalTwd,
      grossValue: grossValueTwd,
      feesPaid: totalFeesTwd,
      taxesPaid: totalTaxesTwd,
      dividendsReinvested: dividendsReinvestedBase * fxSell,
      dividendsCash: dividendsCashBase * fxSell,
      netValue: netValueTwd,
      realPurchasingPower: netValueTwd / (1 + annualInflationRate) ** year,
    })
  }

  return points
}

export function formatTwd(value: number, compact = false) {
  if (compact && Math.abs(value) >= 10000) {
    return `${Math.round(value / 10000).toLocaleString('zh-TW')}萬`
  }

  if (compact && Math.abs(value) >= 1000) {
    return `${Math.round(value / 1000).toLocaleString('zh-TW')}千`
  }

  return `NT$ ${Math.round(value).toLocaleString('zh-TW')}`
}

export function formatPercent(value: number, digits = 2) {
  return `${(value * 100).toFixed(digits)}%`
}
