# Finance Tracker Web

Radix-themed web app version of the Finance Tracker. No local desktop dependencies; runs in the browser.

Features:
- Drag-and-drop .txt (JSON Lines or CSV) to load transactions
- Input form with calendar date picker
- Simplified model: Transaction with kind: expense | income
- Top categories analysis and period charts (weekly/monthly/yearly)
- Dark mode toggle and accent color select (Radix-like styling)
- Export to CSV or TXT (JSONL)

## Run

```bash
cd webapp
npm install
npm run dev
```

Open the shown localhost URL.

## Build

```bash
npm run build
npm run preview
```

## Data format

JSON Lines (recommended):

```json
{"kind":"expense","amount":12.5,"category":"Groceries","date":"2025-10-01","note":"milk"}
{"kind":"income","amount":3000,"category":"Job","date":"2025-10-01"}
```

or CSV per line:

```
expense,12.5,Groceries,2025-10-01,milk
income,3000,Job,2025-10-01
```

Dates: yyyy-MM-dd.
