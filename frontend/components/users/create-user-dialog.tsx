"use client";

import { useState } from "react";
import { Check, Copy, Dices, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { DialogActions, Field, FormError } from "@/components/ui/field";
import { Input, Select } from "@/components/ui/input";
import { createUser } from "@/lib/auth-api";
import { copyText } from "@/lib/clipboard";
import { generatePassword } from "@/lib/password";
import { endOfDayIso } from "@/lib/format";
import type { AuthUser, Department, Role } from "@/lib/types";

const EMPLOYEE_NO = /^[a-z0-9][a-z0-9._@-]{2,49}$/i;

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
  const [error, setError] = useState<string | null>(null); // from the server
  const [tried, setTried] = useState(false); // "Create user" was pressed: every wrong field says so
  const [left, setLeft] = useState<Record<string, boolean>>({}); // a field says so once it was left

  const active = departments.filter((d) => d.is_active);

  function reset() {
    setFirst(""); setLast(""); setEmployeeNo(""); setDepartment(""); setDesignation("");
    setRole("USER"); setPassword(""); setExpires(""); setError(null); setTried(false); setLeft({});
  }

  // Same rules as the backend.
  const problems = {
    first: first.trim() ? null : "Enter the first name.",
    last: last.trim() ? null : "Enter the last name.",
    employeeNo: EMPLOYEE_NO.test(employeeNo.trim()) ? null : "3-50 characters; letters, numbers and . _ @ - only.",
    department: department ? null : "Choose a department.",
    designation: designation.trim() ? null : "Enter the designation.",
    password:
      password.length >= 10 && /\p{L}/u.test(password) && /\d/.test(password)
        ? null
        : "At least 10 characters, with letters and numbers.",
  };
  const shown = (name: keyof typeof problems) => (tried || left[name] ? problems[name] : null);
  const leave = (name: keyof typeof problems) => () => setLeft((l) => ({ ...l, [name]: true }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setTried(true);
    if (Object.values(problems).some(Boolean)) return;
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
      <DialogContent className="max-w-xl">
        <DialogTitle>Add user</DialogTitle>
        <DialogDescription>
          The user logs in with the employee number and must choose a new password at the first login.
        </DialogDescription>

        <form onSubmit={submit} className="mt-4 grid gap-4 sm:grid-cols-2" noValidate>
          <Field label="First name" htmlFor="cu-first" error={shown("first")}>
            <Input id="cu-first" dir="auto" required value={first} onBlur={leave("first")} onChange={(e) => setFirst(e.target.value)} />
          </Field>
          <Field label="Last name" htmlFor="cu-last" error={shown("last")}>
            <Input id="cu-last" dir="auto" required value={last} onBlur={leave("last")} onChange={(e) => setLast(e.target.value)} />
          </Field>
          <Field label="Employee number" htmlFor="cu-emp" hint="This is the login name." error={shown("employeeNo")}>
            <Input id="cu-emp" required autoCapitalize="none" value={employeeNo} onBlur={leave("employeeNo")} onChange={(e) => setEmployeeNo(e.target.value)} />
          </Field>
          <Field label="Department" htmlFor="cu-dept" error={shown("department")}>
            <Select id="cu-dept" required className="w-full" value={department} onBlur={leave("department")} onChange={(e) => setDepartment(e.target.value)}>
              <option value="">Choose…</option>
              {active.map((d) => (
                <option key={d.department_id} value={d.department_id}>{d.name}</option>
              ))}
            </Select>
          </Field>
          <Field label="Designation" htmlFor="cu-des" error={shown("designation")}>
            <Input id="cu-des" dir="auto" required value={designation} onBlur={leave("designation")} onChange={(e) => setDesignation(e.target.value)} />
          </Field>
          <Field label="Role" htmlFor="cu-role">
            <Select id="cu-role" className="w-full" value={role} onChange={(e) => setRole(e.target.value as Role)}>
              <option value="USER">User</option>
              <option value="ADMIN">Administrator</option>
            </Select>
          </Field>
          <div className="sm:col-span-2">
            <Field label="Temporary password" htmlFor="cu-pw" hint="At least 10 characters with letters and numbers." error={shown("password")}>
              <div className="flex gap-2">
                <Input id="cu-pw" required autoComplete="off" spellCheck={false} aria-invalid={shown("password") ? true : undefined} value={password} onBlur={leave("password")} onChange={(e) => setPassword(e.target.value)} className="font-mono" />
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

          <FormError message={error} className="sm:col-span-2" />

          {/* Pressing a button must not first "leave" a field: its message would push the button away from the pointer. */}
          <DialogActions className="sm:col-span-2" onMouseDown={(e) => e.preventDefault()}>
            <Button variant="secondary" onClick={() => onOpenChange(false)} disabled={busy}>Cancel</Button>
            <Button type="submit" disabled={busy || !first.trim() || !last.trim() || !designation.trim() || !employeeNo.trim() || !password}>
              {busy && <Loader2 className="animate-spin" />} Create user
            </Button>
          </DialogActions>
        </form>
      </DialogContent>
    </Dialog>
  );
}
