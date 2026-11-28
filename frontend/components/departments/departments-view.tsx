"use client";

import { useState } from "react";
import { Building2, Loader2, Pencil, Plus, Power } from "lucide-react";
import { PageContainer, PageHeader } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { Card, Skeleton } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { EmptyState, ErrorNotice } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { useLoad } from "@/hooks/use-load";
import { createDepartment, listDepartments, updateDepartment } from "@/lib/auth-api";
import type { Department } from "@/lib/types";
import { cn } from "@/lib/utils";

/** Add (department = null) or rename a department. */
function NameDialog({
  department,
  onClose,
  onSaved,
}: {
  department: Department | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(department?.name ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (department) await updateDepartment(department.department_id, { name: name.trim() });
      else await createDepartment(name.trim());
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent>
        <DialogTitle>{department ? "Rename department" : "Add department"}</DialogTitle>
        <DialogDescription>Departments are used to group users and to filter the activity log.</DialogDescription>
        <form onSubmit={submit} className="mt-4 space-y-4" noValidate>
          <div>
            <label htmlFor="dept-name" className="mb-1.5 block text-sm font-medium">Name</label>
            <Input id="dept-name" autoFocus maxLength={150} value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          {error && <p role="alert" className="rounded-md border border-danger/30 bg-danger-bg px-3 py-2 text-sm text-danger">{error}</p>}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
            <Button type="submit" disabled={busy || !name.trim()}>
              {busy && <Loader2 className="animate-spin" />} {department ? "Save" : "Add"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function DepartmentsView() {
  const toast = useToast();
  const list = useLoad(listDepartments, "departments");
  const [dialog, setDialog] = useState<{ department: Department | null } | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  async function toggle(d: Department) {
    setBusyId(d.department_id);
    try {
      await updateDepartment(d.department_id, { is_active: !d.is_active });
      toast.success(`“${d.name}” is now ${d.is_active ? "inactive" : "active"}.`);
      list.reload();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not change the department.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <PageContainer>
      <PageHeader
        title="Departments"
        description="Inactive departments cannot be chosen for new users."
        actions={<Button onClick={() => setDialog({ department: null })}><Plus /> Add department</Button>}
      />

      {list.error && (
        <ErrorNotice title="Could not load departments" message={list.error}
          action={<Button variant="secondary" size="sm" onClick={list.reload}>Try again</Button>} />
      )}
      {!list.data && !list.error && (
        <Card className="space-y-3 p-4" aria-busy="true" aria-label="Loading departments">
          {[0, 1, 2].map((i) => <Skeleton key={i} className="h-11" />)}
        </Card>
      )}

      {list.data && (
        <Card className="overflow-hidden">
          {list.data.length === 0 ? (
            <EmptyState icon={Building2} title="No departments yet" description="Add the first department."
              action={<Button onClick={() => setDialog({ department: null })}><Plus /> Add department</Button>} />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] text-sm">
                <caption className="sr-only">Departments</caption>
                <thead>
                  <tr className="border-b border-border bg-surface-muted text-left text-muted-foreground">
                    <th scope="col" className="px-4 py-2.5 font-medium">Name</th>
                    <th scope="col" className="px-4 py-2.5 text-right font-medium">Users</th>
                    <th scope="col" className="px-4 py-2.5 font-medium">Status</th>
                    <th scope="col" className="px-4 py-2.5 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {list.data.map((d) => (
                    <tr key={d.department_id} className="border-b border-border last:border-0">
                      <td className="px-4 py-3 font-medium">{d.name}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{d.user_count ?? 0}</td>
                      <td className="px-4 py-3">
                        <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-medium", d.is_active ? "bg-success-bg text-success" : "bg-surface-muted text-muted-foreground")}>
                          {d.is_active ? "Active" : "Inactive"}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-1">
                          <Button variant="ghost" size="sm" onClick={() => setDialog({ department: d })} aria-label={`Rename ${d.name}`}>
                            <Pencil /> Rename
                          </Button>
                          <Button variant="ghost" size="sm" disabled={busyId === d.department_id} onClick={() => toggle(d)}
                            aria-label={`${d.is_active ? "Deactivate" : "Activate"} ${d.name}`}>
                            <Power /> {d.is_active ? "Deactivate" : "Activate"}
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {dialog && (
        <NameDialog
          department={dialog.department}
          onClose={() => setDialog(null)}
          onSaved={() => {
            toast.success(dialog.department ? "Department renamed." : "Department added.");
            setDialog(null);
            list.reload();
          }}
        />
      )}
    </PageContainer>
  );
}
