"use client";

import { useEffect, useState } from "react";
import { getRuns, createRun, getSupervisors, deleteRun } from "../lib/api";
import Link from "next/link";

export default function DashboardPage() {
  const [runs, setRuns] = useState<any[]>([]);
  const [supervisors, setSupervisors] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Form State
  const [customerName, setCustomerName] = useState("");
  const [orderId, setOrderId] = useState("");
  const [selectedSupId, setSelectedSupId] = useState("");
  const [creating, setCreating] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function loadData() {
    try {
      const runsData = await getRuns();
      setRuns(runsData);
      const supData = await getSupervisors();
      setSupervisors(supData);
      if (supData.length > 0 && !selectedSupId) {
        setSelectedSupId(supData[0].id);
      }
      setError(null);
    } catch (err: any) {
      setError(err.message || "Failed to load dashboard data");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
    const interval = setInterval(loadData, 5000); // poll every 5s for live updates
    return () => clearInterval(interval);
  }, []);

  async function handleCreateOrder(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedSupId) {
      setMessage("Please select a supervisor template first.");
      return;
    }
    setCreating(true);
    setMessage(null);
    try {
      const newRun = await createRun(selectedSupId, orderId || undefined, customerName || undefined);
      setMessage(`Success! Order run started with ID: ${newRun.order_id}`);
      setOrderId("");
      setCustomerName("");
      loadData();
    } catch (err: any) {
      setMessage(`Error: ${err.message}`);
    } finally {
      setCreating(false);
    }
  }

  async function handleDeleteRun(runId: string) {
    if (!confirm("Are you sure you want to delete this run and all its history?")) return;
    try {
      await deleteRun(runId);
      loadData();
    } catch (err: any) {
      alert(`Failed to delete run: ${err.message}`);
    }
  }

  // KPI Calculations
  const totalRuns = runs.length;
  const activeRuns = runs.filter((r) => r.status === "active").length;
  const completedRuns = runs.filter((r) => r.status === "completed").length;
  const sleepingRuns = runs.filter((r) => r.status === "sleeping").length;
  const attentionRuns = runs.filter((r) => r.status === "needs_attention" || r.status === "terminated").length;

  return (
    <div className="max-w-7xl mx-auto space-y-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl font-extrabold tracking-tight text-white">Operations Dashboard</h2>
          <p className="text-sm text-zinc-400 mt-1">Real-time status of active Temporal workflow pipelines and AI supervisor decisions.</p>
        </div>
        <div className="text-sm text-zinc-400 bg-zinc-900 border border-white/5 px-4 py-2 rounded-xl flex items-center gap-2">
          <span className="w-2 h-2 bg-emerald-400 rounded-full animate-ping"></span>
          System Polling Live
        </div>
      </div>

      {error && (
        <div className="bg-red-950/50 border border-red-500/20 text-red-300 p-4 rounded-xl text-sm">
          <strong>Database Connection Error:</strong> {error}. Ensure your backend server is running on port 8000 and PostgreSQL is active.
        </div>
      )}

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-zinc-900/40 border border-white/5 rounded-2xl p-6 transition-all duration-300 hover:border-white/10">
          <div className="text-zinc-500 text-xs font-mono uppercase tracking-wider">Total Orders</div>
          <div className="text-4xl font-extrabold text-white mt-2">{totalRuns}</div>
        </div>
        <div className="bg-zinc-900/40 border border-white/5 rounded-2xl p-6 transition-all duration-300 hover:border-white/10">
          <div className="text-zinc-500 text-xs font-mono uppercase tracking-wider">Active Workflows</div>
          <div className="text-4xl font-extrabold text-emerald-400 mt-2">{activeRuns}</div>
        </div>
        <div className="bg-zinc-900/40 border border-white/5 rounded-2xl p-6 transition-all duration-300 hover:border-white/10">
          <div className="text-zinc-500 text-xs font-mono uppercase tracking-wider">Sleeping Workflows</div>
          <div className="text-4xl font-extrabold text-sky-400 mt-2">{sleepingRuns}</div>
        </div>
        <div className="bg-zinc-900/40 border border-white/5 rounded-2xl p-6 transition-all duration-300 hover:border-white/10">
          <div className="text-zinc-500 text-xs font-mono uppercase tracking-wider">Completed</div>
          <div className="text-4xl font-extrabold text-purple-400 mt-2">{completedRuns}</div>
        </div>
        <div className="bg-zinc-900/40 border border-white/5 rounded-2xl p-6 transition-all duration-300 hover:border-white/10">
          <div className="text-zinc-500 text-xs font-mono uppercase tracking-wider">Needs Attention</div>
          <div className="text-4xl font-extrabold text-amber-500 mt-2">{attentionRuns}</div>
        </div>
      </div>

      {/* Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        
        {/* Create Order Panel */}
        <div className="bg-zinc-900/20 border border-white/10 rounded-2xl p-6 space-y-6">
          <div>
            <h3 className="text-lg font-bold text-white">Launch New Order Run</h3>
            <p className="text-xs text-zinc-400 mt-1">Starts a new long-running Temporal workflow overseen by the selected AI agent policy.</p>
          </div>
          
          <form onSubmit={handleCreateOrder} className="space-y-4">
            <div className="space-y-1">
              <label className="text-xs text-zinc-400 font-medium">Supervisor Template</label>
              <select
                value={selectedSupId}
                onChange={(e) => setSelectedSupId(e.target.value)}
                className="w-full bg-zinc-900 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-emerald-500"
              >
                {supervisors.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs text-zinc-400 font-medium">Customer Name (Optional)</label>
              <input
                type="text"
                placeholder="e.g. Alice Smith"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                className="w-full bg-zinc-900 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white placeholder-zinc-600 focus:outline-none focus:border-emerald-500"
              />
            </div>
            
            <button
              type="submit"
              disabled={creating}
              className="w-full bg-emerald-500 hover:bg-emerald-600 disabled:opacity-50 text-black font-semibold py-2.5 rounded-xl text-sm transition-all duration-200"
            >
              {creating ? "Launching Workflow..." : "Create and Run Order"}
            </button>
          </form>

          {message && (
            <div className="bg-zinc-900 border border-white/5 p-4 rounded-xl text-xs text-zinc-300 font-mono">
              {message}
            </div>
          )}
        </div>

        {/* Recent Runs List */}
        <div className="lg:col-span-2 bg-zinc-900/20 border border-white/10 rounded-2xl p-6 space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-lg font-bold text-white">Recent Order Workflows</h3>
              <p className="text-xs text-zinc-400 mt-1 font-mono">Latest runs registered in control plane</p>
            </div>
            <Link
              href="/runs"
              className="text-xs text-emerald-400 hover:underline font-medium"
            >
              View all
            </Link>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm border-collapse">
              <thead>
                <tr className="border-b border-white/5 text-zinc-500 text-xs font-mono uppercase">
                  <th className="pb-3">Order ID</th>
                  <th className="pb-3">Customer</th>
                  <th className="pb-3">Run Status</th>
                  <th className="pb-3">Workflow State</th>
                  <th className="pb-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {runs.slice(0, 5).map((run) => (
                  <tr key={run.id} className="group">
                    <td className="py-4">
                      <div className="font-mono font-bold text-white">{run.order_id}</div>
                      {run.memory_summary && (
                        <div className="text-[10px] text-zinc-500 max-w-[200px] truncate mt-0.5" title={run.memory_summary}>
                          {run.memory_summary}
                        </div>
                      )}
                    </td>
                    <td className="py-4 text-zinc-300">
                      <div>{run.customer_name}</div>
                      {run.last_decision_summary && (
                        <div className="text-[10px] text-zinc-500 max-w-[200px] truncate mt-0.5" title={run.last_decision_summary}>
                          {run.last_decision_summary}
                        </div>
                      )}
                    </td>
                    <td className="py-4">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${
                        run.status === "active" ? "bg-emerald-950/40 text-emerald-300 border-emerald-500/20" :
                        run.status === "sleeping" ? "bg-sky-950/40 text-sky-300 border-sky-500/20" :
                        run.status === "completed" ? "bg-purple-950/40 text-purple-300 border-purple-500/20" :
                        run.status === "cancelled" ? "bg-red-950/40 text-red-300 border-red-500/20" :
                        run.status === "refunded" ? "bg-amber-950/40 text-amber-300 border-amber-500/20" :
                        "bg-zinc-800 text-zinc-300 border-zinc-700"
                      }`}>
                        {run.status}
                      </span>
                    </td>
                    <td className="py-4">
                      <span className="text-zinc-400 font-mono text-xs">{run.current_state}</span>
                    </td>
                    <td className="py-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <Link
                          href={`/runs/${run.id}`}
                          className="bg-white/5 hover:bg-white/10 border border-white/5 text-xs text-white px-3 py-1.5 rounded-lg transition-all"
                        >
                          Inspect Details
                        </Link>
                        <button
                          onClick={() => handleDeleteRun(run.id)}
                          className="bg-red-950/40 hover:bg-red-900/60 border border-red-500/20 text-red-300 text-xs px-3 py-1.5 rounded-lg transition-all"
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {runs.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-zinc-500">
                      No order runs launched yet. Use the panel on the left to start one.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

      </div>
    </div>
  );
}