"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { DialogActions, Field, FormError, Textarea } from "@/components/ui/field";
import { Input, Select } from "@/components/ui/input";
import { updateUser, type UpdateUserInput } from "@/lib/auth-api";
import { dateInputValue, endOfDayIso } from "@/lib/format";
import type { AuthUser, Department, Role } from "@/lib/types";

/** Edit form. Mounted only while open, so it always starts from the current values. */
export function EditUserDialog({
  user,
  departments,
  onClose,
  onSaved,
}: {
  user: AuthUser;
  departments: Department[];
  onClose: () => void;
  onSaved: (user: AuthUser) => void;
}) {
  const [first, setFirst] = useState(user.first_name);
  const [last, setLast] = useState(user.last_name);
  const [department, setDepartment] = useState(String(user.department_id));
  const [designation, setDesignation] = useState(user.designation);
  const [role, setRole] = useState<Role>(user.role);
  const [expires, setExpires] = useState(dateInputValue(user.account_expires_at));
  const [notes, setNotes] = useState(user.notes ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const input: UpdateUserInput = {};
    if (first.trim() !== user.first_name) input.first_name = first.trim();
    if (last.trim() !== user.last_name) input.last_name = last.trim();
    if (Number(department) !== user.department_id) input.department_id = Number(department);
    if (designation.trim() !== user.designation) input.designation = designation.trim();
    if (role !== user.role) input.role = role;
    if (expires !== dateInputValue(user.account_expires_at))
      input.account_expires_at = expires ? endOfDayIso(expires) : null;
    if (notes.trim() !== (user.notes ?? "")) input.notes = notes.trim() || null;

    if (Object.keys(input).length === 0) return onClose();
    setBusy(true);
    setError(null);
    try {
      const { user: saved } = await updateUser(user.user_id, input);
      onSaved(saved);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the changes.");
    } finally {
      setBusy(false);
    }
  }

  // Keep the user's current department in the list even if it was deactivated.
  const options = departments.filter((d) => d.is_active || d.department_id === user.department_id);

  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="max-w-xl">
        <DialogTitle>Edit user</DialogTitle>
        <DialogDescription>
          Employee number {user.employee_no} is the login name and cannot be changed.
        </DialogDescription>
        <form onSubmit={submit} className="mt-4 grid gap-4 sm:grid-cols-2" noValidate>
          <Field label="First name" htmlFor="eu-first" error={first.trim() ? null : "Enter the first name."}>
            <Input id="eu-first" dir="auto" required value={first} onChange={(e) => setFirst(e.target.value)} />
          </Field>
          <Field label="Last name" htmlFor="eu-last" error={last.trim() ? null : "Enter the last name."}>
            <Input id="eu-last" dir="auto" required value={last} onChange={(e) => setLast(e.target.value)} />
          </Field>
          <Field label="Department" htmlFor="eu-dept">
            <Select id="eu-dept" className="w-full" value={department} onChange={(e) => setDepartment(e.target.value)}>
              {options.map((d) => (
                <option key={d.department_id} value={d.department_id}>{d.name}</option>
              ))}
            </Select>
          </Field>
          <Field label="Designation" htmlFor="eu-des" error={designation.trim() ? null : "Enter the designation."}>
            <Input id="eu-des" dir="auto" required value={designation} onChange={(e) => setDesignation(e.target.value)} />
          </Field>
          <Field label="Role" htmlFor="eu-role">
            <Select id="eu-role" className="w-full" value={role} onChange={(e) => setRole(e.target.value as Role)}>
              <option value="USER">User</option>
              <option value="ADMIN">Administrator</option>
            </Select>
          </Field>
          <Field label="Account expires on" htmlFor="eu-exp" hint="Leave empty for no expiry.">
            <Input id="eu-exp" type="date" value={expires} onChange={(e) => setExpires(e.target.value)} />
          </Field>
          <div className="sm:col-span-2">
            <Field label="Notes" htmlFor="eu-notes">
              <Textarea id="eu-notes" rows={3} maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)} />
            </Field>
          </div>
          <FormError message={error} className="sm:col-span-2" />
          <DialogActions className="sm:col-span-2">
            <Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
            <Button type="submit" disabled={busy || !first.trim() || !last.trim() || !designation.trim()}>
              {busy && <Loader2 className="animate-spin" />} Save changes
            </Button>
          </DialogActions>
        </form>
      </DialogContent>
    </Dialog>
  );
}
