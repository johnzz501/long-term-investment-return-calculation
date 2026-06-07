import {
  BarChart3,
  BookOpen,
  Calculator,
  Calendar,
  ChevronDown,
  CircleHelp,
  Database,
  Download,
  ExternalLink,
  History,
  LineChart as LineChartIcon,
  RefreshCcw,
  Search,
  Settings2,
  SlidersHorizontal,
  Table2,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import './App.css'
import {
  defaultAssumptions,
  FALLBACK_ANNUAL_RETURN,
  FALLBACK_TW_INFLATION,
  formatPercent,
  formatTwd,
  projectInvestment,
} from './lib/projection'
import type {
  AdvancedAssumptions,
  AssetType,
  HistoryResponse,
  InflationResponse,
  InvestmentInput,
  Market,
} from './types'

const marketOptions: Array<{ value: Market; label: string; flag: string; detail: string }> = [
  { value: 'US', label: '美股', flag: '🇺🇸', detail: '美國股票/ETF' },
  { value: 'TW', label: '台股', flag: '🇹🇼', detail: '台灣股票/ETF' },
]

const quickAmounts = [10000, 50000, 100000, 500000]
const monthlyQuickAmounts = [1000, 5000, 10000, 20000]

const initialInput: InvestmentInput = {
  market: 'US',
  symbol: 'VOO',
  assetType: 'ETF',
  initialAmount: 10000,
  monthlyContribution: 10000,
  years: 20,
  contributionMode: 'monthly',
}

function FieldHelp() {
  return <CircleHelp aria-hidden="true" size={14} className="help-icon" />
}

function NumericField({
  label,
  value,
  suffix,
  prefix,
  onChange,
  min = 0,
  step = 1,
}: {
  label: string
  value: number
  suffix?: string
  prefix?: string
  min?: number
  step?: number
  onChange: (value: number) => void
}) {
  return (
    <label className="field">
      <span>
        {label}
        <FieldHelp />
      </span>
      <div className="number-input">
        {prefix ? <b>{prefix}</b> : null}
        <input
          aria-label={label}
          type="number"
          min={min}
          step={step}
          value={Number.isFinite(value) ? value : 0}
          onChange={(event) => onChange(Number(event.target.value))}
        />
        {suffix ? <em>{suffix}</em> : null}
      </div>
    </label>
  )
}

function PercentInput({
  label,
  value,
  onChange,
  step = 0.01,
}: {
  label: string
  value?: number
  step?: number
  onChange: (value: number | undefined) => void
}) {
  return (
    <label className="mini-field">
      <span>{label}</span>
      <div>
        <input
          aria-label={label}
          type="number"
          step={step}
          value={value === undefined ? '' : Number((value * 100).toFixed(4)).toString()}
          placeholder="自動"
          onChange={(event) =>
            onChange(event.target.value === '' ? undefined : Number(event.target.value) / 100)
          }
        />
        <em>%</em>
      </div>
    </label>
  )
}

function App() {
  const [input, setInput] = useState<InvestmentInput>(initialInput)
  const [assumptions, setAssumptions] = useState<AdvancedAssumptions>(
    defaultAssumptions(initialInput.market, initialInput.assetType),
  )
  const [history, setHistory] = useState<HistoryResponse | undefined>()
  const [historyError, setHistoryError] = useState('')
  const [inflation, setInflation] = useState<InflationResponse>({
    annualInflationRate: FALLBACK_TW_INFLATION,
    basis: '備援值，可於進階假設調整',
    source: 'https://data.gov.tw/en/datasets/6019',
  })
  const [advancedOpen, setAdvancedOpen] = useState(false)
  const [range, setRange] = useState<'summary' | '10' | '20' | '30' | 'all'>('summary')

  useEffect(() => {
    setAssumptions((current) => ({
      ...defaultAssumptions(input.market, input.assetType),
      annualReturnOverride: current.annualReturnOverride,
      annualInflationOverride: current.annualInflationOverride,
    }))
  }, [input.market, input.assetType])

  useEffect(() => {
    let cancelled = false

    async function loadInflation() {
      const response = await fetch('/api/inflation/tw')
      const data = (await response.json()) as InflationResponse
      if (!cancelled) setInflation(data)
    }

    loadInflation().catch(() => {
      setInflation((current) => ({
        ...current,
        warning: '無法連線 CPI API，已使用畫面備援值。',
      }))
    })

    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    setHistoryError('')

    async function loadHistory() {
      const response = await fetch(`/api/history?market=${input.market}&symbol=${encodeURIComponent(input.symbol)}`)
      const data = await response.json()
      if (cancelled) return
      if (!response.ok) {
        setHistory(undefined)
        setHistoryError(data.error ?? '無法取得歷史資料')
        return
      }
      setHistory(data as HistoryResponse)
    }

    const timer = window.setTimeout(() => {
      loadHistory().catch(() => setHistoryError('無法連線 Yahoo Finance API，請使用手動報酬率。'))
    }, 400)

    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [input.market, input.symbol])

  const annualReturn = assumptions.annualReturnOverride ?? history?.annualizedReturn ?? FALLBACK_ANNUAL_RETURN
  const annualInflation = assumptions.annualInflationOverride ?? inflation.annualInflationRate
  const projection = useMemo(
    () => projectInvestment(input, assumptions, annualReturn, annualInflation),
    [annualInflation, annualReturn, assumptions, input],
  )
  const filteredProjection = projection.filter((point) => {
    if (range === 'summary' || range === 'all') return true
    return point.year <= Number(range)
  })
  const finalPoint = projection.at(-1)
  const totalInvested = finalPoint?.principal ?? 0
  const totalGain = (finalPoint?.netValue ?? 0) - totalInvested
  const inflationGap = (finalPoint?.realPurchasingPower ?? 0) - (finalPoint?.netValue ?? 0)

  const setMarket = (market: Market) => {
    setInput((current) => ({ ...current, market, symbol: market === 'US' ? 'VOO' : '0050' }))
  }

  const setAssetType = (assetType: AssetType) => {
    setInput((current) => ({ ...current, assetType }))
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand">
          <BarChart3 size={31} aria-hidden="true" />
          <h1>投資報酬試算機</h1>
        </div>
        <nav aria-label="主要導覽">
          <a href="#advanced">
            <BookOpen size={20} />
            新手教學
          </a>
          <a href="#sources">
            <CircleHelp size={20} />
            常見問題
          </a>
          <a href="#saved">
            <History size={20} />
            歷史紀錄
          </a>
        </nav>
      </header>

      <section className="workspace">
        <aside className="control-panel" aria-label="投資設定">
          <div className="panel-title">
            <SlidersHorizontal size={22} />
            <h2>投資設定</h2>
          </div>

          <label className="field">
            <span>
              市場
              <FieldHelp />
            </span>
            <div className="select-shell">
              <strong>{marketOptions.find((option) => option.value === input.market)?.flag}</strong>
              <select value={input.market} onChange={(event) => setMarket(event.target.value as Market)}>
                {marketOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}（{option.detail}）
                  </option>
                ))}
              </select>
              <ChevronDown size={16} />
            </div>
          </label>

          <label className="field">
            <span>
              投資標的
              <FieldHelp />
            </span>
            <div className="search-field">
              <input
                value={input.symbol}
                onChange={(event) => setInput((current) => ({ ...current, symbol: event.target.value.toUpperCase() }))}
              />
              <button type="button" aria-label="搜尋標的">
                <Search size={17} />
                搜尋標的
              </button>
            </div>
            <small>{history?.resolvedSymbol ?? (input.market === 'US' ? 'Vanguard S&P 500 ETF' : '台股標的自動補 .TW')}</small>
          </label>

          <div className="segmented two">
            <button
              type="button"
              className={input.assetType === 'ETF' ? 'active' : ''}
              onClick={() => setAssetType('ETF')}
            >
              ETF
            </button>
            <button
              type="button"
              className={input.assetType === 'STOCK' ? 'active' : ''}
              onClick={() => setAssetType('STOCK')}
            >
              股票
            </button>
          </div>

          <NumericField
            label="投資金額（每次投入）"
            prefix="NT$"
            value={input.initialAmount}
            onChange={(initialAmount) => setInput((current) => ({ ...current, initialAmount }))}
          />
          <div className="quick-row">
            {quickAmounts.map((amount) => (
              <button
                key={amount}
                type="button"
                onClick={() => setInput((current) => ({ ...current, initialAmount: amount }))}
              >
                +{formatTwd(amount, true)}
              </button>
            ))}
          </div>

          <label className="field">
            <span>
              投入方式
              <FieldHelp />
            </span>
            <div className="segmented">
              <button
                type="button"
                className={input.contributionMode === 'lumpSum' ? 'active' : ''}
                onClick={() => setInput((current) => ({ ...current, contributionMode: 'lumpSum' }))}
              >
                單筆投入
              </button>
              <button
                type="button"
                className={input.contributionMode === 'monthly' ? 'active' : ''}
                onClick={() => setInput((current) => ({ ...current, contributionMode: 'monthly' }))}
              >
                <Calendar size={16} />
                定期定額
              </button>
            </div>
          </label>

          <NumericField
            label="每月投入金額"
            prefix="NT$"
            value={input.monthlyContribution}
            onChange={(monthlyContribution) => setInput((current) => ({ ...current, monthlyContribution }))}
          />
          <div className="quick-row">
            {monthlyQuickAmounts.map((amount) => (
              <button
                key={amount}
                type="button"
                onClick={() => setInput((current) => ({ ...current, monthlyContribution: amount }))}
              >
                +{formatTwd(amount, true)}
              </button>
            ))}
          </div>

          <NumericField
            label="投資時間"
            suffix="年"
            value={input.years}
            min={1}
            onChange={(years) => setInput((current) => ({ ...current, years: Math.max(1, Math.min(years, 40)) }))}
          />
          <input
            aria-label="投資時間滑桿"
            className="year-slider"
            type="range"
            min="1"
            max="40"
            value={input.years}
            onChange={(event) => setInput((current) => ({ ...current, years: Number(event.target.value) }))}
          />
          <div className="slider-labels">
            <span>1年</span>
            <span>10年</span>
            <strong>{input.years}年</strong>
            <span>30年</span>
            <span>40年</span>
          </div>

          <button className="primary-action" type="button">
            <Calculator size={21} />
            計算收益
          </button>
          <button
            className="reset-action"
            type="button"
            onClick={() => {
              setInput(initialInput)
              setAssumptions(defaultAssumptions(initialInput.market, initialInput.assetType))
            }}
          >
            <RefreshCcw size={20} />
            重新設定
          </button>
        </aside>

        <section className="result-panel">
          <div className="result-heading">
            <p>以 {input.symbol || 'VOO'} 為例</p>
            <button type="button" onClick={() => setAdvancedOpen((open) => !open)}>
              <ExternalLink size={17} />
              變更假設條件
            </button>
          </div>

          <section className="summary-grid" aria-label="試算摘要">
            <article className="metric-card">
              <span>
                年化報酬率
                <FieldHelp />
              </span>
              <strong className="positive">{formatPercent(annualReturn)}</strong>
              <p>{history ? `${history.startDate.slice(0, 7)} - ${history.endDate.slice(0, 7)}` : '手動或備援估算'}</p>
              {historyError ? <small>{historyError}</small> : null}
            </article>
            <article className="metric-card wide">
              <span>
                投資總值（名目）
                <FieldHelp />
              </span>
              <strong>{formatTwd(finalPoint?.netValue ?? 0)}</strong>
              <p>
                總投入：{formatTwd(totalInvested)} · 總收益：
                <b className={totalGain >= 0 ? 'positive-text' : 'negative-text'}>{formatTwd(totalGain)}</b>
              </p>
            </article>
            <article className="metric-card">
              <span>
                扣除通膨後購買力
                <FieldHelp />
              </span>
              <strong className="warning">{formatTwd(finalPoint?.realPurchasingPower ?? 0)}</strong>
              <p>通膨假設：{formatPercent(annualInflation)}</p>
            </article>
            <article className="metric-card">
              <span>
                與通膨差距
                <FieldHelp />
              </span>
              <strong className="negative">{formatTwd(inflationGap)}</strong>
              <p>若追上通膨，名目需更高</p>
            </article>
          </section>

          <section className="chart-section">
            <div className="chart-toolbar">
              <div>
                <h2>投資成長趨勢</h2>
                <p>金額（NT$）</p>
              </div>
              <div className="range-controls" role="group" aria-label="圖表期間">
                {[
                  ['summary', '總覽'],
                  ['10', '10年'],
                  ['20', '20年'],
                  ['30', '30年'],
                  ['all', '全部'],
                ].map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    className={range === value ? 'active' : ''}
                    onClick={() => setRange(value as typeof range)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="chart-icons">
                <button type="button" aria-label="折線圖">
                  <LineChartIcon size={20} />
                </button>
                <button type="button" aria-label="表格">
                  <Table2 size={20} />
                </button>
                <button type="button" aria-label="下載">
                  <Download size={20} />
                </button>
              </div>
            </div>

            <div className="chart-frame">
              <ResponsiveContainer width="100%" height={410}>
                <LineChart data={filteredProjection} margin={{ top: 18, right: 24, left: 0, bottom: 8 }}>
                  <CartesianGrid stroke="#dfe6ea" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="year" tickLine={false} axisLine={{ stroke: '#ccd5da' }} unit="年" />
                  <YAxis
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(value) => formatTwd(Number(value), true)}
                    width={72}
                  />
                  <Legend
                    verticalAlign="top"
                    align="left"
                    iconType="plainline"
                    wrapperStyle={{ paddingBottom: 12, fontSize: 13, color: '#34434d' }}
                  />
                  <Tooltip
                    formatter={(value, name) => [formatTwd(Number(value ?? 0)), String(name)]}
                    labelFormatter={(value) => `第 ${value} 年`}
                    contentStyle={{
                      border: '1px solid #cfd9dd',
                      borderRadius: 6,
                      boxShadow: '0 14px 40px rgba(25, 35, 43, .16)',
                    }}
                  />
                  <Line
                    type="linear"
                    isAnimationActive={false}
                    dataKey="netValue"
                    name="稅費後投資總值"
                    stroke="#008b78"
                    strokeWidth={3.5}
                    dot={{ r: 3, strokeWidth: 2, fill: '#ffffff' }}
                    activeDot={{ r: 6 }}
                  />
                  <Line
                    type="linear"
                    isAnimationActive={false}
                    dataKey="principal"
                    name="累積投入本金"
                    stroke="#2369d7"
                    strokeWidth={2.4}
                    strokeDasharray="6 4"
                    dot={false}
                  />
                  <Line
                    type="linear"
                    isAnimationActive={false}
                    dataKey="dividendsReinvested"
                    name="配息再投入貢獻"
                    stroke="#f27a1a"
                    strokeWidth={2.4}
                    strokeDasharray="4 4"
                    dot={false}
                  />
                  <Line
                    type="linear"
                    isAnimationActive={false}
                    dataKey="realPurchasingPower"
                    name="通膨後購買力"
                    stroke="#7d8b96"
                    strokeWidth={2.4}
                    dot={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </section>

          <section id="advanced" className="detail-grid">
            <article className="detail-card">
              <button
                className="detail-header"
                type="button"
                onClick={() => setAdvancedOpen((open) => !open)}
                aria-expanded={advancedOpen}
              >
                <span>
                  <Settings2 size={21} />
                  假設條件
                </span>
                <ChevronDown size={18} />
              </button>
              <ul className="assumption-list">
                <li>年化報酬率：{formatPercent(annualReturn)}（{history ? '歷史資料計算' : '備援或手動'}）</li>
                <li>通膨率：{formatPercent(annualInflation)}（台灣 CPI 年增率）</li>
                <li>配息率：{formatPercent(assumptions.dividendYield)} · 再投入 {assumptions.reinvestDividends ? '開啟' : '關閉'}</li>
                <li>費用率：{formatPercent(assumptions.expenseRatio)} · 股息稅 {formatPercent(assumptions.dividendTaxRate)}</li>
              </ul>
              {advancedOpen ? (
                <div className="advanced-grid">
                  <PercentInput
                    label="手動年化報酬率"
                    value={assumptions.annualReturnOverride}
                    onChange={(annualReturnOverride) =>
                      setAssumptions((current) => ({ ...current, annualReturnOverride }))
                    }
                  />
                  <PercentInput
                    label="通膨率覆寫"
                    value={assumptions.annualInflationOverride}
                    onChange={(annualInflationOverride) =>
                      setAssumptions((current) => ({ ...current, annualInflationOverride }))
                    }
                  />
                  <PercentInput
                    label="年配息率"
                    value={assumptions.dividendYield}
                    onChange={(dividendYield) =>
                      setAssumptions((current) => ({ ...current, dividendYield: dividendYield ?? 0 }))
                    }
                  />
                  <PercentInput
                    label="ETF 內扣費用"
                    value={assumptions.expenseRatio}
                    onChange={(expenseRatio) =>
                      setAssumptions((current) => ({ ...current, expenseRatio: expenseRatio ?? 0 }))
                    }
                  />
                  <PercentInput
                    label="買入手續費"
                    value={assumptions.buyFeeRate}
                    onChange={(buyFeeRate) =>
                      setAssumptions((current) => ({ ...current, buyFeeRate: buyFeeRate ?? 0 }))
                    }
                  />
                  <PercentInput
                    label="賣出手續費"
                    value={assumptions.sellFeeRate}
                    onChange={(sellFeeRate) =>
                      setAssumptions((current) => ({ ...current, sellFeeRate: sellFeeRate ?? 0 }))
                    }
                  />
                  <PercentInput
                    label="證交稅"
                    value={assumptions.transactionTaxRate}
                    onChange={(transactionTaxRate) =>
                      setAssumptions((current) => ({ ...current, transactionTaxRate: transactionTaxRate ?? 0 }))
                    }
                  />
                  <PercentInput
                    label="股息稅"
                    value={assumptions.dividendTaxRate}
                    onChange={(dividendTaxRate) =>
                      setAssumptions((current) => ({ ...current, dividendTaxRate: dividendTaxRate ?? 0 }))
                    }
                  />
                  <label className="toggle-row">
                    <input
                      type="checkbox"
                      checked={assumptions.reinvestDividends}
                      onChange={(event) =>
                        setAssumptions((current) => ({ ...current, reinvestDividends: event.target.checked }))
                      }
                    />
                    配息再投入
                  </label>
                  <NumericField
                    label="買入 USD/TWD"
                    value={assumptions.fxBuyRate}
                    step={0.1}
                    onChange={(fxBuyRate) => setAssumptions((current) => ({ ...current, fxBuyRate }))}
                  />
                  <NumericField
                    label="賣出 USD/TWD"
                    value={assumptions.fxSellRate}
                    step={0.1}
                    onChange={(fxSellRate) => setAssumptions((current) => ({ ...current, fxSellRate }))}
                  />
                </div>
              ) : null}
            </article>

            <article id="sources" className="detail-card source-card">
              <div className="detail-title">
                <Database size={21} />
                <h3>資料來源</h3>
              </div>
              <ul>
                <li>歷史價格：{history?.source ?? 'Yahoo Finance'} {history?.warning ? `（${history.warning}）` : ''}</li>
                <li>CPI：{inflation.basis} {inflation.warning ? `（${inflation.warning}）` : ''}</li>
                <li>稅費：財政部證券交易稅條例、IRS NRA withholding</li>
                <li>更新期間：{history?.endDate ?? inflation.latestPeriod ?? '即時查詢'}</li>
              </ul>
              <div className="source-links">
                <a href="https://law-out.mof.gov.tw/LawContent.aspx?id=FL006079" target="_blank">
                  財政部
                </a>
                <a href="https://www.irs.gov/individuals/international-taxpayers/nra-withholding" target="_blank">
                  IRS
                </a>
                <a href={inflation.source} target="_blank">
                  CPI
                </a>
              </div>
            </article>
          </section>
        </section>
      </section>

      <footer>
        本試算結果僅為模擬計算，不代表未來實際績效；稅費與匯率皆可自行調整，非稅務建議。
      </footer>
    </main>
  )
}

export default App
