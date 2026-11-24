"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, DatabaseBackup, Loader2, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

type BackupFile = {
  name: string;
  sizeBytes: number;
  createdAt: string;
};

type BackupStatus = {
  enabled: boolean;
  backupDir: string;
  retentionDays: number;
  lastRun: string | null;
  lastSuccess: string | null;
  lastError: string | null;
  lastFile: string | null;
  lastSizeBytes: number | null;
  backups: BackupFile[];
};

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatTime(value: string | null) {
  if (!value) return "Never";
  return new Date(value).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export function BackupPanel() {
  const [status, setStatus] = useState<BackupStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await fetch("/api/admin/backups", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Failed to load backup status");
        return;
      }
      setStatus(data);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const runBackup = async () => {
    setRunning(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/backups", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Backup failed");
        toast.error(data.error ?? "Backup failed");
        return;
      }
      setStatus(data.status);
      toast.success("Database backup completed");
    } catch {
      setError("Backup request failed");
      toast.error("Backup request failed");
    } finally {
      setRunning(false);
    }
  };

  if (loading) {
    return (
      <Card>
        <CardContent className="flex h-32 items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <DatabaseBackup className="h-5 w-5" />
            Database backups
          </CardTitle>
          <CardDescription>
            Daily PostgreSQL dumps with a {status?.retentionDays ?? 14}-day retention
            policy. Store backups on separate storage from the production database.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {error ? (
            <div className="flex items-start gap-2 rounded-lg border border-destructive/50 bg-destructive/10 px-4 py-3 text-sm text-destructive">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-lg border p-3">
              <p className="text-xs text-muted-foreground">Last successful backup</p>
              <p className="mt-1 text-sm font-medium">
                {formatTime(status?.lastSuccess ?? null)}
              </p>
            </div>
            <div className="rounded-lg border p-3">
              <p className="text-xs text-muted-foreground">Backup location</p>
              <p className="mt-1 truncate text-sm font-medium" title={status?.backupDir}>
                {status?.backupDir ?? "—"}
              </p>
            </div>
            <div className="rounded-lg border p-3">
              <p className="text-xs text-muted-foreground">Stored backups</p>
              <p className="mt-1 text-sm font-medium">{status?.backups.length ?? 0}</p>
            </div>
          </div>

          {status?.lastError ? (
            <div className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p className="font-medium">Last backup failed</p>
                <p className="text-xs text-muted-foreground break-words">
                  {status.lastError}
                </p>
              </div>
            </div>
          ) : status?.lastSuccess ? (
            <div className="flex items-center gap-2 text-sm text-green-700 dark:text-green-400">
              <CheckCircle2 className="h-4 w-4" />
              Latest backup completed successfully.
            </div>
          ) : null}

          <div className="flex flex-wrap gap-2">
            <Button onClick={runBackup} disabled={running}>
              {running ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <DatabaseBackup className="mr-2 h-4 w-4" />
              )}
              Back up now
            </Button>
            <Button variant="outline" onClick={load} disabled={running}>
              <RefreshCw className="mr-2 h-4 w-4" />
              Refresh status
            </Button>
          </div>

          <p className="text-xs text-muted-foreground">
            Scheduled runs: configure <code>BACKUP_SCHEDULE_CRON</code> on the host to call{" "}
            <code>npm run db:backup</code>. See <code>docs/BACKUP_RESTORE.md</code> for
            restore and verification steps.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Recent backup files</CardTitle>
          <CardDescription>
            Files are listed for operational visibility. They are never downloadable
            through the web API.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {status?.backups.length ? (
            <ul className="divide-y rounded-lg border">
              {status.backups.slice(0, 10).map((file) => (
                <li
                  key={file.name}
                  className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm"
                >
                  <div>
                    <p className="font-medium">{file.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {formatTime(file.createdAt)}
                    </p>
                  </div>
                  <Badge variant="secondary">{formatBytes(file.sizeBytes)}</Badge>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">
              No backups yet. Run a manual backup to verify the backup path and
              pg_dump installation.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
