import React, { useMemo, useState } from 'react'
import { Theme, Button, Flex, IconButton, Text, Select, Separator, Callout, Container, Heading, ScrollArea, Tabs } from '@radix-ui/themes'
import { SunIcon, MoonIcon, UploadIcon, DownloadIcon, TrashIcon } from '@radix-ui/react-icons'
// using native date input for compactness
import { Chart as ChartJS, CategoryScale, LinearScale, BarElement, LineElement, PointElement, Title, Tooltip as ChartTooltip, Legend } from 'chart.js'
import { Bar } from 'react-chartjs-2'
// Line is a named export in react-chartjs-2 v5
import { Line } from 'react-chartjs-2'
import { format, parseISO, isValid, startOfWeek, startOfMonth, startOfYear, addMonths } from 'date-fns'

ChartJS.register(CategoryScale, LinearScale, BarElement, LineElement, PointElement, Title, ChartTooltip, Legend)

// Data model: Single Transaction type, with kind: 'expense' | 'income'
export type Transaction = {
  id: string
  kind: 'expense' | 'income'
  amount: number
  category: string
  date: string // ISO yyyy-mm-dd
  note?: string
}

const PRESET_CATEGORIES = [
  'Rent', 'Groceries', 'Utilities', 'Transportation', 'Dining', 'Entertainment',
  'Health', 'Education', 'Travel', 'Subscriptions', 'Miscellaneous', 'Other'
]

// Parsing: accepts JSON Lines per line OR CSV: kind,amount,category,date,note
function parseLine(line: string): Transaction | null {
  const s = line.trim()
  if (!s) return null
  // Try JSON
  if (s.startsWith('{') && s.endsWith('}')) {
    try {
      const j = JSON.parse(s)
      return normalizeObj(j)
    } catch {
      return null
    }
  }
  // Try CSV
  const parts = s.split(',').map((p) => p.trim())
  if (parts.length >= 4) {
    return normalizeObj({
      kind: parts[0],
      amount: parts[1],
      category: parts[2],
      date: parts[3],
      note: parts[4] ?? ''
    })
  }
  return null
}

function normalizeObj(obj: any): Transaction | null {
  try {
    const kindRaw = String(obj.kind || '').toLowerCase()
    const kind = kindRaw === 'income' ? 'income' : 'expense'
    const amount = parseFloat(String(obj.amount))
    if (!isFinite(amount)) return null
    const category = String(obj.category || '').trim() || 'Uncategorized'
    const dateStr = String(obj.date || '').trim()
    const d = parseISO(dateStr)
    if (!isValid(d)) return null
    const note = String(obj.note || '')
    return { id: crypto.randomUUID(), kind, amount, category, date: dateStr, note }
  } catch {
    return null
  }
}

function parseTextFile(text: string): Transaction[] {
  const lines = text.split(/\r?\n/)
  const out: Transaction[] = []
  for (const l of lines) {
    const t = parseLine(l)
    if (t) out.push(t)
  }
  return out
}

// Grouping helpers
function bucketKey(d: Date, period: 'weekly' | 'monthly' | 'yearly') {
  if (period === 'weekly') return format(startOfWeek(d, { weekStartsOn: 1 }), 'yyyy-ww')
  if (period === 'monthly') return format(startOfMonth(d), 'yyyy-MM')
  return format(startOfYear(d), 'yyyy')
}

function groupExpenses(data: Transaction[], period: 'weekly' | 'monthly' | 'yearly') {
  const buckets = new Map<string, number>()
  for (const t of data) {
    if (t.kind !== 'expense') continue
    const d = parseISO(t.date)
    if (!isValid(d)) continue
    const k = bucketKey(d, period)
    buckets.set(k, (buckets.get(k) || 0) + t.amount)
  }
  return [...buckets.entries()].sort((a, b) => a[0].localeCompare(b[0]))
}

function topCategories(data: Transaction[], topN = 5) {
  const count = new Map<string, number>()
  const amount = new Map<string, number>()
  for (const t of data) {
    if (t.kind === 'expense') {
      count.set(t.category, (count.get(t.category) || 0) + 1)
      amount.set(t.category, (amount.get(t.category) || 0) + t.amount)
    }
  }
  const byCount = [...count.entries()].sort((a, b) => b[1] - a[1]).slice(0, topN)
  const byAmount = [...amount.entries()].sort((a, b) => b[1] - a[1]).slice(0, topN)
  return { byCount, byAmount }
}

