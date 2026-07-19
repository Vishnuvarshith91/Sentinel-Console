const API_BASE = "http://localhost:8000/api";

export async function fetchJson(url: string, options?: RequestInit) {
  const res = await fetch(url, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options?.headers || {}),
    },
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `HTTP error! status: ${res.status}`);
  }
  return res.json();
}

// --- Supervisor Templates ---
export async function getSupervisors() {
  return fetchJson(`${API_BASE}/supervisors`);
}

export async function getSupervisor(id: string) {
  return fetchJson(`${API_BASE}/supervisors/${id}`);
}

export async function createSupervisor(name: string, systemPrompt: string) {
  return fetchJson(`${API_BASE}/supervisors`, {
    method: "POST",
    body: JSON.stringify({ name, system_prompt: systemPrompt }),
  });
}

// --- Order Supervisor Runs ---
export async function getRuns() {
  return fetchJson(`${API_BASE}/runs`);
}

export async function createRun(supervisorId: string, orderId?: string, customerName?: string) {
  return fetchJson(`${API_BASE}/runs`, {
    method: "POST",
    body: JSON.stringify({
      supervisor_id: supervisorId,
      order_id: orderId || null,
      customer_name: customerName || null,
    }),
  });
}

export async function getRunDetails(runId: string) {
  return fetchJson(`${API_BASE}/runs/${runId}`);
}

export async function getRunActivities(runId: string) {
  return fetchJson(`${API_BASE}/runs/${runId}/activities`);
}

export async function sendRunEvent(runId: string, eventType: string, payload: any) {
  return fetchJson(`${API_BASE}/runs/${runId}/events`, {
    method: "POST",
    body: JSON.stringify({
      event_type: eventType,
      payload: payload,
    }),
  });
}

export async function sendRunInstruction(runId: string, instructionText: string) {
  return fetchJson(`${API_BASE}/runs/${runId}/instructions`, {
    method: "POST",
    body: JSON.stringify({
      instruction_text: instructionText,
    }),
  });
}

export async function pauseRun(runId: string) {
  return fetchJson(`${API_BASE}/runs/${runId}/interrupt`, { method: "POST" });
}

export async function resumeRun(runId: string) {
  return fetchJson(`${API_BASE}/runs/${runId}/resume`, { method: "POST" });
}

export async function terminateRun(runId: string) {
  return fetchJson(`${API_BASE}/runs/${runId}/terminate`, { method: "POST" });
}

export async function deleteRun(runId: string) {
  return fetchJson(`${API_BASE}/runs/${runId}`, { method: "DELETE" });
}
