import React, { useEffect, useState } from 'react';
import { BrainCircuit, Download, CheckCircle2, Clock, ShieldCheck, Activity, RefreshCw } from 'lucide-react';
import {
  listFeedback,
  updateFeedbackStatus,
  getModelInfo,
  runModelShadowAudit,
  downloadExportFile,
} from '../services/adminApi';

export const FeedbackMlPage: React.FC = () => {
  const [items, setItems] = useState<any[]>([]);
  const [modelInfo, setModelInfo] = useState<any>(null);
  const [shadowAudit, setShadowAudit] = useState<any>(null);
  const [auditing, setAuditing] = useState(false);

  const load = () => {
    listFeedback().then((res) => setItems(res.items || []));
    getModelInfo().then(setModelInfo);
  };

  const handleShadowAudit = async () => {
    setAuditing(true);
    try {
      const res = await runModelShadowAudit();
      setShadowAudit(res);
    } finally {
      setAuditing(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleStatus = async (id: string, status: 'new' | 'reviewed' | 'resolved') => {
    await updateFeedbackStatus(id, status);
    load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-100">Feedback & ML Retraining Console</h1>
          <p className="text-xs text-slate-400">
            Review month-end student outcomes, triage notes, and export retraining datasets
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => downloadExportFile('/api/admin/export/feedback?format=csv', 'pockit_feedback_dataset.csv')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/5 border border-white/10 text-slate-200 text-xs font-semibold cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Export Feedback CSV
          </button>
          <button
            onClick={() => downloadExportFile('/api/admin/export/feedback?format=json', 'pockit_feedback_dataset.json')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/5 border border-white/10 text-slate-200 text-xs font-semibold cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Feedback JSON
          </button>
          <button
            onClick={() => downloadExportFile('/api/admin/export/retraining?format=csv', 'pockit_retraining_dataset.csv')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#F47B4E] text-white text-xs font-semibold cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Export Retraining CSV
          </button>
        </div>
      </div>

      {/* ML Model Summary */}
      {modelInfo && (
        <div className="bg-[#1A1D21] border border-white/8 rounded-2xl p-5 grid grid-cols-1 sm:grid-cols-4 gap-4 text-xs">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-[#F47B4E]/15 text-[#F47B4E]">
              <BrainCircuit className="w-5 h-5" />
            </div>
            <div>
              <p className="text-slate-400">Active Pipeline</p>
              <p className="font-semibold text-slate-100">{modelInfo.model_path}</p>
            </div>
          </div>
          <div>
            <p className="text-slate-400">Model Size</p>
            <p className="font-semibold text-slate-100 mt-0.5">{modelInfo.model_size_kb} KB</p>
          </div>
          <div>
            <p className="text-slate-400">Collected Outcome Rows</p>
            <p className="font-semibold text-emerald-400 mt-0.5">{modelInfo.retraining_records_count} records</p>
          </div>
          <div>
            <p className="text-slate-400">Last Modified</p>
            <p className="font-semibold text-slate-200 mt-0.5">{modelInfo.last_modified || '-'}</p>
          </div>
        </div>
      )}

      {/* Closed-Loop Retraining Readiness & Shadow Verification */}
      {modelInfo && (
        <div className="bg-[#1A1D21] border border-white/8 rounded-2xl p-5 space-y-4 text-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-sm font-bold text-slate-100">
                <Activity className="w-4 h-4 text-emerald-400" />
                Closed-Loop Real-Data Retraining Governance
              </div>
              <p className="text-slate-400 mt-0.5">
                Live month-end check-ins collected: <b className="text-slate-200">{modelInfo.live_checkins?.total ?? 0}</b> / {modelInfo.live_checkins?.retrain_threshold ?? 30} minimum cohort rows
                {' '}({modelInfo.live_checkins?.ran_out_yes ?? 0} ran out · {modelInfo.live_checkins?.safe_no ?? 0} safe)
              </p>
            </div>
            <button
              onClick={handleShadowAudit}
              disabled={auditing}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 font-semibold cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${auditing ? 'animate-spin' : ''}`} />
              {auditing ? 'Running 5-Fold Audit...' : 'Run Live 5-Fold Shadow Audit'}
            </button>
          </div>

          <div className="w-full h-2.5 bg-white/5 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-[#F47B4E] to-emerald-400 transition-all"
              style={{ width: `${modelInfo.live_checkins?.progress_pct ?? 0}%` }}
            />
          </div>

          {shadowAudit && (
            <div className="rounded-xl bg-black/25 border border-emerald-500/20 p-3 flex flex-wrap gap-4 items-center justify-between">
              <div className="text-slate-200">
                <span className="font-bold text-emerald-400">{shadowAudit.status === 'verified_live_cv' ? 'Live 5-Fold Stratified CV Verified:' : 'Shadow Baseline Check:'}</span>{' '}
                {shadowAudit.shadow_roc_auc
                  ? `ROC-AUC ${shadowAudit.shadow_roc_auc} · Accuracy ${(shadowAudit.shadow_accuracy * 100).toFixed(1)}% · Cost(5·FN+FP) = ${shadowAudit.shadow_cost_5fn_1fp} (t = 0.40)`
                  : shadowAudit.message}
              </div>
              <span className={`px-2.5 py-1 rounded-full font-bold ${shadowAudit.ready_for_promotion ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/15 text-amber-300'}`}>
                {shadowAudit.ready_for_promotion ? 'Ready for Retrain Promotion' : 'Holding Production .pkl (<30 Check-ins)'}
              </span>
            </div>
          )}
        </div>
      )}

      {/* Benchmarks, Asymmetric Cost & Subgroup Fairness Audit */}
      {modelInfo?.audit_metrics && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Model Benchmark & Proxy Ablation */}
          <div className="bg-[#1A1D21] border border-white/8 rounded-2xl p-5 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-100">5-Fold CV &amp; Asymmetric Cost (5·FN + FP)</h2>
              <span className="text-[11px] px-2 py-0.5 rounded-full bg-white/5 text-slate-300">n = {modelInfo.audit_metrics.dataset_rows}</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="border-b border-white/8 text-slate-400">
                  <tr>
                    <th className="py-2 pr-2">Model</th>
                    <th className="py-2 px-2">Acc</th>
                    <th className="py-2 px-2">Recall</th>
                    <th className="py-2 px-2">AUC</th>
                    <th className="py-2 pl-2 text-right">5FN+FP</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {(modelInfo.audit_metrics.cv_results || []).map((r: any) => (
                    <tr key={r.model} className="text-slate-200">
                      <td className="py-2 pr-2 font-medium">{r.model}</td>
                      <td className="py-2 px-2">{(r.accuracy * 100).toFixed(1)}%</td>
                      <td className="py-2 px-2">{(r.recall_at_risk * 100).toFixed(1)}%</td>
                      <td className="py-2 px-2">{r.roc_auc ? r.roc_auc.toFixed(3) : '—'}</td>
                      <td className="py-2 pl-2 text-right font-bold text-[#FDBA74]">{r.weighted_error_cost_5fn_1fp}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {modelInfo.audit_metrics.ablation_no_proxy?.length >= 2 && (
              <div className="rounded-xl bg-amber-500/10 border border-amber-500/20 p-2.5 text-[11px] text-amber-200">
                <b>Proxy Ablation (No Savings / Borrowing):</b> GradBoost 84.0% &rarr; {(modelInfo.audit_metrics.ablation_no_proxy[1].accuracy * 100).toFixed(1)}% Acc
                {' '}(AUC {modelInfo.audit_metrics.ablation_no_proxy[1].roc_auc.toFixed(3)})
              </div>
            )}
          </div>

          {/* Subgroup Fairness Audit */}
          <div className="bg-[#1A1D21] border border-white/8 rounded-2xl p-5 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-sky-400" />
                <h2 className="text-sm font-bold text-slate-100">Subgroup Fairness Audit (OOF GradBoost)</h2>
              </div>
              <span className="text-[11px] text-slate-400">Bangladesh Cohorts</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="border-b border-white/8 text-slate-400">
                  <tr>
                    <th className="py-2 pr-2">Cohort Subgroup</th>
                    <th className="py-2 px-2">n</th>
                    <th className="py-2 px-2">Acc</th>
                    <th className="py-2 px-2">Recall</th>
                    <th className="py-2 pl-2 text-right">AUC</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {(modelInfo.audit_metrics.subgroup_fairness || []).map((g: any) => (
                    <tr key={g.group} className="text-slate-200">
                      <td className="py-1.5 pr-2 font-medium">{g.group}</td>
                      <td className="py-1.5 px-2 text-slate-400">{g.n}</td>
                      <td className="py-1.5 px-2">{(g.accuracy * 100).toFixed(1)}%</td>
                      <td className="py-1.5 px-2">{(g.recall_at_risk * 100).toFixed(1)}%</td>
                      <td className="py-1.5 pl-2 text-right font-semibold text-sky-300">{g.roc_auc.toFixed(3)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Feedback Table */}
      <div className="bg-[#1A1D21] border border-white/8 rounded-2xl overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-white/8 text-slate-400 uppercase tracking-wider">
            <tr>
              <th className="py-3.5 px-4">Source / Date</th>
              <th className="py-3.5 px-4">Student / Risk</th>
              <th className="py-3.5 px-4">Category / Outcome</th>
              <th className="py-3.5 px-4">Message / Note</th>
              <th className="py-3.5 px-4">Triage</th>
              <th className="py-3.5 px-4 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {items.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-8 text-center text-slate-400">
                  No feedback or month-end check-ins submitted yet.
                </td>
              </tr>
            ) : (
              items.map((item) => (
                <tr key={item.id} className="hover:bg-white/[0.02]">
                  <td className="py-3 px-4">
                    <div className="font-semibold text-slate-200">
                      {item.source === 'app_feedback' ? 'App Feedback' : item.month || '-'}
                    </div>
                    <div className="text-[11px] text-slate-400">{item.created_at || item.month || ''}</div>
                  </td>
                  <td className="py-3 px-4 text-slate-300">
                    {item.source === 'app_feedback' ? (
                      <div>
                        <div className="font-medium text-slate-200">{item.user_name || 'Student'}</div>
                        <div className="text-[11px] text-slate-400">{item.user_email || item.user_id}</div>
                      </div>
                    ) : (
                      <span>{item.predicted_risk_pct ?? 0}% risk</span>
                    )}
                  </td>
                  <td className="py-3 px-4">
                    {item.source === 'app_feedback' ? (
                      <span className="px-2 py-0.5 rounded-full font-semibold bg-amber-500/15 text-amber-400">
                        {item.category || 'General'} • {item.rating ?? 5}/5
                      </span>
                    ) : (
                      <span
                        className={`px-2 py-0.5 rounded-full font-semibold ${
                          item.actual_ran_out_of_money
                            ? 'bg-rose-500/15 text-rose-400'
                            : 'bg-emerald-500/15 text-emerald-400'
                        }`}
                      >
                        {item.actual_ran_out_of_money ? 'Yes (Ran Out)' : 'No (Safe)'}
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-slate-300 max-w-xs">{item.notes || '-'}</td>
                  <td className="py-3 px-4">
                    <span className="px-2.5 py-0.5 rounded-full bg-white/5 text-slate-300 font-semibold">
                      {item.status}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right space-x-2">
                    <button
                      onClick={() => handleStatus(item.id, 'reviewed')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-500/15 text-sky-400 cursor-pointer"
                    >
                      <Clock className="w-3.5 h-3.5" /> Review
                    </button>
                    <button
                      onClick={() => handleStatus(item.id, 'resolved')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-400 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Resolve
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

