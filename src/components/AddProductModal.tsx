import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  PackagePlus,
  Camera,
  Loader2,
  CheckCircle2,
  MinusCircle,
  AlertTriangle,
  XCircle,
  ExternalLink,
  Sparkles,
  ArrowLeft,
  Trash2,
} from 'lucide-react';
import { api } from '../services/api';
import { IFormattedProduct, IProductLookupResult } from '../types';

interface AddProductModalProps {
  isOpen: boolean;
  initialBarcode?: string;
  region?: string;
  onClose: () => void;
  onSaved: (product: IFormattedProduct) => void;
}

const NUTRIENT_FIELDS: Array<{ key: string; label: string; unit: string }> = [
  { key: 'energy-kcal', label: 'Energy', unit: 'kcal' },
  { key: 'carbohydrates', label: 'Carbohydrates', unit: 'g' },
  { key: 'sugars', label: 'Sugars', unit: 'g' },
  { key: 'proteins', label: 'Protein', unit: 'g' },
  { key: 'fat', label: 'Total fat', unit: 'g' },
  { key: 'saturated-fat', label: 'Saturated fat', unit: 'g' },
  { key: 'fiber', label: 'Fibre', unit: 'g' },
  { key: 'salt', label: 'Salt', unit: 'g' },
];

const METHOD_LABEL: Record<string, { text: string; tone: string }> = {
  label_photo: { text: 'Read from your label photos', tone: 'bg-emerald-50 border-emerald-200 text-emerald-900' },
  off_name_match: { text: 'Matched on Open Food Facts', tone: 'bg-emerald-50 border-emerald-200 text-emerald-900' },
  ai_web_lookup: { text: 'Found by AI web search — please check against the pack', tone: 'bg-amber-50 border-amber-200 text-amber-900' },
  manual: { text: 'Nothing found automatically — enter details from the pack', tone: 'bg-stone-100 border-stone-200 text-stone-800' },
};

/** Downscale a photo in the browser so uploads stay small (label text stays legible at 1600px) */
function compressImage(file: File, maxSide: number, quality: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not read image'));
    };
    img.src = url;
  });
}

