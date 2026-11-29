"use client";

import { useState } from "react";
import { Building2, CheckCircle2, CircleSlash, Loader2, Pencil, Plus, Power } from "lucide-react";
import { PageContainer, PageHeader } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { EmptyState, ErrorNotice, LoadingRows } from "@/components/ui/empty-state";
import { DialogActions, Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { RowMenu } from "@/components/ui/row-menu";
import { StatusPill } from "@/components/ui/status-badge";
import { DataTable, Td, Th, Truncate } from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import { useLoad } from "@/hooks/use-load";
import { createDepartment, listDepartments, updateDepartment } from "@/lib/auth-api";
import { formatNumber } from "@/lib/format";
import type { Department } from "@/lib/types";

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
          <Field label="Name" htmlFor="dept-name" error={error}>
            <Input
              id="dept-name"
              dir="auto"
              autoFocus
              maxLength={150}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setError(null);
              }}
            />
          </Field>
          <DialogActions>
            <Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
            <Button type="submit" disabled={busy || !name.trim()}>
              {busy && <Loader2 className="animate-spin" />} {department ? "Save" : "Add"}
            </Button>
          </DialogActions>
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

      {list.error && <ErrorNotice className="mb-4" title="Could not load departments" message={list.error} onRetry={list.reload} />}
      {!list.data && !list.error && <LoadingRows label="Loading departments" rows={3} />}

      {list.data && (
        <Card className="overflow-clip">
          {list.data.length === 0 ? (
            <EmptyState icon={Building2} title="No departments yet" description="Add the first department."
              action={<Button onClick={() => setDialog({ department: null })}><Plus /> Add department</Button>} />
          ) : (
            <DataTable
              caption="Departments"
              minWidth={480}
              head={
                <>
                  <Th className="w-full">Name</Th>
                  <Th numeric>Users</Th>
                  <Th>Status</Th>
                  <Th numeric><span className="sr-only">Actions</span></Th>
                </>
              }
            >
              {list.data.map((d) => (
                <tr key={d.department_id}>
                  <Td><Truncate text={d.name} className="max-w-[32rem] font-medium" /></Td>
                  <Td numeric>{formatNumber(d.user_count ?? 0)}</Td>
                  <Td>
                    <StatusPill tone={d.is_active ? "success" : "neutral"} icon={d.is_active ? CheckCircle2 : CircleSlash}>
                      {d.is_active ? "Active" : "Inactive"}
                    </StatusPill>
                  </Td>
                  <Td numeric>
                    <RowMenu
                      label={`Actions for ${d.name}`}
                      actions={[
                        { label: "Rename", icon: Pencil, onSelect: () => setDialog({ department: d }) },
                        {
                          label: d.is_active ? "Deactivate" : "Activate",
                          icon: Power,
                          disabled: busyId === d.department_id,
                          onSelect: () => void toggle(d),
                        },
                      ]}
                    />
                  </Td>
                </tr>
              ))}
            </DataTable>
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
