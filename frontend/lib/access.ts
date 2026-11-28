/** Which pages need which role. (The backend enforces the same rules.) */
export function requiredAccess(pathname: string): "admin" | "knowledge" | null {
  const first = "/" + (pathname.split("/")[1] ?? "");
  if (["/users", "/activity", "/departments", "/status", "/archives"].includes(first)) return "admin";
  if (first === "/knowledge") return "knowledge";
  return null;
}