export const AddProductModal: React.FC<AddProductModalProps> = ({ isOpen, initialBarcode, region, onClose, onSaved }) => {
  const [step, setStep] = useState<'details' | 'review'>('details');
  const [barcode, setBarcode] = useState('');
  const [name, setName] = useState('');
  const [brand, setBrand] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lookup, setLookup] = useState<IProductLookupResult | null>(null);

  // Editable review fields
  const [category, setCategory] = useState('');
  const [servingSize, setServingSize] = useState('');
  const [ingredientsText, setIngredientsText] = useState('');
  const [nutrients, setNutrients] = useState<Record<string, string>>({});
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setStep('details');
    setBarcode(initialBarcode || '');
    setName('');
    setBrand('');
    setPhotos([]);
    setError(null);
    setLookup(null);
  }, [isOpen, initialBarcode]);

  if (!isOpen) return null;

  const addPhotos = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    try {
      const compressed = await Promise.all(files.slice(0, 3 - photos.length).map((f) => compressImage(f, 1600, 0.82)));
      setPhotos((prev) => [...prev, ...compressed].slice(0, 3));
    } catch {
      setError('One of the photos could not be read. Try a JPEG or PNG image.');
    }
  };

  const runLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!/^\d{6,14}$/.test(barcode.trim())) return setError('Enter the barcode digits printed under the barcode (6–14 digits).');
    if (!name.trim() || !brand.trim()) return setError('Enter the product name and brand.');
    setBusy(true);
    try {
      const res = await api.lookupNewProduct({ barcode: barcode.trim(), name: name.trim(), brand: brand.trim(), images: photos, region });
      setLookup(res);
      setCategory(res.draft.category || '');
      setServingSize(res.draft.servingSize || '');
      setIngredientsText(res.draft.ingredientsText || '');
      setNutrients(
        Object.fromEntries(
          NUTRIENT_FIELDS.map((f) => {
            const v = res.draft.nutrients[f.key];
            return [f.key, v !== undefined && v !== null ? String(Math.round(v * 100) / 100) : ''];
          })
        )
      );
      setStep('review');
    } catch (err: any) {
      setError(err.message || 'Lookup failed. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    if (!lookup) return;
    setError(null);
    setBusy(true);
    try {
      const numeric: Record<string, number> = {};
      for (const f of NUTRIENT_FIELDS) {
        const raw = nutrients[f.key]?.trim();
        if (raw) {
          const n = Number(raw.replace(',', '.'));
          if (isNaN(n) || n < 0) throw new Error(`${f.label} must be a number`);
          numeric[f.key] = n;
        }
      }
      for (const extra of ['trans-fat', 'added-sugars']) {
        if (lookup.draft.nutrients[extra] !== undefined) numeric[extra] = lookup.draft.nutrients[extra];
      }
      const thumbnail = photos[0]
        ? await fetch(photos[0])
            .then((r) => r.blob())
            .then((b) => compressImage(new File([b], 'front.jpg', { type: 'image/jpeg' }), 400, 0.7))
        : lookup.draft.image;

      const edited =
        ingredientsText.trim() !== (lookup.draft.ingredientsText || '').trim() ||
        NUTRIENT_FIELDS.some((f) => {
          const before = lookup.draft.nutrients[f.key];
          const after = numeric[f.key];
          return (before === undefined) !== (after === undefined) || (before !== undefined && Math.abs(before - (after ?? 0)) > 0.01);
        });

      const res = await api.contributeProduct(
        {
          ...lookup.draft,
          barcode: barcode.trim(),
          name: name.trim(),
          brand: brand.trim(),
          category: category.trim(),
          servingSize: servingSize.trim(),
          ingredientsText: ingredientsText.trim(),
          nutrients: numeric,
          image: thumbnail,
          provenance: {
            ...lookup.provenance,
            note: edited ? `${lookup.provenance.note || ''} Reviewed and edited by the submitter.`.trim() : lookup.provenance.note,
          },
        },
        region
      );
      onSaved(res.product);
    } catch (err: any) {
      setError(err.message || 'Could not save the product.');
    } finally {
      setBusy(false);
    }
  };

  const method = lookup ? METHOD_LABEL[lookup.provenance.method] || METHOD_LABEL.manual : null;
  const preview = lookup?.preview.nutritionAnalysis;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-stone-900/60 backdrop-blur-xs">
      <div className="relative w-full max-w-2xl bg-[#FBF9F5] rounded-2xl border border-stone-200 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        <div className="flex items-center justify-between px-6 py-4 border-b border-stone-200 bg-white">
          <div className="flex items-center gap-2">
            {step === 'review' && (
              <button onClick={() => setStep('details')} className="p-1 -ml-1 rounded-lg text-stone-500 hover:bg-stone-100" title="Back">
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <PackagePlus className="w-5 h-5 text-emerald-800" />
            <h2 className="font-display font-bold text-lg text-stone-900">{step === 'details' ? 'Add a product' : 'Check the details'}</h2>
          </div>
          <button onClick={onClose} className="p-1 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100 transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto p-6 space-y-5">
          {step === 'details' && (
            <form onSubmit={runLookup} className="space-y-5">
              <p className="text-sm text-stone-600">
                This product isn't in our database yet. Tell us what it is and we'll find its real ingredients and nutrition table, then score it.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="space-y-1 sm:col-span-1">
                  <span className="text-xs font-semibold text-stone-700">Barcode</span>
                  <input
                    value={barcode}
                    onChange={(e) => setBarcode(e.target.value.replace(/\D/g, ''))}
                    inputMode="numeric"
                    placeholder="8901063…"
                    className="w-full px-3 py-2 text-sm font-mono bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
                  />
                </label>
                <label className="space-y-1 sm:col-span-2">
                  <span className="text-xs font-semibold text-stone-700">Product name</span>
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Milk Bikis"
                    className="w-full px-3 py-2 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
                  />
                </label>
                <label className="space-y-1 sm:col-span-3">
                  <span className="text-xs font-semibold text-stone-700">Brand</span>
                  <input
                    value={brand}
                    onChange={(e) => setBrand(e.target.value)}
                    placeholder="e.g. Britannia"
                    className="w-full px-3 py-2 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
                  />
                </label>
              </div>

              <div className="space-y-2">
                <div>
                  <p className="text-xs font-semibold text-stone-700">Label photos (optional, most accurate)</p>
                  <p className="text-[11px] text-stone-500">
                    Photograph the <strong>ingredients list</strong> and the <strong>nutrition table</strong> on the back of the pack. Up to 3 photos.
                  </p>
                </div>
                <input ref={fileRef} type="file" accept="image/*" capture="environment" multiple className="hidden" onChange={addPhotos} />
                <div className="flex flex-wrap gap-2">
                  {photos.map((p, i) => (
                    <div key={i} className="relative w-20 h-20 rounded-lg overflow-hidden border border-stone-300">
                      <img src={p} alt={`Label photo ${i + 1}`} className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={() => setPhotos((prev) => prev.filter((_, j) => j !== i))}
                        className="absolute top-1 right-1 p-1 rounded-full bg-stone-900/70 text-white"
                        title="Remove photo"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                  {photos.length < 3 && (
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      className="w-20 h-20 rounded-lg border-2 border-dashed border-stone-300 hover:border-emerald-600 flex flex-col items-center justify-center text-stone-500 hover:text-emerald-800 text-[10px] gap-1"
                    >
                      <Camera className="w-5 h-5" />
                      Add photo
                    </button>
                  )}
                </div>
              </div>

              {error && <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-2.5">{error}</p>}

              <button
                type="submit"
                disabled={busy}
                className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-emerald-800 hover:bg-emerald-900 disabled:opacity-60 text-white text-sm font-semibold rounded-lg shadow-xs transition-colors"
              >
                {busy ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    {photos.length ? 'Reading your photos & searching…' : 'Searching for this product…'}
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    Find ingredients & score it
                  </>
                )}
              </button>
            </form>
          )}

          {step === 'review' && lookup && method && (
            <div className="space-y-5">
              <div className={`p-3.5 rounded-xl border text-xs space-y-2 ${method.tone}`}>
                <p className="font-semibold">{method.text}</p>
                {lookup.provenance.note && <p>{lookup.provenance.note}</p>}
                <ul className="space-y-1">
                  {lookup.steps.map((s, i) => (
                    <li key={i} className="flex items-start gap-1.5">
                      {s.status === 'used' && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-px" />}
                      {s.status === 'no_result' && <MinusCircle className="w-3.5 h-3.5 text-stone-500 shrink-0 mt-px" />}
                      {s.status === 'skipped' && <MinusCircle className="w-3.5 h-3.5 text-stone-400 shrink-0 mt-px" />}
                      {s.status === 'failed' && <XCircle className="w-3.5 h-3.5 text-rose-600 shrink-0 mt-px" />}
                      <span>
                        <span className="font-medium">{s.step}:</span> {s.detail}
                      </span>
                    </li>
                  ))}
                </ul>
                {(lookup.provenance.sources?.length ?? 0) > 0 && (
                  <div className="flex flex-wrap gap-x-3 gap-y-1 pt-1">
                    {lookup.provenance.sources!.map((s, i) => (
                      <a key={i} href={s.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 underline underline-offset-2">
                        {s.title.slice(0, 50)}
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    ))}
                  </div>
                )}
                {!lookup.aiAvailable && (
                  <p className="text-[11px] opacity-80">
                    Reading label photos and AI web search need a Gemini API key on the server (GEMINI_API_KEY).
                  </p>
                )}
              </div>

              {lookup.found && preview && (
                <div className="flex items-center justify-between p-4 bg-white rounded-xl border border-stone-200">
                  <div>
                    <p className="text-xs uppercase tracking-wider text-stone-500 font-semibold">Estimated health score</p>
                    <p className="text-[11px] text-stone-500">
                      {preview.nutriScore?.grade ? `Nutri-Score ${preview.nutriScore.grade} · ` : ''}
                      {preview.novaGroup ? `NOVA ${preview.novaGroup} · ` : ''}
                      {(preview.ingredientFindings || []).filter((f) => f.risk !== 'none').length} ingredient(s) of concern
                    </p>
                  </div>
                  <div className="flex items-baseline gap-1">
                    <span className="font-display font-bold text-3xl tabular-nums text-emerald-900">{preview.healthScore}</span>
                    <span className="text-xs text-stone-500">/ 100 · {preview.healthScoreGrade}</span>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-xs font-semibold text-stone-700">Category</span>
                  <input
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    placeholder="e.g. Biscuits"
                    className="w-full px-3 py-2 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-xs font-semibold text-stone-700">Serving size</span>
                  <input
                    value={servingSize}
                    onChange={(e) => setServingSize(e.target.value)}
                    placeholder="e.g. 30 g"
                    className="w-full px-3 py-2 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-stone-700">Ingredients (as printed on the pack)</span>
                <textarea
                  value={ingredientsText}
                  onChange={(e) => setIngredientsText(e.target.value)}
                  rows={4}
                  placeholder="Refined wheat flour (maida), sugar, edible vegetable oil (palm), …"
                  className="w-full px-3 py-2 text-xs leading-relaxed bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
                />
              </label>

              <div className="space-y-2">
                <p className="text-xs font-semibold text-stone-700">Nutrition per 100 g (or 100 ml)</p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {NUTRIENT_FIELDS.map((f) => (
                    <label key={f.key} className="space-y-0.5">
                      <span className="text-[11px] text-stone-600">
                        {f.label} <span className="text-stone-400">({f.unit})</span>
                      </span>
                      <input
                        value={nutrients[f.key] ?? ''}
                        onChange={(e) => setNutrients((prev) => ({ ...prev, [f.key]: e.target.value }))}
                        inputMode="decimal"
                        placeholder="—"
                        className="w-full px-2.5 py-1.5 text-sm tabular-nums bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
                      />
                    </label>
                  ))}
                </div>
              </div>

              {lookup.provenance.method === 'ai_web_lookup' && (
                <p className="flex items-start gap-1.5 text-[11px] text-amber-800">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-px" />
                  AI web results can be wrong or out of date. Compare with the pack before saving.
                </p>
              )}

              {error && <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-2.5">{error}</p>}

              <button
                onClick={save}
                disabled={busy}
                className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-emerald-800 hover:bg-emerald-900 disabled:opacity-60 text-white text-sm font-semibold rounded-lg shadow-xs transition-colors"
              >
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                Save product & see full score
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
