"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import {
  getRunDetails,
  getRunActivities,
  sendRunEvent,
  sendRunInstruction,
  pauseRun,
  resumeRun,
  terminateRun,
} from "../../../lib/api";

export default function RunDetailsPage() {
  const { runId } = useParams();
  const runIdStr = runId as string;

  const [run, setRun] = useState<any>(null);
  const [output, setOutput] = useState<any>(null);
  const [activities, setActivities] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Input states
  const [newInstruction, setNewInstruction] = useState("");
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  async function loadData() {
    try {
      const details = await getRunDetails(runIdStr);
      setRun(details.run);
      setOutput(details.output);
      
      const actData = await getRunActivities(runIdStr);
      setActivities(actData);
      
      setError(null);
    } catch (err: any) {
      setError(err.message || "Failed to load run details");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
    const interval = setInterval(loadData, 3000); // Poll every 3 seconds for updates
    return () => clearInterval(interval);
  }, [runIdStr]);

  async function handleControl(actionFn: (id: string) => Promise<any>, successText: string) {
    setActionLoading(true);
    setActionMsg(null);
    try {
      await actionFn(runIdStr);
      setActionMsg(`Success: ${successText}`);
      loadData();
    } catch (err: any) {
      setActionMsg(`Error: ${err.message}`);
    } finally {
      setActionLoading(false);
    }
  }

  async function handleSimulateEvent(eventType: string, payload: any) {
    setActionLoading(true);
    setActionMsg(null);
    try {
      await sendRunEvent(runIdStr, eventType, payload);
      setActionMsg(`Signal Sent: ${eventType} event injected successfully.`);
      loadData();
    } catch (err: any) {
      setActionMsg(`Error: ${err.message}`);
    } finally {
      setActionLoading(false);
    }
  }

  async function handleAddInstruction(e: React.FormEvent) {
    e.preventDefault();
    if (!newInstruction) return;
    setActionLoading(true);
    setActionMsg(null);
    try {
      await sendRunInstruction(runIdStr, newInstruction);
      setActionMsg("Manual instruction delivered to workflow.");
      setNewInstruction("");
      loadData();
    } catch (err: any) {
      setActionMsg(`Error: ${err.message}`);
    } finally {
      setActionLoading(false);
    }
  }

  if (loading) {
    return <div className="text-center text-zinc-500 font-mono py-12">Loading order pipeline console...</div>;
  }

  if (error || !run) {
    return (
      <div className="max-w-4xl mx-auto bg-red-950/20 border border-red-500/20 text-red-300 p-6 rounded-2xl">
        <h3 className="font-bold">Workflow Lookup Error</h3>
        <p className="text-sm mt-1">{error || "The requested order execution record does not exist."}</p>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto space-y-8">
      {/* Top Header Strip */}
      <div className="bg-zinc-900/40 border border-white/10 rounded-2xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2">
          <div className="text-[10px] font-mono text-zinc-500 uppercase tracking-widest">Temporal Run Console</div>
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-2xl font-extrabold text-white font-mono">{run.order_id}</h2>
            <span className="text-zinc-500 text-xs font-mono">({run.customer_name})</span>
            <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-mono uppercase tracking-wider border ${
              run.status === "active" ? "bg-emerald-950/40 text-emerald-300 border-emerald-500/20" :
              run.status === "sleeping" ? "bg-sky-950/40 text-sky-300 border-sky-500/20" :
              run.status === "completed" ? "bg-purple-950/40 text-purple-300 border-purple-500/20" :
              run.status === "cancelled" ? "bg-red-950/40 text-red-300 border-red-500/20" :
              run.status === "refunded" ? "bg-amber-950/40 text-amber-300 border-amber-500/20" :
              "bg-zinc-800 text-zinc-300 border-zinc-700"
            }`}>
              {run.status}
            </span>
            <span className="text-xs text-zinc-400 font-mono bg-zinc-950/50 px-3 py-1 rounded-lg border border-white/5">
              State: {run.current_state}
            </span>
          </div>
          <div className="text-xs font-mono text-zinc-500">
            Sleep State: <span className="text-zinc-300">{run.sleep_state}</span>
            {run.next_wake_up_at && ` | Next Wake-up: ${new Date(run.next_wake_up_at).toLocaleTimeString()}`}
          </div>
        </div>

        {/* Workflow Action Controls */}
        <div className="flex items-center gap-3 shrink-0">
          {run.status === "active" || run.status === "sleeping" ? (
            <button
              onClick={() => handleControl(pauseRun, "Workflow paused.")}
              disabled={actionLoading}
              className="bg-zinc-800 hover:bg-zinc-700 text-zinc-300 border border-white/5 text-xs font-semibold px-4 py-2 rounded-xl transition-all"
            >
              Pause
            </button>
          ) : run.status === "paused" ? (
            <button
              onClick={() => handleControl(resumeRun, "Workflow resumed.")}
              disabled={actionLoading}
              className="bg-emerald-500 hover:bg-emerald-600 text-black text-xs font-semibold px-4 py-2 rounded-xl transition-all"
            >
              Resume
            </button>
          ) : null}

          {run.status !== "completed" && run.status !== "terminated" && (
            <button
              onClick={() => handleControl(terminateRun, "Workflow terminated manually.")}
              disabled={actionLoading}
              className="bg-red-950/40 hover:bg-red-900/60 border border-red-500/20 text-red-300 text-xs font-semibold px-4 py-2 rounded-xl transition-all"
            >
              Terminate
            </button>
          )}
        </div>
      </div>

      {actionMsg && (
        <div className="bg-zinc-900 border border-white/5 px-4 py-3 rounded-xl text-xs font-mono text-zinc-300">
          {actionMsg}
        </div>
      )}

      {/* Main Content Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        
        {/* Timeline Panel (Left Column) */}
        <div className="lg:col-span-2 bg-zinc-900/10 border border-white/10 rounded-2xl p-6 space-y-6">
          <div>
            <h3 className="text-lg font-bold text-white">Workflow Timeline</h3>
            <p className="text-xs text-zinc-400 mt-1 font-mono">Durable history of events, wake decisions, and actions</p>
          </div>

          <div className="relative border-l-2 border-white/5 pl-6 ml-3 space-y-8">
            {activities.map((act) => (
              <div key={act.id} className="relative group">
                {/* Visual Connector Dot */}
                <div className={`absolute -left-[31px] top-1.5 w-4 h-4 rounded-full border-2 bg-zinc-950 ${
                  act.activity_type === "event" ? "border-sky-400" :
                  act.activity_type === "agent_action" ? "border-emerald-400 animate-pulse" :
                  act.activity_type === "wake_decision" ? "border-purple-400" :
                  act.activity_type === "sleep_decision" ? "border-zinc-600" :
                  "border-amber-500"
                }`}></div>
                
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-white">{act.title}</span>
                    <span className="text-[10px] font-mono text-zinc-500">
                      {new Date(act.created_at).toLocaleTimeString()}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-400 font-mono leading-relaxed bg-zinc-950/30 p-3 rounded-lg border border-white/5">
                    {act.content}
                  </p>
                  <div className="text-[10px] font-mono text-zinc-500 flex items-center justify-between">
                    <span>Source: {act.created_by}</span>
                    {act.activity_type === "agent_action" && (
                      <span className="text-emerald-400 bg-emerald-950/20 px-2 py-0.5 rounded-md border border-emerald-500/10">Action Executed</span>
                    )}
                  </div>
                </div>
              </div>
            ))}
            {activities.length === 0 && (
              <div className="text-center text-zinc-500 text-xs py-8">
                No events recorded. Waiting for order payment confirm or shipment delay events.
              </div>
            )}
          </div>
        </div>

        {/* Memory & Instructions Panel (Right Column) */}
        <div className="space-y-8">
          
          {/* AI Compact Memory */}
          <div className="bg-zinc-900/20 border border-white/10 rounded-2xl p-6 space-y-4">
            <div>
              <h3 className="text-sm font-bold text-white">AI Compact Memory</h3>
              <p className="text-[10px] text-zinc-500 font-mono">Compacted context maintained by main supervisor</p>
            </div>
            <div className="bg-zinc-950/50 border border-white/5 p-4 rounded-xl font-mono text-xs text-zinc-300 leading-relaxed min-h-[80px]">
              {run.memory_summary || "Memory initialized. Waiting for updates."}
            </div>
          </div>

          {/* Last Reasoning Summary */}
          <div className="bg-zinc-900/20 border border-white/10 rounded-2xl p-6 space-y-4">
            <div>
              <h3 className="text-sm font-bold text-white">Latest Reasoning Summary</h3>
              <p className="text-[10px] text-zinc-500 font-mono">Last analysis output from supervisor model</p>
            </div>
            <div className="bg-zinc-950/50 border border-white/5 p-4 rounded-xl font-mono text-xs text-zinc-400 leading-relaxed min-h-[80px]">
              {run.last_decision_summary || "No supervisor decisions logged yet."}
            </div>
          </div>

          {/* Active Instructions */}
          <div className="bg-zinc-900/20 border border-white/10 rounded-2xl p-6 space-y-4">
            <div>
              <h3 className="text-sm font-bold text-white">Per-Run Active Instructions</h3>
              <p className="text-[10px] text-zinc-500 font-mono">Inject additional business rules to run</p>
            </div>
            
            <div className="bg-zinc-950/50 border border-white/5 p-3 rounded-xl font-mono text-xs text-amber-300">
              {run.latest_instruction ? `"${run.latest_instruction}"` : "No special instructions active."}
            </div>

            <form onSubmit={handleAddInstruction} className="space-y-2">
              <input
                type="text"
                placeholder="Prioritize speed, escalate immediately..."
                value={newInstruction}
                onChange={(e) => setNewInstruction(e.target.value)}
                disabled={run.status === "completed" || run.status === "terminated" || run.status === "paused" || run.status === "cancelled" || run.status === "refunded"}
                className="w-full bg-zinc-950 border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
              />
              <button
                type="submit"
                disabled={run.status === "completed" || run.status === "terminated" || run.status === "paused" || run.status === "cancelled" || run.status === "refunded" || !newInstruction}
                className="w-full bg-emerald-500 hover:bg-emerald-600 disabled:opacity-50 text-black text-xs font-semibold py-2 rounded-xl transition-all"
              >
                Add Run Instruction
              </button>
            </form>
          </div>
        </div>

      </div>

      {/* Terminal View for Final completed summary */}
      {output && (
        <div className="bg-zinc-950 border border-purple-500/20 rounded-2xl p-6 space-y-4 shadow-xl shadow-purple-500/5">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-purple-400"></span>
            <h3 className="text-base font-bold text-white">Final Workflow Learned Summary</h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-sm font-mono leading-relaxed text-zinc-400">
            <div className="space-y-2 bg-zinc-900/30 p-4 rounded-xl border border-white/5">
              <div className="text-zinc-500 text-xs">Summary Conclusion</div>
              <p className="text-zinc-200">{output.final_summary}</p>
            </div>
            <div className="space-y-2 bg-zinc-900/30 p-4 rounded-xl border border-white/5">
              <div className="text-zinc-500 text-xs">Key Learnings</div>
              <p className="text-zinc-200">{output.key_learnings}</p>
            </div>
            <div className="space-y-2 bg-zinc-900/30 p-4 rounded-xl border border-white/5">
              <div className="text-zinc-500 text-xs">Feedback & Recommendations</div>
              <p className="text-zinc-200">{output.feedback_recommendations}</p>
            </div>
            <div className="space-y-2 bg-zinc-900/30 p-4 rounded-xl border border-white/5">
              <div className="text-zinc-500 text-xs">Closure Status</div>
              <p className="text-zinc-200">Reason: {output.completed_reason}</p>
            </div>
          </div>
        </div>
      )}

      {/* Event Simulator Panel */}
      <div className="bg-zinc-900/20 border border-white/10 rounded-2xl p-6 space-y-4">
        <div>
          <h3 className="text-base font-bold text-white">Order Lifecycle Event Simulator</h3>
          <p className="text-xs text-zinc-400 mt-1">Inject simulated external business events to test workflow reaction and agent decisions.</p>
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            onClick={() => handleSimulateEvent("payment_confirmed", { amount: 150.0, transaction_id: "TXN_7612" })}
            disabled={run.status === "completed" || run.status === "terminated" || run.status === "paused" || run.status === "cancelled" || run.status === "refunded"}
            className="bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-semibold px-4 py-2.5 rounded-xl border border-white/5 transition-all"
          >
            Payment Confirmed
          </button>
          <button
            onClick={() => handleSimulateEvent("payment_failed", { reason: "insufficient_funds", attempt: 1 })}
            disabled={run.status === "completed" || run.status === "terminated" || run.status === "paused" || run.status === "cancelled" || run.status === "refunded"}
            className="bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-semibold px-4 py-2.5 rounded-xl border border-white/5 transition-all"
          >
            Payment Failed
          </button>
          <button
            onClick={() => handleSimulateEvent("shipment_created", { carrier: "FedEx", tracking_number: "TRK_0912" })}
            disabled={run.status === "completed" || run.status === "terminated" || run.status === "paused" || run.status === "cancelled" || run.status === "refunded"}
            className="bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-semibold px-4 py-2.5 rounded-xl border border-white/5 transition-all"
          >
            Shipment Created
          </button>
          <button
            onClick={() => handleSimulateEvent("shipment_delayed", { location: "Memphis Hub", expected_delay_hours: 48 })}
            disabled={run.status === "completed" || run.status === "terminated" || run.status === "paused" || run.status === "cancelled" || run.status === "refunded"}
            className="bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-semibold px-4 py-2.5 rounded-xl border border-white/5 transition-all"
          >
            Shipment Delayed
          </button>
          <button
            onClick={() => {
              const msg = prompt("Enter customer message:", "Please cancel my order.");
              if (msg === null) return;
              if (!msg.trim()) {
                alert("Message cannot be empty.");
                return;
              }
              handleSimulateEvent("customer_message_received", { message: msg });
            }}
            disabled={run.status === "completed" || run.status === "terminated" || run.status === "paused" || run.status === "cancelled" || run.status === "refunded"}
            className="bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-semibold px-4 py-2.5 rounded-xl border border-white/5 transition-all"
          >
            Customer Message
          </button>
          <button
            onClick={() => handleSimulateEvent("refund_requested", { amount: 150.0, reason: "item_not_received_delay" })}
            disabled={run.status === "completed" || run.status === "terminated" || run.status === "paused" || run.status === "cancelled" || run.status === "refunded"}
            className="bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-semibold px-4 py-2.5 rounded-xl border border-white/5 transition-all"
          >
            Refund Requested
          </button>
          <button
            onClick={() => handleSimulateEvent("delivered", { delivered_at: new Date().toISOString() })}
            disabled={run.status === "completed" || run.status === "terminated" || run.status === "paused" || run.status === "cancelled" || run.status === "refunded"}
            className="bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-semibold px-4 py-2.5 rounded-xl border border-white/5 transition-all"
          >
            Delivered
          </button>
        </div>
      </div>
    </div>
  );
}