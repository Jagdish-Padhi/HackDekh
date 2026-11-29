import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Calendar, CheckCircle2, Clock, Loader2, Trash2, X, XCircle } from "lucide-react";
import { teamApi } from "../services";
import { useCache, useToast } from "../context";
import type { Stage } from "../types";

interface StageEditModalProps {
  isOpen: boolean;
  teamId: string;
  participationId: string;
  hackathonTitle: string;
  stage: Stage | null;
  onClose: () => void;
  onStageUpdated: (updatedStage: Stage) => void;
  onStageDeleted: (stageId: string) => void;
}

const RESULT_OPTIONS: {
  value: Stage["result"];
  label: string;
  icon: React.ElementType;
  activeCls: string;
}[] = [
  {
    value: "pending",
    label: "Pending",
    icon: Clock,
    activeCls: "border-blue-500 bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300",
  },
  {
    value: "qualified",
    label: "Qualified",
    icon: CheckCircle2,
    activeCls: "border-emerald-500 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300",
  },
  {
    value: "rejected",
    label: "Rejected",
    icon: XCircle,
    activeCls: "border-rose-500 bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300",
  },
];

const toDateInputValue = (value?: string | null) => {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString().slice(0, 10);
};

export default function StageEditModal({
  isOpen,
  teamId,
  participationId,
  hackathonTitle,
  stage,
  onClose,
  onStageUpdated,
  onStageDeleted,
}: StageEditModalProps) {
  const { showToast } = useToast();
  const { invalidateUserCaches } = useCache();

  const [name, setName] = useState("");
  const [result, setResult] = useState<Stage["result"]>("pending");
  const [deadline, setDeadline] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (stage) {
      setName(stage.name || "");
      setResult(stage.result || "pending");
      setDeadline(toDateInputValue(stage.deadline));
      setNotes(stage.notes || "");
    }
  }, [stage]);

  if (!stage) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      showToast("Stage name cannot be empty.", "error");
      return;
    }
    setSaving(true);
    try {
      const updated = await teamApi.updateStage(teamId, participationId, stage._id, {
        name: name.trim(),
        result,
        deadline: deadline ? new Date(`${deadline}T23:59:59`).toISOString() : null,
        notes: notes.trim(),
      });
      invalidateUserCaches();
      onStageUpdated(updated);
      showToast(`Updated "${updated.name}"`, "success");
      onClose();
    } catch (err: any) {
      showToast(err.response?.data?.message || "Failed to update stage", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await teamApi.deleteStage(teamId, participationId, stage._id);
      invalidateUserCaches();
      onStageDeleted(stage._id);
      showToast(`Removed "${stage.name}"`, "success");
      onClose();
    } catch (err: any) {
      showToast(err.response?.data?.message || "Failed to delete stage", "error");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-[110] flex items-end sm:items-center justify-center bg-zinc-950/65 backdrop-blur-sm p-0 sm:p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 18, scale: 0.98 }}
            transition={{ duration: 0.16 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md max-h-[90dvh] flex flex-col rounded-t-2xl sm:rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950 shadow-2xl overflow-hidden"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3 border-b border-zinc-200/80 px-4 py-3.5 sm:px-5 sm:py-4 dark:border-zinc-800/80 shrink-0">
              <div className="min-w-0">
                <p className="text-[10.5px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400 truncate">
                  {hackathonTitle}
                </p>
                <h3 className="mt-0.5 text-sm sm:text-base font-bold text-zinc-900 dark:text-zinc-100 truncate">
                  Edit Stage
                </h3>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-900 dark:hover:text-zinc-200 cursor-pointer shrink-0"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={handleSave}
              className="p-4 sm:p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:pb-5 space-y-4 overflow-y-auto"
            >
              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Stage Name
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-lg border border-zinc-200 bg-zinc-50/50 px-3.5 py-2 text-sm text-zinc-900 outline-none transition focus:border-blue-500/70 focus:bg-white focus:ring-3 focus:ring-blue-500/12 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:bg-zinc-950"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Stage Status
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {RESULT_OPTIONS.map((opt) => {
                    const Icon = opt.icon;
                    const active = result === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setResult(opt.value)}
                        className={`flex items-center justify-center gap-1 sm:gap-1.5 rounded-lg border px-1.5 sm:px-2.5 py-2 text-[11px] sm:text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                          active
                            ? opt.activeCls
                            : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800"
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5 shrink-0" />
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Deadline
                </label>
                <div className="relative">
                  <Calendar className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
                  <input
                    type="date"
                    value={deadline}
                    onChange={(e) => setDeadline(e.target.value)}
                    className="w-full min-h-[38px] rounded-lg border border-zinc-200 bg-zinc-50/50 pl-9 pr-3.5 py-2 text-sm text-zinc-900 outline-none transition focus:border-blue-500/70 focus:bg-white focus:ring-3 focus:ring-blue-500/12 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:bg-zinc-950"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Notes <span className="font-normal text-zinc-400">(optional)</span>
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Submission links, feedback, or reminders..."
                  className="w-full rounded-lg border border-zinc-200 bg-zinc-50/50 px-3.5 py-2 text-sm text-zinc-900 outline-none transition focus:border-blue-500/70 focus:bg-white focus:ring-3 focus:ring-blue-500/12 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:bg-zinc-950 resize-none"
                />
              </div>

              <div className="flex items-center justify-between gap-2.5 pt-2 border-t border-zinc-100 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={deleting || saving}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 py-2 text-xs font-bold text-rose-600 transition hover:bg-rose-50 disabled:opacity-50 dark:border-rose-900/50 dark:bg-zinc-900 dark:text-rose-400 dark:hover:bg-rose-950/30 cursor-pointer"
                >
                  {deleting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                  Delete
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="btn btn-secondary"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving || deleting}
                    className="btn btn-primary"
                  >
                    {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                    Save
                  </button>
                </div>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
