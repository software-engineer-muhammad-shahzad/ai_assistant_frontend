"use client";

import { useState } from "react";
import { Check, Copy, Dices, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input, Select } from "@/components/ui/input";
import { createUser } from "@/lib/auth-api";
import { copyText, generatePassword } from "@/lib/password";
import type { AuthUser, Department, Role } from "@/lib/types";

const EMPLOYEE_NO = /^[a-z0-9][a-z0-9._@-]{2,49}$/i;

/** End of the chosen day (local time) as an ISO string. */
export function endOfDayIso(date: string): string {
  return new Date(`${date}T23:59:59`).toISOString();
}

function Field({ label, htmlFor, children, hint }: { label: string; htmlFor: string; children: React.ReactNode; hint?: string }) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-medium">{label}</label>
      {children}
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function CreateUserDialog({
  open,
  departments,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  departments: Department[];
  onOpenChange: (open: boolean) => void;
  /** Called with the new user and the temporary password that was set. */
  onCreated: (user: AuthUser, password: string) => void;
}) {
  const [first, setFirst] = useState("");
  const [last, setLast] = useState("");
  const [employeeNo, setEmployeeNo] = useState("");
  const [department, setDepartment] = useState("");
  const [designation, setDesignation] = useState("");
  const [role, setRole] = useState<Role>("USER");
  const [password, setPassword] = useState("");
  const [expires, setExpires] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const active = departments.filter((d) => d.is_active);

  function reset() {
    setFirst(""); setLast(""); setEmployeeNo(""); setDepartment(""); setDesignation("");
    setRole("USER"); setPassword(""); setExpires(""); setError(null);
  }

  function problem(): string | null {
    if (!EMPLOYEE_NO.test(employeeNo.trim()))
      return "Employee number: 3-50 characters; letters, numbers and . _ @ - only.";
    if (!department) return "Choose a department.";
    if (password.length < 10 || !/\p{L}/u.test(password) || !/\d/.test(password))
      return "The temporary password needs at least 10 characters with letters and numbers.";
    return null;
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const p = problem();
    if (p) return setError(p);
    setBusy(true);
    setError(null);
    try {
      const { user } = await createUser({
        employee_no: employeeNo.trim(),
        first_name: first.trim(),
        last_name: last.trim(),
        department_id: Number(department),
        designation: designation.trim(),
        role,
        password,
        account_expires_at: expires ? endOfDayIso(expires) : null,
      });
      const used = password;
      reset();
      onOpenChange(false);
      onCreated(user, used);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create the user.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <DialogContent className="max-h-[90dvh] max-w-xl overflow-y-auto">
        <DialogTitle>Add user</DialogTitle>
        <DialogDescription>
          The user logs in with the employee number and must choose a new password at the first login.
        </DialogDescription>

        <form onSubmit={submit} className="mt-4 grid gap-4 sm:grid-cols-2" noValidate>
          <Field label="First name" htmlFor="cu-first">
            <Input id="cu-first" required value={first} onChange={(e) => setFirst(e.target.value)} />
          </Field>
          <Field label="Last name" htmlFor="cu-last">
            <Input id="cu-last" required value={last} onChange={(e) => setLast(e.target.value)} />
          </Field>
          <Field label="Employee number" htmlFor="cu-emp" hint="This is the login name.">
            <Input id="cu-emp" required autoCapitalize="none" value={employeeNo} onChange={(e) => setEmployeeNo(e.target.value)} />
          </Field>
          <Field label="Department" htmlFor="cu-dept">
            <Select id="cu-dept" required className="w-full" value={department} onChange={(e) => setDepartment(e.target.value)}>
              <option value="">Choose…</option>
              {active.map((d) => (
                <option key={d.department_id} value={d.department_id}>{d.name}</option>
              ))}
            </Select>
          </Field>
          <Field label="Designation" htmlFor="cu-des">
            <Input id="cu-des" required value={designation} onChange={(e) => setDesignation(e.target.value)} />
          </Field>
          <Field label="Role" htmlFor="cu-role">
            <Select id="cu-role" className="w-full" value={role} onChange={(e) => setRole(e.target.value as Role)}>
              <option value="USER">User</option>
              <option value="ADMIN">Administrator</option>
            </Select>
          </Field>
          <div className="sm:col-span-2">
            <Field label="Temporary password" htmlFor="cu-pw" hint="At least 10 characters with letters and numbers.">
              <div className="flex gap-2">
                <Input id="cu-pw" required autoComplete="off" spellCheck={false} value={password} onChange={(e) => setPassword(e.target.value)} className="font-mono" />
                <Button variant="secondary" onClick={() => setPassword(generatePassword())}>
                  <Dices /> Generate
                </Button>
                <Button
                  variant="secondary"
                  disabled={!password}
                  aria-label="Copy password"
                  onClick={async () => {
                    setCopied(await copyText(password));
                    setTimeout(() => setCopied(false), 2000);
                  }}
                >
                  {copied ? <Check /> : <Copy />}
                </Button>
              </div>
            </Field>
          </div>
          <div className="sm:col-span-2">
            <Field label="Account expires on (optional)" htmlFor="cu-exp" hint="For contractors. After this day the account cannot log in.">
              <Input id="cu-exp" type="date" className="sm:w-56" value={expires} onChange={(e) => setExpires(e.target.value)} />
            </Field>
          </div>

          {error && (
            <p role="alert" className="rounded-md border border-danger/30 bg-danger-bg px-3 py-2 text-sm text-danger sm:col-span-2">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2 sm:col-span-2">
            <Button variant="secondary" onClick={() => onOpenChange(false)} disabled={busy}>Cancel</Button>
            <Button type="submit" disabled={busy || !first.trim() || !last.trim() || !designation.trim() || !employeeNo.trim() || !password}>
              {busy && <Loader2 className="animate-spin" />} Create user
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
