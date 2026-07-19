"use client";

import { useEffect, useState } from "react";
import { getSupervisors, createSupervisor } from "../../lib/api";

export default function SupervisorPage() {
  const [templates, setTemplates] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Form State
  const [name, setName] = useState("");
  const [systemPrompt, setSystemPrompt] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function loadTemplates() {
    try {
      const data = await getSupervisors();
      setTemplates(data);
      setError(null);
    } catch (err: any) {
      setError(err.message || "Failed to load supervisor templates");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadTemplates();
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name || !systemPrompt) {
      setMessage("Please fill out both Name and Instructions fields.");
      return;
    }
    setSubmitting(true);
    setMessage(null);
    try {
      const created = await createSupervisor(name, systemPrompt);
      setMessage(`Successfully created supervisor template: ${created.name}`);
      setName("");
      setSystemPrompt("");
      loadTemplates();
    } catch (err: any) {
      setMessage(`Error: ${err.message}`);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="max-w-7xl mx-auto space-y-8">
      {/* Page Header */}
      <div>
        <h2 className="text-3xl font-extrabold tracking-tight text-white">Supervisor Configuration</h2>
        <p className="text-sm text-zinc-400 mt-1">Configure systemic instructions and orchestrations driving classifier and supervisor models.</p>
      </div>

      {/* Concept Architecture Block */}
      <div className="bg-zinc-900/20 border border-white/10 rounded-2xl p-6">
        <h3 className="text-lg font-bold text-white mb-4">Hierarchical Agent Architecture</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-zinc-950/50 p-5 rounded-xl border border-white/5 space-y-2">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-sky-400"></span>
              <strong className="text-white text-sm">Lightweight Classifier (TinyLlama)</strong>
            </div>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Acts as the first-line wake gate. Every external signal/event is classified instantly to check if immediate supervisor reasoning is required, minimizing expensive orchestrator wakes and saving compute loops.
            </p>
          </div>
          <div className="bg-zinc-950/50 p-5 rounded-xl border border-white/5 space-y-2">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-purple-400"></span>
              <strong className="text-white text-sm">Main Supervisor Agent (Qwen2.5:3b)</strong>
            </div>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Orchestrates business tool decisions, updates long-term rolling memory, reads manual per-run instructions, recommends workflow sleep durations, and generates final post-run learnings.
            </p>
          </div>
        </div>
      </div>

      {/* Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        
        {/* Templates List */}
        <div className="lg:col-span-2 bg-zinc-900/10 border border-white/10 rounded-2xl p-6 space-y-6">
          <div>
            <h3 className="text-lg font-bold text-white">Active Supervisor Templates</h3>
            <p className="text-xs text-zinc-400 mt-1 font-mono">Available options when launching order runs</p>
          </div>

          {error && (
            <div className="text-xs text-red-400 bg-red-950/40 border border-red-500/20 p-3 rounded-xl">
              {error}
            </div>
          )}

          <div className="space-y-4">
            {templates.map((tpl) => (
              <div key={tpl.id} className="bg-zinc-900/40 border border-white/5 rounded-xl p-5 space-y-3 hover:border-white/10 transition-all">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-white">{tpl.name}</span>
                  <span className="text-[10px] font-mono text-zinc-500">
                    Created: {new Date(tpl.created_at).toLocaleDateString()}
                  </span>
                </div>
                <p className="text-xs text-zinc-400 font-mono leading-relaxed bg-zinc-950/40 p-3 rounded-lg border border-white/5">
                  {tpl.system_prompt}
                </p>
              </div>
            ))}
            {templates.length === 0 && !loading && (
              <div className="text-center text-zinc-500 text-sm py-8">
                No templates seeded. Set up a template using the form.
              </div>
            )}
          </div>
        </div>

        {/* Custom Template Form */}
        <div className="bg-zinc-900/20 border border-white/10 rounded-2xl p-6 space-y-6 self-start">
          <div>
            <h3 className="text-lg font-bold text-white">Add Custom Policy Template</h3>
            <p className="text-xs text-zinc-400 mt-1">Specify new instructions for the main supervisor to execute business rules.</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1">
              <label className="text-xs text-zinc-400 font-medium">Template Name</label>
              <input
                type="text"
                placeholder="e.g. Refund Escalation Agent"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full bg-zinc-900 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white placeholder-zinc-600 focus:outline-none focus:border-emerald-500"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-zinc-400 font-medium">System Instructions / Prompts</label>
              <textarea
                rows={6}
                placeholder="Describe how the supervisor should act on delays, chargebacks, customer refunds..."
                value={systemPrompt}
                onChange={(e) => setSystemPrompt(e.target.value)}
                className="w-full bg-zinc-900 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white placeholder-zinc-600 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full bg-emerald-500 hover:bg-emerald-600 disabled:opacity-50 text-black font-semibold py-2.5 rounded-xl text-sm transition-all"
            >
              {submitting ? "Saving Config..." : "Save Template"}
            </button>
          </form>

          {message && (
            <div className="bg-zinc-900 border border-white/5 p-4 rounded-xl text-xs text-zinc-300 font-mono">
              {message}
            </div>
          )}
        </div>

      </div>
    </div>
  );
}