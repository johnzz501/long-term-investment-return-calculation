export type Market = 'US' | 'TW'
export type AssetType = 'ETF' | 'STOCK'
export type ContributionMode = 'lumpSum' | 'monthly'

export interface InvestmentInput {
  market: Market
  symbol: string
  assetType: AssetType
  initialAmount: number
  monthlyContribution: number
  years: number
  contributionMode: ContributionMode
}

export interface AdvancedAssumptions {
  annualReturnOverride?: number
  annualInflationOverride?: number
  dividendYield: number
  reinvestDividends: boolean
  expenseRatio: number
  buyFeeRate: number
  sellFeeRate: number
  transactionTaxRate: number
  dividendTaxRate: number
  fxBuyRate: number
  fxSellRate: number
}

export interface ProjectionPoint {
  year: number
  principal: number
  grossValue: number
  feesPaid: number
  taxesPaid: number
  dividendsReinvested: number
  netValue: number
  realPurchasingPower: number
  dividendsCash: number
}

export interface HistoryResponse {
  symbol: string
  resolvedSymbol: string
  currency: string
  startDate: string
  endDate: string
  annualizedReturn: number
  points: Array<{ date: string; adjustedClose: number }>
  source: string
  warning?: string
}

export interface InflationResponse {
  annualInflationRate: number
  basis: string
  latestPeriod?: string
  source: string
  warning?: string
}
