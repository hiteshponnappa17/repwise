"use client";

import { useState } from "react";
import { useSession } from "next-auth/react";
import { Download, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SelectNative } from "@/components/ui/select-native";

const DATASETS = [
  { value: "payments", label: "Payments" },
  { value: "expenses", label: "Expenses" },
  { value: "renewals", label: "Renewals" },
  { value: "leads", label: "Leads" },
  { value: "trainers", label: "Trainers" },
] as const;

export function BusinessExportPanel() {
  const { data: session } = useSession();
  const isAdmin = session?.user?.role === "ADMIN";
  const [dataset, setDataset] = useState<string>("payments");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function download() {
    setDownloading(true);
    setError(null);
    try {
      const query = new URLSearchParams({ dataset });
      if (from) query.append("from", from);
      if (to) query.append("to", to);
      const response = await fetch(`/api/export/data?${query.toString()}`);
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        throw new Error(payload.error ?? "Export failed");
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `repwise-${dataset}-${new Date().toISOString().slice(0, 10)}.xlsx`;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (downloadError) {
      setError(downloadError instanceof Error ? downloadError.message : "Export failed");
    } finally {
      setDownloading(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Business exports</CardTitle>
        <CardDescription>
          Payments, expenses, renewals, leads and trainers. Administrator only.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <Label htmlFor="export-dataset">Dataset</Label>
            <SelectNative
              id="export-dataset"
              className="mt-1"
              value={dataset}
              onChange={(event) => setDataset(event.target.value)}
            >
              {DATASETS.map((entry) => (
                <option key={entry.value} value={entry.value}>
                  {entry.label}
                </option>
              ))}
            </SelectNative>
          </div>
          <div>
            <Label htmlFor="export-from">From</Label>
            <Input
              id="export-from"
              className="mt-1"
              type="date"
              value={from}
              onChange={(event) => setFrom(event.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="export-to">To</Label>
            <Input
              id="export-to"
              className="mt-1"
              type="date"
              value={to}
              onChange={(event) => setTo(event.target.value)}
            />
          </div>
        </div>
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        <Button onClick={download} disabled={downloading || !isAdmin}>
          {downloading ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <Download className="mr-2 h-4 w-4" />
          )}
          Download {dataset}
        </Button>
        {!isAdmin ? (
          <p className="text-xs text-muted-foreground">
            Your role can export members but not financial or trainer data.
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}
