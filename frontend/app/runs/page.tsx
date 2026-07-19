"use client";

import { useEffect, useState } from "react";
import { getRuns, deleteRun } from "../../lib/api";
import Link from "next/link";

export default function RunsPage() {
  const [runs, setRuns] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters State
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sortField, setSortField] = useState("created_at");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");

  async function loadRuns() {
    try {
      const data = await getRuns();
      setRuns(data);
      setError(null);
    } catch (err: any) {
      setError(err.message || "Failed to load runs list");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadRuns();
    const interval = setInterval(loadRuns, 5000);
    return () => clearInterval(interval);
  }, []);

  async function handleDeleteRun(runId: string) {
    if (!confirm("Are you sure you want to delete this run and all its history?")) return;
    try {
      await deleteRun(runId);
      loadRuns();
    } catch (err: any) {
      alert(`Failed to delete run: ${err.message}`);
    }
  }

  // Filter & Sort Logic
  const filteredRuns = runs
    .filter((run) => {
      const matchesSearch =
        run.order_id.toLowerCase().includes(search.toLowerCase()) ||
        run.customer_name.toLowerCase().includes(search.toLowerCase());
      
      const matchesStatus =
        statusFilter === "all" || run.status === statusFilter;
        
      return matchesSearch && matchesStatus;
    })
    .sort((a, b) => {
      let valA = a[sortField];
      let valB = b[sortField];
      
      if (!valA) return sortOrder === "desc" ? 1 : -1;
      if (!valB) return sortOrder === "desc" ? -1 : 1;
      
      if (valA < valB) return sortOrder === "asc" ? -1 : 1;
      if (valA > valB) return sortOrder === "asc" ? 1 : -1;
      return 0;
    });

  function toggleSort(field: string) {
    if (sortField === field) {
      setSortOrder(sortOrder === "asc" ? "desc" : "asc");
    } else {
      setSortField(field);
      setSortOrder("desc");
    }
  }

  return (
    <div className="max-w-7xl mx-auto space-y-8">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl font-extrabold tracking-tight text-white">All Order Runs</h2>
          <p className="text-sm text-zinc-400 mt-1">Detailed list of active, completed, sleeping, or terminated pipeline workflows.</p>
        </div>
        <Link
          href="/"
          className="bg-emerald-500 hover:bg-emerald-600 text-black text-sm font-semibold px-4 py-2.5 rounded-xl transition-all duration-200"
        >
          Launch Order Run
        </Link>
      </div>

      {error && (
        <div className="bg-red-950/50 border border-red-500/20 text-red-300 p-4 rounded-xl text-sm">
          <strong>Error fetching runs:</strong> {error}
        </div>
      )}

      {/* Filters Strip */}
      <div className="flex flex-col md:flex-row items-center gap-4 bg-zinc-900/30 border border-white/5 p-4 rounded-2xl">
        <div className="relative flex-1 w-full">
          <input
            type="text"
            placeholder="Search by Order ID or Customer..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full bg-zinc-900 border border-white/10 rounded-xl pl-4 pr-10 py-2 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-emerald-500"
          />
        </div>

        <div className="flex items-center gap-2 w-full md:w-auto shrink-0">
          <label className="text-xs text-zinc-400 uppercase font-mono">Status:</label>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="bg-zinc-900 border border-white/10 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-emerald-500"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active</option>
            <option value="sleeping">Sleeping</option>
            <option value="paused">Paused</option>
            <option value="completed">Completed</option>
            <option value="terminated">Terminated</option>
            <option value="needs_attention">Needs Attention</option>
          </select>
        </div>
      </div>

      {/* Runs Table */}
      <div className="bg-zinc-900/10 border border-white/10 rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm border-collapse">
            <thead>
              <tr className="border-b border-white/10 text-zinc-500 text-xs font-mono uppercase bg-zinc-900/30">
                <th className="p-4 cursor-pointer hover:text-white" onClick={() => toggleSort("order_id")}>
                  Order ID {sortField === "order_id" && (sortOrder === "asc" ? "▲" : "▼")}
                </th>
                <th className="p-4 cursor-pointer hover:text-white" onClick={() => toggleSort("customer_name")}>
                  Customer {sortField === "customer_name" && (sortOrder === "asc" ? "▲" : "▼")}
                </th>
                <th className="p-4 cursor-pointer hover:text-white" onClick={() => toggleSort("status")}>
                  Status {sortField === "status" && (sortOrder === "asc" ? "▲" : "▼")}
                </th>
                <th className="p-4 cursor-pointer hover:text-white" onClick={() => toggleSort("current_state")}>
                  Workflow State {sortField === "current_state" && (sortOrder === "asc" ? "▲" : "▼")}
                </th>
                <th className="p-4">Sleep State</th>
                <th className="p-4">Next Wake-up</th>
                <th className="p-4 cursor-pointer hover:text-white" onClick={() => toggleSort("created_at")}>
                  Started At {sortField === "created_at" && (sortOrder === "asc" ? "▲" : "▼")}
                </th>
                <th className="p-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {filteredRuns.map((run) => (
                <tr key={run.id} className="hover:bg-white/5 transition-all">
                  <td className="p-4">
                    <div className="font-mono font-bold text-white">{run.order_id}</div>
                    {run.memory_summary && (
                      <div className="text-[10px] text-zinc-500 max-w-[200px] truncate mt-0.5" title={run.memory_summary}>
                        {run.memory_summary}
                      </div>
                    )}
                  </td>
                  <td className="p-4 text-zinc-300">
                    <div>{run.customer_name}</div>
                    {run.last_decision_summary && (
                      <div className="text-[10px] text-zinc-500 max-w-[200px] truncate mt-0.5" title={run.last_decision_summary}>
                        {run.last_decision_summary}
                      </div>
                    )}
                  </td>
                  <td className="p-4">
                    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${
                      run.status === "active" ? "bg-emerald-950/40 text-emerald-300 border-emerald-500/20" :
                      run.status === "sleeping" ? "bg-sky-950/40 text-sky-300 border-sky-500/20" :
                      run.status === "completed" ? "bg-purple-950/40 text-purple-300 border-purple-500/20" :
                      run.status === "paused" ? "bg-zinc-800 text-zinc-300 border-zinc-700" :
                      run.status === "cancelled" ? "bg-red-950/40 text-red-300 border-red-500/20" :
                      run.status === "refunded" ? "bg-amber-950/40 text-amber-300 border-amber-500/20" :
                      "bg-zinc-800 text-zinc-300 border-zinc-700"
                    }`}>
                      {run.status}
                    </span>
                  </td>
                  <td className="p-4 font-mono text-zinc-400 text-xs">{run.current_state}</td>
                  <td className="p-4">
                    <span className="text-zinc-400 text-xs font-mono">{run.sleep_state}</span>
                  </td>
                  <td className="p-4 font-mono text-xs text-zinc-400">
                    {run.next_wake_up_at ? new Date(run.next_wake_up_at).toLocaleTimeString() : "-"}
                  </td>
                  <td className="p-4 font-mono text-xs text-zinc-500">
                    {new Date(run.created_at).toLocaleString()}
                  </td>
                  <td className="p-4 text-right">
                    <div className="flex items-center justify-end gap-2">
                      <Link
                        href={`/runs/${run.id}`}
                        className="inline-flex bg-white/5 hover:bg-white/10 text-white text-xs font-medium px-3 py-1.5 rounded-lg border border-white/5 transition-all"
                      >
                        Inspect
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
              {filteredRuns.length === 0 && !loading && (
                <tr>
                  <td colSpan={8} className="p-8 text-center text-zinc-500">
                    No runs found matching your search filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}