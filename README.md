# 投資報酬試算機

React + Vite + TypeScript app for long-term investment projection with fees, taxes, FX, dividend reinvestment, Taiwan CPI inflation adjustment, and Yahoo Finance historical CAGR lookup.

## Scripts

```bash
npm run dev
npm test
npm run build
```

`npm run dev` starts both services:

- Frontend: `http://localhost:5173`
- API: `http://localhost:4174`

## API

- `GET /api/history?market=US|TW&symbol=VOO`
- `GET /api/inflation/tw`

The frontend proxies `/api` to the Express server during development.
