import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Download, Trash2 } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api, inr, fmtDate, todayISO, errMsg } from "@/lib/api";
import { PageHeader } from "@/components/admin/AdminLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const CATS = ["Staff", "Groceries & kitchen", "Farm", "Electricity & water", "Maintenance", "Guide & transport", "Marketing", "Other"];

const ExpenseForm = ({ onAdded }) => {
  const [f, setF] = useState({ date: todayISO(), category: CATS[0], description: "", amount: "" });
  const submit = async (e) => {
    e.preventDefault();
    try {
      await api.post("/admin/expenses", { ...f, amount: Number(f.amount) });
      toast.success("Expense added");
      setF({ ...f, description: "", amount: "" });
      onAdded();
    } catch (err) {
      toast.error(errMsg(err));
    }
  };
  return (
    <form onSubmit={submit} className="grid gap-3 sm:grid-cols-[140px_1fr_1.4fr_120px_auto] sm:items-end" data-testid="expense-form">
      <div className="space-y-1"><Label>Date</Label><Input type="date" required value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} data-testid="expense-date-input" /></div>
      <div className="space-y-1"><Label>Category</Label>
        <select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} className="h-9 w-full rounded-md border border-input bg-white px-2 text-sm" data-testid="expense-category-select">{CATS.map((c) => <option key={c}>{c}</option>)}</select></div>
      <div className="space-y-1"><Label>Description</Label><Input value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} data-testid="expense-desc-input" /></div>
      <div className="space-y-1"><Label>Amount (₹)</Label><Input type="number" min="1" step="any" required value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} data-testid="expense-amount-input" /></div>
      <Button type="submit" data-testid="add-expense-btn">Add</Button>
    </form>
  );
};

const downloadCsv = (r, expenses) => {
  const lines = [["Month", "Rooms", "Tours", "Food", "Income", "Expenses", "Profit"], ...r.monthly.map((m) => [m.month, m.rooms, m.tours, m.food, m.income, m.expenses, m.profit]),
    [], ["Total", r.room_income, r.tour_income, r.food_income, r.income, r.expenses, r.profit], [], ["Expense date", "Category", "Description", "Amount"],
    ...expenses.map((x) => [x.date, x.category, x.description, x.amount])];
  const blob = new Blob([lines.map((l) => l.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(",")).join("\n")], { type: "text/csv" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `income-profit-${r.start}-to-${r.end}.csv`;
  a.click();
};

export default function AdminReports() {
  const [start, setStart] = useState(`${todayISO().slice(0, 4)}-01-01`);
  const [end, setEnd] = useState(`${todayISO().slice(0, 4)}-12-31`);
  const [r, setR] = useState(null);
  const [expenses, setExpenses] = useState([]);

  const load = () => {
    api.get("/admin/reports", { params: { start, end } }).then((res) => setR(res.data)).catch((e) => toast.error(errMsg(e)));
    api.get("/admin/expenses", { params: { start, end } }).then((res) => setExpenses(res.data));
  };
  useEffect(() => {
    if (start && end) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [start, end]);

  const delExpense = async (id) => {
    await api.delete(`/admin/expenses/${id}`);
    load();
  };

  return (
    <div data-testid="admin-reports-page">
      <PageHeader title="Income & profit" sub="Income counts confirmed bookings (by stay/tour date) and food orders. Profit = income − expenses."
        action={<div className="flex flex-wrap items-end gap-2">
          <Input type="date" value={start} onChange={(e) => setStart(e.target.value)} className="w-40" data-testid="report-start-input" />
          <Input type="date" value={end} onChange={(e) => setEnd(e.target.value)} className="w-40" data-testid="report-end-input" />
          {r && <Button variant="outline" onClick={() => downloadCsv(r, expenses)} data-testid="export-report-btn"><Download className="mr-1.5 h-4 w-4" />Export CSV</Button>}
        </div>} />
      {r && (
        <>
          <div className="mb-6 grid grid-cols-2 divide-x divide-y divide-border overflow-hidden rounded-lg border border-border bg-white md:grid-cols-6 md:divide-y-0" data-testid="report-kpis">
            {[["Rooms", r.room_income, "kpi-rooms"], ["Tours", r.tour_income, "kpi-tours"], ["Food", r.food_income, "kpi-food"], ["Total income", r.income, "kpi-income"], ["Expenses", r.expenses, "kpi-expenses"], ["Net profit", r.profit, "kpi-profit"]].map(([l, v, id]) => (
              <div key={id} className="p-4"><p className="text-xs text-muted-foreground">{l}</p><p className={`mt-1 text-xl font-semibold tabular-nums ${id === "kpi-profit" ? (v >= 0 ? "text-primary" : "text-destructive") : ""}`} data-testid={id}>{inr(v)}</p></div>
            ))}
          </div>
          <div className="mb-6 rounded-lg border border-border bg-white p-4">
            <p className="mb-3 text-sm font-semibold">Monthly income vs expenses</p>
            {r.monthly.length ? (
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={r.monthly}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#dbe0d7" vertical={false} />
                    <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 12 }} tickFormatter={(v) => `₹${v / 1000}k`} />
                    <Tooltip formatter={(v) => inr(v)} />
                    <Legend />
                    <Bar dataKey="income" name="Income" fill="#1b4d3e" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="expenses" name="Expenses" fill="#c06c3a" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : <p className="py-10 text-center text-sm text-muted-foreground">No income or expenses in this period yet.</p>}
          </div>
        </>
      )}
      <div className="rounded-lg border border-border bg-white p-4">
        <p className="mb-3 text-sm font-semibold">Expenses</p>
        <ExpenseForm onAdded={load} />
        <div className="mt-4 divide-y divide-border">
          {expenses.map((x) => (
            <div key={x.id} className="flex items-center gap-3 py-2.5 text-sm" data-testid={`expense-row-${x.id}`}>
              <span className="w-24 tabular-nums">{fmtDate(x.date)}</span><span className="w-40">{x.category}</span><span className="flex-1 text-muted-foreground">{x.description}</span>
              <span className="font-medium tabular-nums">{inr(x.amount)}</span>
              <button aria-label="Delete expense" onClick={() => delExpense(x.id)} className="rounded p-1 text-muted-foreground hover:text-destructive" data-testid={`delete-expense-${x.id}`}><Trash2 className="h-4 w-4" /></button>
            </div>
          ))}
          {!expenses.length && <p className="py-4 text-sm text-muted-foreground">No expenses logged for this period.</p>}
        </div>
      </div>
    </div>
  );
}
