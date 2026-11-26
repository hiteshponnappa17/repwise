"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SelectNative } from "@/components/ui/select-native";
import { Textarea } from "@/components/ui/textarea";

export type ExpenseCategoryOption = { value: string; label: string };

export function ExpenseForm({ categories }: { categories: ExpenseCategoryOption[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    description: "",
    category: categories[0]?.value ?? "RENT",
    amount: "",
    paymentDate: new Date().toISOString().slice(0, 10),
    method: "CASH",
    notes: "",
  });

  const set = (key: keyof typeof form) => (value: string) =>
    setForm((current) => ({ ...current, [key]: value }));

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const response = await fetch("/api/expenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          description: form.description,
          category: form.category,
          amount: form.amount,
          paymentDate: form.paymentDate,
          method: form.method,
          notes: form.notes,
          status: "PAID",
          type: "ONE_TIME",
        }),
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        throw new Error(payload.error ?? "Could not save the expense");
      }
      setForm((current) => ({ ...current, description: "", amount: "", notes: "" }));
      setOpen(false);
      router.refresh();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Could not save");
    } finally {
      setSaving(false);
    }
  }

  if (!open) {
    return (
      <Button onClick={() => setOpen(true)}>
        <Plus className="mr-2 h-4 w-4" />
        Add expense
      </Button>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-4 rounded-lg border bg-card p-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Label htmlFor="expense-description">Description</Label>
          <Input
            id="expense-description"
            className="mt-1"
            required
            value={form.description}
            onChange={(event) => set("description")(event.target.value)}
            placeholder="October electricity bill"
          />
        </div>
        <div>
          <Label htmlFor="expense-category">Category</Label>
          <SelectNative
            id="expense-category"
            className="mt-1"
            value={form.category}
            onChange={(event) => set("category")(event.target.value)}
          >
            {categories.map((category) => (
              <option key={category.value} value={category.value}>
                {category.label}
              </option>
            ))}
          </SelectNative>
        </div>
        <div>
          <Label htmlFor="expense-amount">Amount (₹)</Label>
          <Input
            id="expense-amount"
            className="mt-1"
            type="number"
            min="1"
            step="0.01"
            required
            value={form.amount}
            onChange={(event) => set("amount")(event.target.value)}
          />
        </div>
        <div>
          <Label htmlFor="expense-date">Date</Label>
          <Input
            id="expense-date"
            className="mt-1"
            type="date"
            required
            value={form.paymentDate}
            onChange={(event) => set("paymentDate")(event.target.value)}
          />
        </div>
        <div>
          <Label htmlFor="expense-method">Paid by</Label>
          <SelectNative
            id="expense-method"
            className="mt-1"
            value={form.method}
            onChange={(event) => set("method")(event.target.value)}
          >
            <option value="CASH">Cash</option>
            <option value="UPI">UPI</option>
            <option value="BANK_TRANSFER">Bank transfer</option>
            <option value="CARD">Card</option>
            <option value="CHEQUE">Cheque</option>
          </SelectNative>
        </div>
        <div className="sm:col-span-2">
          <Label htmlFor="expense-notes">Notes</Label>
          <Textarea
            id="expense-notes"
            className="mt-1"
            rows={2}
            value={form.notes}
            onChange={(event) => set("notes")(event.target.value)}
          />
        </div>
      </div>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <div className="flex gap-2">
        <Button type="submit" disabled={saving}>
          {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
          Save expense
        </Button>
        <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
