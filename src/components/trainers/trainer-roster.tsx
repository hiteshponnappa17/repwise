"use client";

import { useState } from "react";
import useSWR from "swr";
import { toast } from "sonner";
import { Loader2, Pencil, Plus, Trash2, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type Trainer = {
  id: string;
  name: string;
  contactNumber: string;
  commissionRate: number | null;
  isActive: boolean;
  activeClients: number;
};

const fetcher = async (url: string) => {
  const response = await fetch(url, { cache: "no-store" });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error ?? "Could not load trainers");
  return data;
};

type FormState = {
  name: string;
  contactNumber: string;
  commissionRate: string;
  password: string;
  isActive: boolean;
};

const emptyForm: FormState = {
  name: "",
  contactNumber: "",
  commissionRate: "10",
  password: "",
  isActive: true,
};

export function TrainerRoster() {
  const { data, isLoading, mutate } = useSWR<{ trainers: Trainer[] }>(
    "/api/trainers",
    fetcher,
  );
  const trainers = data?.trainers ?? [];

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Trainer | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [issuedPassword, setIssuedPassword] = useState<string | null>(null);

  function set(key: keyof FormState, value: string | boolean) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function openAdd() {
    setEditing(null);
    setForm(emptyForm);
    setError(null);
    setIssuedPassword(null);
    setOpen(true);
  }

  function openEdit(trainer: Trainer) {
    setEditing(trainer);
    setForm({
      name: trainer.name,
      contactNumber: trainer.contactNumber,
      commissionRate:
        trainer.commissionRate === null ? "" : String(trainer.commissionRate),
      password: "",
      isActive: trainer.isActive,
    });
    setError(null);
    setIssuedPassword(null);
    setOpen(true);
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const payload: Record<string, unknown> = {
        name: form.name.trim(),
        contactNumber: form.contactNumber.trim(),
        commissionRate: Number(form.commissionRate || 0),
        isActive: form.isActive,
      };
      if (form.password.trim()) payload.password = form.password.trim();

      const response = await fetch(
        editing ? `/api/trainers/${editing.id}` : "/api/trainers",
        {
          method: editing ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(result.error ?? "Could not save the trainer");
      }

      await mutate();
      if (result.temporaryPassword) {
        setIssuedPassword(result.temporaryPassword as string);
      } else {
        setOpen(false);
        toast.success(editing ? "Trainer updated" : "Trainer added");
      }
    } catch (submitError) {
      setError(
        submitError instanceof Error ? submitError.message : "Could not save the trainer",
      );
    } finally {
      setSaving(false);
    }
  }

  async function remove(trainer: Trainer) {
    if (
      !confirm(
        `Remove ${trainer.name} from the trainer roster? Their staff login and commission history stay intact.`,
      )
    ) {
      return;
    }
    try {
      const response = await fetch(`/api/trainers/${trainer.id}`, { method: "DELETE" });
      if (!response.ok) {
        const result = await response.json().catch(() => ({}));
        throw new Error(result.error ?? "Could not remove the trainer");
      }
      await mutate();
      toast.success("Trainer removed from roster");
    } catch (removeError) {
      toast.error(
        removeError instanceof Error ? removeError.message : "Could not remove the trainer",
      );
    }
  }

  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <CardTitle className="flex items-center gap-2 text-lg">
            <UserRound className="h-5 w-5" />
            Trainers
          </CardTitle>
          <CardDescription>
            Add trainers, set their commission rate, and manage the roster
          </CardDescription>
        </div>
        <Button onClick={openAdd}>
          <Plus className="mr-2 h-4 w-4" />
          Add trainer
        </Button>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading trainers…
          </div>
        ) : trainers.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No trainers yet. Use <span className="font-medium">Add trainer</span> to create
            one.
          </p>
        ) : (
          <ul className="divide-y rounded-lg border">
            {trainers.map((trainer) => (
              <li
                key={trainer.id}
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="font-medium">
                    {trainer.name}
                    {!trainer.isActive ? (
                      <span className="ml-2 rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                        Inactive
                      </span>
                    ) : null}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {trainer.contactNumber} · {trainer.activeClients} client
                    {trainer.activeClients === 1 ? "" : "s"} ·{" "}
                    {trainer.commissionRate === null
                      ? "no commission rate"
                      : `${trainer.commissionRate}% commission`}
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" onClick={() => openEdit(trainer)}>
                    <Pencil className="mr-2 h-4 w-4" />
                    Manage
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => remove(trainer)}>
                    <Trash2 className="mr-2 h-4 w-4" />
                    Remove
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>

      <Dialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) setIssuedPassword(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? "Manage trainer" : "Add trainer"}</DialogTitle>
            <DialogDescription>
              Trainers are staff accounts flagged for commission tracking.
            </DialogDescription>
          </DialogHeader>

          {issuedPassword ? (
            <div className="space-y-3">
              <p className="text-sm text-muted-foreground">
                Trainer added. Share this temporary password — it is shown only once.
              </p>
              <p className="rounded-md border bg-muted px-3 py-2 font-mono text-sm">
                {issuedPassword}
              </p>
              <DialogFooter>
                <Button onClick={() => setOpen(false)}>Done</Button>
              </DialogFooter>
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-3">
              <div>
                <Label htmlFor="trainer-name">Full name</Label>
                <Input
                  id="trainer-name"
                  className="mt-1"
                  required
                  value={form.name}
                  onChange={(event) => set("name", event.target.value)}
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label htmlFor="trainer-phone">Contact number</Label>
                  <Input
                    id="trainer-phone"
                    className="mt-1"
                    required
                    inputMode="numeric"
                    maxLength={10}
                    pattern="\d{10}"
                    value={form.contactNumber}
                    onChange={(event) => set("contactNumber", event.target.value)}
                  />
                </div>
                <div>
                  <Label htmlFor="trainer-rate">Commission rate (%)</Label>
                  <Input
                    id="trainer-rate"
                    className="mt-1"
                    type="number"
                    min="0"
                    max="100"
                    step="0.5"
                    required
                    value={form.commissionRate}
                    onChange={(event) => set("commissionRate", event.target.value)}
                  />
                </div>
              </div>
              <div>
                <Label htmlFor="trainer-password">
                  {editing ? "Reset password (optional)" : "Password (optional)"}
                </Label>
                <Input
                  id="trainer-password"
                  className="mt-1"
                  type="password"
                  minLength={8}
                  placeholder="Leave blank to generate a temporary password"
                  value={form.password}
                  onChange={(event) => set("password", event.target.value)}
                />
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(event) => set("isActive", event.target.checked)}
                />
                Active
              </label>

              {error ? <p className="text-sm text-destructive">{error}</p> : null}

              <DialogFooter>
                <Button type="submit" disabled={saving}>
                  {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                  {editing ? "Save changes" : "Add trainer"}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </Card>
  );
}