// Exporters
function toCSV(rows: Transaction[]): string {
  const header = 'kind,amount,category,date,note\n'
  const body = rows.map(r => [r.kind, r.amount, r.category, r.date, r.note ?? ''].join(',')).join('\n')
  return header + body
}

function download(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

export default function App() {
  const [theme, setTheme] = useState<'light' | 'dark'>('light')
  const [data, setData] = useState<Transaction[]>([])
  const [period, setPeriod] = useState<'weekly' | 'monthly' | 'yearly'>('monthly')
  const [newTx, setNewTx] = useState<Omit<Transaction, 'id'>>({ kind: 'expense', amount: 0, category: PRESET_CATEGORIES[1], date: format(new Date(), 'yyyy-MM-dd'), note: '' })
  const [otherCategory, setOtherCategory] = useState<string>('')
  const [isRecurring, setIsRecurring] = useState<boolean>(false)
  const [recurringMonths, setRecurringMonths] = useState<number>(12)
  const [selectedChart, setSelectedChart] = useState<'expenses'|'income'|'savings'>('expenses')

  const charts = useMemo(() => {
    // Aggregate by period and compute cumulative savings per year
    const buckets = new Map<string, { exp: number; inc: number; date: Date }>()
    for (const t of data) {
      const d = parseISO(t.date)
      if (!isValid(d)) continue
      const k = bucketKey(d, period)
      const prev = buckets.get(k) || { exp: 0, inc: 0, date: d }
      if (t.kind === 'expense') prev.exp += t.amount
      else prev.inc += t.amount
      if (d < prev.date) prev.date = d
      buckets.set(k, prev)
    }
    const entries = [...buckets.entries()].sort((a, b) => a[1].date.getTime() - b[1].date.getTime())
    const labels = entries.map(e => e[0])
    const expData = entries.map(([, v]) => v.exp)
    const incData = entries.map(([, v]) => v.inc)
    const perPeriodSavings = entries.map(([, v]) => v.inc - v.exp)
    const cumSavings: number[] = []
    let running = 0
    let currentYear: number | null = null
    for (let i = 0; i < entries.length; i++) {
      const y = entries[i][1].date.getFullYear()
      if (currentYear === null || y !== currentYear) { currentYear = y; running = 0 }
      running += perPeriodSavings[i]
      cumSavings.push(running)
    }
    return {
      labels,
      expenses: { labels, datasets: [{ label: 'Expenses', data: expData, backgroundColor: '#3B82F6' }] },
      income: { labels, datasets: [{ label: 'Income', data: incData, backgroundColor: '#60A5FA' }] },
      savings: { labels, datasets: [{ label: 'Savings (YTD)', data: cumSavings, borderColor: '#10B981', backgroundColor: 'transparent', tension: 0.25, pointRadius: 2 }] },
    }
  }, [data, period])

  const { byCount, byAmount } = useMemo(() => topCategories(data, 7), [data])

  function onDropFile(ev: React.DragEvent<HTMLDivElement>) {
    ev.preventDefault()
    const file = ev.dataTransfer.files?.[0]
    if (!file) return
    file.text().then((txt: string) => {
      const parsed = parseTextFile(txt)
      setData(parsed)
    })
  }

  function onSelectFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    file.text().then((txt: string) => {
      const parsed = parseTextFile(txt)
      setData(parsed)
    })
  }

  function addTransaction() {
    // Validate base fields
    const base = normalizeObj({ ...newTx, category: newTx.category })
    if (!base) return
    // Category handling for 'Other' => require description
    const chosenCategory = newTx.category
    let finalCategory = chosenCategory
    if (chosenCategory === 'Other') {
      const cc = otherCategory.trim()
      if (!cc) {
        alert('Please describe the category for "Other".')
        return
      }
      finalCategory = cc
    }
    const startDate = parseISO(newTx.date)
    if (!isValid(startDate)) return

    const months = isRecurring ? Math.max(1, Math.min(120, Math.floor(recurringMonths || 1))) : 1
    const toAdd: Transaction[] = []
    for (let i = 0; i < months; i++) {
      const d = addMonths(startDate, i)
      const obj: Omit<Transaction, 'id'> = {
        kind: newTx.kind,
        amount: newTx.amount,
        category: finalCategory,
        date: format(d, 'yyyy-MM-dd'),
        note: newTx.note,
      }
      const t = normalizeObj(obj)
      if (t) toAdd.push(t)
    }
    if (toAdd.length) setData((prev: Transaction[]) => [...prev, ...toAdd])
  }

  function exportCSV() {
    download('finance.csv', toCSV(data), 'text/csv')
  }

  function exportTXT() {
    const txt = data.map(d => JSON.stringify(d)).join('\n')
    download('finance.txt', txt, 'text/plain')
  }

  function deleteTx(id: string) {
    setData((prev) => prev.filter((t) => t.id !== id))
  }

  return (
    <Theme appearance={theme}>
      <Container size="3">
        <Flex align="center" gap="2" my="2">
          <Heading>Finance Tracker</Heading>
          <Separator orientation="vertical" />
          <IconButton variant="soft" onClick={() => setTheme((t: 'light'|'dark') => t === 'light' ? 'dark' : 'light')}>
            {theme === 'light' ? <MoonIcon /> : <SunIcon />}
          </IconButton>
          <Flex gap="2" style={{ marginLeft: 'auto' }}>
            <Button onClick={exportCSV}><DownloadIcon /> Export CSV</Button>
            <Button onClick={exportTXT} variant="soft"><DownloadIcon /> Export TXT</Button>
            <Button asChild>
              <label style={{ cursor: 'pointer' }}>
                <UploadIcon /> Open .txt
                <input type="file" accept=".txt,.csv" style={{ display: 'none' }} onChange={onSelectFile} />
              </label>
            </Button>
          </Flex>
        </Flex>

        <Flex gap="3" wrap="wrap" style={{ alignItems: 'flex-start' }}>
          {/* Left column: Drop zone + Form */}
          <Flex direction="column" style={{ flex: '1 1 320px', minWidth: '280px', maxWidth: '100%' }} gap="2">
            <div onDrop={onDropFile} onDragOver={(e) => e.preventDefault()} className="dropzone">
              <Text align="center">Drag & drop .txt file here</Text>
            </div>

            <Callout.Root>
              <Callout.Text>Add Transaction</Callout.Text>
            </Callout.Root>
            <Flex direction="column" gap="2" style={{ width: '100%' }}>
              <Select.Root defaultValue={newTx.kind} onValueChange={(v) => setNewTx((t) => ({ ...t, kind: v as 'expense'|'income' }))}>
                <Select.Trigger />
                <Select.Content>
                  <Select.Item value="expense">Expense</Select.Item>
                  <Select.Item value="income">Income</Select.Item>
                </Select.Content>
              </Select.Root>
              <input className="input" type="number" placeholder="Amount" value={String(newTx.amount)} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setNewTx((t) => ({ ...t, amount: parseFloat(e.target.value || '0') }))} />
              {/* Preset categories */}
              <Select.Root value={newTx.category} onValueChange={(v) => setNewTx((t) => ({ ...t, category: v }))}>
                <Select.Trigger />
                <Select.Content>
                  {PRESET_CATEGORIES.map((c) => (
                    <Select.Item key={c} value={c}>{c}</Select.Item>
                  ))}
                </Select.Content>
              </Select.Root>
              {newTx.category === 'Other' && (
                <input className="input" placeholder="Describe category (required)" value={otherCategory} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setOtherCategory(e.target.value)} />
              )}
              <input className="input" placeholder="Note (optional)" value={newTx.note} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setNewTx((t) => ({ ...t, note: e.target.value }))} />
              <input className="input" type="date" value={newTx.date} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setNewTx((t) => ({ ...t, date: e.target.value }))} />
              {/* Recurring monthly */}
              <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <input type="checkbox" checked={isRecurring} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setIsRecurring(e.target.checked)} />
                Repeat monthly
              </label>
              {isRecurring && (
                <input className="input" type="number" min={1} max={120} placeholder="Number of months (e.g., 12)" value={String(recurringMonths)} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setRecurringMonths(parseInt(e.target.value || '1'))} />
              )}
              <Button onClick={addTransaction}>Save Entry</Button>
            </Flex>
          </Flex>

          {/* Right column: Dashboard + Charts */}
          <Flex direction="column" gap="2" style={{ flex: '2 1 520px', minWidth: '280px', maxWidth: '100%' }}>
            <Flex gap="2" wrap="wrap" style={{ width: '100%' }}>
              <StatCard title="This Month Expenses" value={fmtCurrency(sumThisMonth(data, 'expense'))} />
              <StatCard title="This Month Income" value={fmtCurrency(sumThisMonth(data, 'income'))} />
              <StatCard title="This Month Net" value={fmtCurrency(sumThisMonth(data, 'income') - sumThisMonth(data, 'expense'))} />
            </Flex>

            <Flex gap="2" wrap="wrap" style={{ width: '100%' }}>
              <TableCard title="Top Categories (by count)" rows={byCount.map(([c, n]) => [c, String(n)])} />
              <TableCard title="Top Categories (by amount)" rows={byAmount.map(([c, a]) => [c, fmtCurrency(a)])} />
            </Flex>

            <Flex align="center" gap="2">
              <Text>Period</Text>
              <Select.Root value={period} onValueChange={(v) => setPeriod(v as any)}>
                <Select.Trigger />
                <Select.Content>
                  <Select.Item value="weekly">Weekly</Select.Item>
                  <Select.Item value="monthly">Monthly</Select.Item>
                  <Select.Item value="yearly">Yearly</Select.Item>
                </Select.Content>
              </Select.Root>
            </Flex>
            <Tabs.Root defaultValue="expenses">
              <Tabs.List>
                <Tabs.Trigger value="expenses">Expenses</Tabs.Trigger>
                <Tabs.Trigger value="income">Income</Tabs.Trigger>
                <Tabs.Trigger value="savings">Savings (YTD)</Tabs.Trigger>
              </Tabs.List>
              <Tabs.Content value="expenses">
                <Bar data={charts.expenses} options={{ responsive: true, plugins: { legend: { position: 'top' } }, scales: { x: { ticks: { maxRotation: 45, minRotation: 0 } } } }} />
              </Tabs.Content>
              <Tabs.Content value="income">
                <Bar data={charts.income} options={{ responsive: true, plugins: { legend: { position: 'top' } }, scales: { x: { ticks: { maxRotation: 45, minRotation: 0 } } } }} />
              </Tabs.Content>
              <Tabs.Content value="savings">
                <Line data={charts.savings} options={{ responsive: true, plugins: { legend: { position: 'top' } }, scales: { x: { ticks: { maxRotation: 45, minRotation: 0 } } } }} />
              </Tabs.Content>
            </Tabs.Root>

            {/* Transactions list with delete */}
            <div style={{ marginTop: 16, width: '100%' }}>
              <Text as="div" weight="bold" style={{ marginBottom: 8 }}>Transactions</Text>
              <ScrollArea style={{ height: 240, width: '100%' }}>
                <div style={{ overflowX: 'auto', width: '100%' }}>
                <table style={{ width: '100%', minWidth: '500px', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr>
                      <th align="left">Date</th>
                      <th align="left">Kind</th>
                      <th align="left">Category</th>
                      <th align="left">Amount</th>
                      <th align="left">Note</th>
                      <th align="left">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.map((t) => (
                      <tr key={t.id}>
                        <td>{t.date}</td>
                        <td>{t.kind}</td>
                        <td>{t.category}</td>
                        <td>{fmtCurrency(t.amount)}</td>
                        <td>{t.note}</td>
                        <td>
                          <Button size="1" variant="soft" color="red" onClick={() => deleteTx(t.id)}><TrashIcon /> Delete</Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                </div>
              </ScrollArea>
            </div>
          </Flex>
        </Flex>
      </Container>
    </Theme>
  )
}

function fmtCurrency(n: number) {
  return new Intl.NumberFormat(undefined, { style: 'currency', currency: 'USD' }).format(n)
}

function sumThisMonth(data: Transaction[], kind: 'expense' | 'income') {
  const now = new Date()
  const ym = format(now, 'yyyy-MM')
  return data.filter(d => d.kind === kind && d.date.startsWith(ym)).reduce((s, d) => s + d.amount, 0)
}

function StatCard({ title, value }: { title: string; value: string }) {
  return (
    <div className="stat-card" style={{ flex: '1 1 150px', minWidth: '150px', border: '1px solid rgba(0,0,0,0.1)', borderRadius: 12, padding: 12 }}>
      <Text as="div" size="2">{title}</Text>
      <Text as="div" size="6" weight="bold">{value}</Text>
    </div>
  )
}

function TableCard({ title, rows }: { title: string; rows: [string, string][] }) {
  return (
    <div className="table-card" style={{ flex: '1 1 280px', minWidth: '280px', border: '1px solid rgba(0,0,0,0.1)', borderRadius: 12, padding: 12 }}>
      <Text as="div" weight="bold" style={{ marginBottom: 8 }}>{title}</Text>
      <ScrollArea style={{ height: 220, width: '100%' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr><th align="left">Category</th><th align="left">Value</th></tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}><td>{r[0]}</td><td>{r[1]}</td></tr>
            ))}
          </tbody>
        </table>
      </ScrollArea>
    </div>
  )
}
