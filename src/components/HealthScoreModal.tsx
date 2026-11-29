import React from 'react';
import { X, Info, PlusCircle, MinusCircle, ShieldCheck } from 'lucide-react';
import { INutritionAnalysis } from '../types';

interface HealthScoreModalProps {
  isOpen: boolean;
  onClose: () => void;
  analysis: INutritionAnalysis;
  productName: string;
}

const barColor = (score: number) => (score >= 65 ? 'bg-emerald-600' : score >= 45 ? 'bg-amber-500' : 'bg-rose-500');

export const HealthScoreModal: React.FC<HealthScoreModalProps> = ({ isOpen, onClose, analysis, productName }) => {
  if (!isOpen) return null;
  const capRow = analysis.scoreBreakdown.find((b) => b.label.toLowerCase().includes('cap'));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/60 backdrop-blur-xs">
      <div className="relative w-full max-w-lg bg-[#FBF9F5] rounded-2xl border border-stone-200 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="flex items-center justify-between px-6 py-4 border-b border-stone-200 bg-white">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-800" />
            <h2 className="font-display font-bold text-lg text-stone-900">How this score is calculated</h2>
          </div>
          <button onClick={onClose} className="p-1 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100 transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5">
          <div className="flex items-center justify-between p-4 bg-white rounded-xl border border-stone-200">
            <div>
              <p className="text-xs uppercase tracking-wider text-stone-500 font-semibold">Health score</p>
              <h3 className="text-sm font-semibold text-stone-800 line-clamp-1">{productName}</h3>
            </div>
            <div className="flex items-baseline gap-1">
              <span className="font-display font-bold text-3xl tabular-nums text-emerald-900">{analysis.healthScore}</span>
              <span className="text-xs text-stone-500 font-medium">/ 100 · {analysis.healthScoreGrade}</span>
            </div>
          </div>

          <div className="text-xs text-stone-600 bg-stone-100/80 p-3.5 rounded-lg border border-stone-200 space-y-1">
            <p className="font-semibold text-stone-800">Method</p>
            <p className="text-stone-700">{analysis.calculationFormula}</p>
            <p className="text-stone-500 pt-1">
              Calculated only from the product's real label: its per-100g nutrition table, its ingredients list and its declared additives.
              Nutri-Score is the official front-of-pack algorithm of Santé publique France (2023 update); NOVA is the University of São Paulo
              food-processing classification.
            </p>
          </div>

          {analysis.pillars ? (
            <div className="space-y-4">
              {analysis.pillars.map((p) => (
                <div key={p.key} className="rounded-xl border border-stone-200 bg-white overflow-hidden">
                  <div className="p-3.5 space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-stone-900">
                          {p.label} <span className="text-stone-400 font-normal">· {p.weight}% weight</span>
                        </p>
                        <p className="text-[11px] text-stone-500">{p.summary}</p>
                      </div>
                      <span className="font-mono font-bold tabular-nums text-stone-800 shrink-0">
                        +{p.contribution}
                        <span className="text-stone-400 font-normal">/{p.weight}</span>
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-stone-100 overflow-hidden">
                      <div className={`h-full ${barColor(p.score)}`} style={{ width: `${p.score}%` }} />
                    </div>
                  </div>
                  {p.details.length > 0 && (
                    <div className="divide-y divide-stone-100 border-t border-stone-100">
                      {p.details.map((d, i) => (
                        <div key={i} className="flex items-start justify-between gap-3 px-3.5 py-2 text-xs">
                          <div className="flex items-start gap-2 min-w-0">
                            {d.kind === 'positive' && <PlusCircle className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-px" />}
                            {d.kind === 'negative' && <MinusCircle className="w-3.5 h-3.5 text-rose-500 shrink-0 mt-px" />}
                            {d.kind === 'info' && <Info className="w-3.5 h-3.5 text-stone-400 shrink-0 mt-px" />}
                            <div className="min-w-0">
                              <p className="font-medium text-stone-800">
                                {d.label} <span className="text-stone-500 font-normal">· {d.value}</span>
                              </p>
                              {d.note && <p className="text-[10px] text-stone-400 truncate">{d.note}</p>}
                            </div>
                          </div>
                          {d.points !== 0 && (
                            <span className={`font-mono tabular-nums shrink-0 ${d.points > 0 ? 'text-emerald-700' : 'text-rose-600'}`}>
                              {d.points > 0 ? `+${d.points}` : d.points}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
              {nutriScoreCrossCheck(analysis)}
              {capRow && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-900">
                  <p className="font-semibold">
                    {capRow.label}: {capRow.points}
                  </p>
                  <p className="text-[11px]">{capRow.reason}</p>
                </div>
              )}
            </div>
          ) : (
            <div className="divide-y divide-stone-200 rounded-xl border border-stone-200 bg-white overflow-hidden">
              {analysis.scoreBreakdown.map((item, idx) => (
                <div key={idx} className="flex items-start justify-between p-3 text-xs gap-3">
                  <div>
                    <p className="font-semibold text-stone-800">{item.label}</p>
                    <p className="text-stone-500 text-[11px] mt-0.5">{item.reason}</p>
                  </div>
                  <span className="font-mono font-bold tabular-nums shrink-0">{item.points > 0 ? `+${item.points}` : item.points}</span>
                </div>
              ))}
            </div>
          )}

          {analysis.missingDataNotes.length > 0 && (
            <div className="p-3 bg-amber-50 rounded-lg border border-amber-200 text-xs text-amber-900 space-y-1">
              <p className="font-semibold">Missing label data</p>
              <ul className="list-disc list-inside space-y-0.5 text-[11px] text-amber-800">
                {analysis.missingDataNotes.map((note, i) => (
                  <li key={i}>{note}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

function nutriScoreCrossCheck(analysis: INutritionAnalysis) {
  const ns = analysis.nutriScore;
  if (!ns?.grade || !ns.officialGrade) return null;
  return (
    <p className="text-[11px] text-stone-500">
      Cross-check: Open Food Facts publishes Nutri-Score <strong>{ns.officialGrade}</strong> for this product; our calculation gives{' '}
      <strong>{ns.grade}</strong>.
    </p>
  );
}
