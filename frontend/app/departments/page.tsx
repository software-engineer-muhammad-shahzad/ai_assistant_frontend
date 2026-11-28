import type { Metadata } from "next";
import { DepartmentsView } from "@/components/departments/departments-view";

export const metadata: Metadata = { title: "Departments · Safety Assistant" };

export default function Page() {
  return <DepartmentsView />;
}
