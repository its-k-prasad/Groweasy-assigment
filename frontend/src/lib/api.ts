import type { ImportResponse } from "@/types/crm";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export async function importCsv(file: File): Promise<ImportResponse> {
  const formData = new FormData();
  formData.append("file", file);

  const response = await fetch(`${API_URL}/api/imports`, {
    method: "POST",
    body: formData,
  });

  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    throw new Error(payload?.detail || "Import failed. Please try again.");
  }

  return response.json();
}
