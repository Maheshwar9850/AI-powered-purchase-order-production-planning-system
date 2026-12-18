import { useEffect, useRef, useState } from 'react';
import {
  X,
  UploadCloud,
  FileText,
  Loader2,
  AlertTriangle,
  CheckCircle,
  Plus,
  Trash2,
  Sparkles,
} from 'lucide-react';
import {
  extractPurchaseOrder,
  createPurchaseOrder,
  fetchCustomers,
  fetchProducts,
} from '../api/client.js';

const MAX_BYTES = 10 * 1024 * 1024;
const ACCEPTED = ['application/pdf', 'image/png', 'image/jpeg'];
const PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'];

const inputCls =
  'w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100';
const labelCls = 'block text-xs font-semibold uppercase tracking-wide text-slate-500 mb-1.5';

const today = () => new Date().toISOString().slice(0, 10);

function MatchBadge({ status }) {
  const map = {
    MATCHED: { label: 'SKU matched', cls: 'bg-green-50 text-green-700 border-green-200' },
    PARTIAL: { label: 'Matched by name', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
    UNMATCHED: { label: 'Unmatched', cls: 'bg-red-50 text-red-700 border-red-200' },
    MANUAL: { label: 'Manual', cls: 'bg-slate-100 text-slate-600 border-slate-200' },
  };
  const cfg = map[status] || map.MANUAL;
  return (
    <span className={`inline-flex items-center whitespace-nowrap rounded-md border px-2 py-0.5 text-xs font-medium ${cfg.cls}`}>
      {cfg.label}
    </span>
  );
}

const draftToForm = (draft) => ({
  customerId: draft.customerId || '',
  poNumber: draft.poNumber || '',
  poDate: draft.orderDate || today(),
  expectedDeliveryDate: draft.deliveryDate || '',
  priority: PRIORITIES.includes(draft.priority) ? draft.priority : 'MEDIUM',
  notes: '',
  items: (draft.items || []).map((item) => ({
    productId: item.productId || '',
    quantity: item.quantity || '',
    unit: item.unit || 'SET',
    extractedCode: item.productCode,
    extractedDescription: item.description,
    matchStatus: item.matchStatus,
  })),
});

const emptyItem = () => ({
  productId: '',
  quantity: '',
  unit: 'SET',
  extractedCode: '',
  extractedDescription: '',
  matchStatus: 'MANUAL',
});

export default function UploadPOModal({ open, onClose, onCreated }) {
  const [step, setStep] = useState('upload'); // upload | extracting | review
  const [file, setFile] = useState(null);
  const [dragOver, setDragOver] = useState(false);
  const [uploadPct, setUploadPct] = useState(0);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);
  const [form, setForm] = useState(null);
  const [customers, setCustomers] = useState([]);
  const [products, setProducts] = useState([]);
  const [saving, setSaving] = useState(false);
  const inputRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    setStep('upload');
    setFile(null);
    setError(null);
    setResult(null);
    setForm(null);
    setUploadPct(0);
    Promise.all([fetchCustomers(), fetchProducts()])
      .then(([c, p]) => {
        setCustomers(c.data?.data || []);
        setProducts(p.data?.data || []);
      })
      .catch(() => setError('Could not load customers and products.'));
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === 'Escape' && step !== 'extracting' && !saving) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, step, saving, onClose]);

  if (!open) return null;

  const pickFile = (f) => {
    setError(null);
    if (!f) return;
    if (!ACCEPTED.includes(f.type)) {
      setError('Only PDF, PNG or JPG files are accepted.');
      return;
    }
    if (f.size > MAX_BYTES) {
      setError('File is too large. Maximum size is 10 MB.');
      return;
    }
    setFile(f);
  };

  const handleExtract = async () => {
    if (!file) return;
    setStep('extracting');
    setError(null);
    setUploadPct(0);
    try {
      const res = await extractPurchaseOrder(file, (e) => {
        if (e.total) setUploadPct(Math.round((e.loaded / e.total) * 100));
      });
      const data = res.data?.data;
      setResult(data);
      setForm(draftToForm(data.draft));
      setStep('review');
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Extraction failed');
      setStep('upload');
    }
  };

  const setField = (key, value) => setForm((f) => ({ ...f, [key]: value }));
  const setItem = (idx, key, value) =>
    setForm((f) => ({
      ...f,
      items: f.items.map((it, i) => {
        if (i !== idx) return it;
        const next = { ...it, [key]: value };
        if (key === 'productId' && it.matchStatus !== 'MANUAL') next.matchStatus = value ? 'MATCHED' : 'UNMATCHED';
        return next;
      }),
    }));

  const validationErrors = () => {
    if (!form) return ['Nothing to save'];
    const errs = [];
    if (!form.customerId) errs.push('Select a customer.');
    if (!form.expectedDeliveryDate) errs.push('Set a delivery date.');
    if (form.poDate && form.expectedDeliveryDate && form.expectedDeliveryDate < form.poDate)
      errs.push('Delivery date is before the order date.');
    if (form.items.length === 0) errs.push('Add at least one line item.');
    form.items.forEach((it, i) => {
      if (!it.productId) errs.push(`Line ${i + 1}: select a product.`);
      if (!(Number(it.quantity) > 0)) errs.push(`Line ${i + 1}: quantity must be greater than zero.`);
    });
    return errs;
  };

  const handleSubmit = async () => {
    const errs = validationErrors();
    if (errs.length) {
      setError(errs.join(' '));
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const payload = {
        customerId: form.customerId,
        poDate: form.poDate || undefined,
        expectedDeliveryDate: form.expectedDeliveryDate,
        priority: form.priority,
        notes: form.notes,
        documentId: result?.documentId,
        extractionConfidence: result?.draft?.confidence,
        items: form.items.map((it) => ({
          productId: it.productId,
          quantity: Number(it.quantity),
          unit: it.unit || 'SET',
          requiredDeliveryDate: form.expectedDeliveryDate,
        })),
      };
      if (form.poNumber.trim()) payload.poNumber = form.poNumber.trim();
      const res = await createPurchaseOrder(payload);
      const created = res.data?.data;
      onCreated?.(created);
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Could not create purchase order');
      setSaving(false);
    }
  };

  const draft = result?.draft;
  const warnings = draft?.warnings || [];
  const confidencePct = draft ? Math.round((draft.confidence || 0) * 100) : 0;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/50 p-4 sm:p-8">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="upload-po-title"
        className={`w-full rounded-2xl bg-white shadow-2xl ${step === 'review' ? 'max-w-5xl' : 'max-w-xl'}`}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2 id="upload-po-title" className="text-lg font-semibold text-slate-900">
              {step === 'review' ? 'Review extracted purchase order' : 'Upload purchase order'}
            </h2>
            <p className="text-sm text-slate-500">
              {step === 'review'
                ? 'Check and correct the fields before creating the order.'
                : 'PDF, PNG or JPG up to 10 MB. Fields are extracted with OCR and Gemini.'}
            </p>
          </div>
          <button
            onClick={onClose}
            disabled={step === 'extracting' || saving}
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600 disabled:opacity-40"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="px-6 py-5">
          {error && (
            <div className="mb-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Step 1: upload */}
          {step === 'upload' && (
            <>
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOver(false);
                  pickFile(e.dataTransfer.files?.[0]);
                }}
                onClick={() => inputRef.current?.click()}
                className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors ${
                  dragOver ? 'border-blue-500 bg-blue-50' : 'border-slate-300 bg-slate-50 hover:border-blue-400'
                }`}
              >
                <UploadCloud className="mb-3 h-10 w-10 text-blue-500" />
                <p className="text-sm font-medium text-slate-700">Drag and drop a purchase order here</p>
                <p className="mt-1 text-xs text-slate-500">or click to choose a file</p>
                <input
                  ref={inputRef}
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"
                  className="hidden"
                  onChange={(e) => pickFile(e.target.files?.[0])}
                />
              </div>
              {file && (
                <div className="mt-4 flex items-center gap-3 rounded-lg border border-slate-200 px-3 py-2.5">
                  <FileText className="h-5 w-5 text-slate-500" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-800">{file.name}</p>
                    <p className="text-xs text-slate-500">{(file.size / 1024).toFixed(0)} KB</p>
                  </div>
                  <button
                    onClick={() => setFile(null)}
                    className="rounded p-1 text-slate-400 hover:text-red-600"
                    aria-label="Remove file"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              )}
              <div className="mt-6 flex justify-end gap-3">
                <button
                  onClick={onClose}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  onClick={handleExtract}
                  disabled={!file}
                  className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Sparkles className="h-4 w-4" />
                  Extract order
                </button>
              </div>
            </>
          )}

          {/* Extracting */}
          {step === 'extracting' && (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <Loader2 className="mb-4 h-10 w-10 animate-spin text-blue-600" />
              <p className="text-sm font-medium text-slate-800">
                {uploadPct < 100 ? `Uploading… ${uploadPct}%` : 'Extracting with OCR & Gemini...'}
              </p>
              <p className="mt-1 text-xs text-slate-500">Scanned documents can take up to a minute.</p>
              <div className="mt-4 h-1.5 w-64 overflow-hidden rounded-full bg-slate-100">
                <div className="h-full bg-blue-600 transition-all" style={{ width: `${uploadPct}%` }} />
              </div>
            </div>
          )}

          {/* Step 2: review */}
          {step === 'review' && form && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center gap-3 text-sm">
                <span className="inline-flex items-center gap-1.5 text-slate-600">
                  <FileText className="h-4 w-4" />
                  {result.fileName}
                </span>
                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                  {result.extractionMethod === 'OCR' ? 'Read with OCR' : result.extractionMethod === 'PDF_TEXT' ? 'PDF text' : 'No text'}
                </span>
                {result.extractionStatus === 'COMPLETED' ? (
                  <span
                    className={`rounded-md px-2 py-0.5 text-xs font-medium ${
                      confidencePct >= 80 ? 'bg-green-50 text-green-700' : 'bg-amber-50 text-amber-700'
                    }`}
                  >
                    {confidencePct}% confidence
                  </span>
                ) : (
                  <span className="rounded-md bg-red-50 px-2 py-0.5 text-xs font-medium text-red-700">
                    Not extracted, enter manually
                  </span>
                )}
              </div>

              {warnings.length > 0 && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3">
                  <p className="mb-1.5 flex items-center gap-2 text-sm font-semibold text-amber-800">
                    <AlertTriangle className="h-4 w-4" />
                    {warnings.length} item{warnings.length === 1 ? '' : 's'} to check
                  </p>
                  <ul className="list-disc space-y-0.5 pl-6 text-sm text-amber-800">
                    {warnings.map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Header fields */}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <div className="md:col-span-2">
                  <label className={labelCls}>Customer</label>
                  <select
                    className={inputCls}
                    value={form.customerId}
                    onChange={(e) => setField('customerId', e.target.value)}
                  >
                    <option value="">Select customer…</option>
                    {customers.map((c) => (
                      <option key={c._id} value={c._id}>
                        {c.companyName} ({c.customerCode})
                      </option>
                    ))}
                  </select>
                  {draft.customerName && (
                    <p className="mt-1 text-xs text-slate-500">
                      On document: “{draft.customerName}”{' '}
                      {draft.customerId ? (
                        <span className="text-green-700">matched</span>
                      ) : (
                        <span className="text-red-600">no match</span>
                      )}
                    </p>
                  )}
                </div>
                <div>
                  <label className={labelCls}>PO number</label>
                  <input
                    className={inputCls}
                    value={form.poNumber}
                    placeholder="Auto-generate"
                    onChange={(e) => setField('poNumber', e.target.value)}
                  />
                </div>
                <div>
                  <label className={labelCls}>Order date</label>
                  <input
                    type="date"
                    className={inputCls}
                    value={form.poDate}
                    onChange={(e) => setField('poDate', e.target.value)}
                  />
                </div>
                <div>
                  <label className={labelCls}>Delivery date</label>
                  <input
                    type="date"
                    className={`${inputCls} ${!form.expectedDeliveryDate ? 'border-red-300' : ''}`}
                    value={form.expectedDeliveryDate}
                    onChange={(e) => setField('expectedDeliveryDate', e.target.value)}
                  />
                </div>
                <div>
                  <label className={labelCls}>Priority</label>
                  <select
                    className={inputCls}
                    value={form.priority}
                    onChange={(e) => setField('priority', e.target.value)}
                  >
                    {PRIORITIES.map((p) => (
                      <option key={p} value={p}>
                        {p.charAt(0) + p.slice(1).toLowerCase()}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Line items */}
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-800">Line items</h3>
                  <button
                    onClick={() => setField('items', [...form.items, emptyItem()])}
                    className="flex items-center gap-1 rounded-lg px-2 py-1 text-sm font-medium text-blue-600 hover:bg-blue-50"
                  >
                    <Plus className="h-4 w-4" />
                    Add line
                  </button>
                </div>
                <div className="overflow-x-auto rounded-lg border border-slate-200">
                  <table className="w-full text-sm">
                    <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                      <tr>
                        <th className="px-3 py-2">On document</th>
                        <th className="px-3 py-2">Product</th>
                        <th className="px-3 py-2 w-28">Quantity</th>
                        <th className="px-3 py-2 w-24">Unit</th>
                        <th className="px-3 py-2">Match</th>
                        <th className="px-3 py-2 w-10" />
                      </tr>
                    </thead>
                    <tbody>
                      {form.items.length === 0 && (
                        <tr>
                          <td colSpan={6} className="px-3 py-6 text-center text-slate-500">
                            No line items. Use “Add line” to enter them.
                          </td>
                        </tr>
                      )}
                      {form.items.map((it, idx) => (
                        <tr key={idx} className="border-t border-slate-100 align-top">
                          <td className="px-3 py-2">
                            <div className="font-medium text-slate-800">{it.extractedCode || '—'}</div>
                            <div className="text-xs text-slate-500">{it.extractedDescription}</div>
                          </td>
                          <td className="px-3 py-2">
                            <select
                              className={`${inputCls} ${!it.productId ? 'border-red-300' : ''}`}
                              value={it.productId}
                              onChange={(e) => setItem(idx, 'productId', e.target.value)}
                            >
                              <option value="">Select product…</option>
                              {products.map((p) => (
                                <option key={p._id} value={p._id}>
                                  {p.productCode} · {p.name}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="number"
                              min="1"
                              className={inputCls}
                              value={it.quantity}
                              onChange={(e) => setItem(idx, 'quantity', e.target.value)}
                            />
                          </td>
                          <td className="px-3 py-2">
                            <input
                              className={inputCls}
                              value={it.unit}
                              onChange={(e) => setItem(idx, 'unit', e.target.value.toUpperCase())}
                            />
                          </td>
                          <td className="px-3 py-2 pt-3">
                            <MatchBadge status={it.matchStatus} />
                          </td>
                          <td className="px-3 py-2 pt-3">
                            <button
                              onClick={() => setField('items', form.items.filter((_, i) => i !== idx))}
                              className="rounded p-1 text-slate-400 hover:text-red-600"
                              aria-label="Remove line"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div>
                <label className={labelCls}>Notes</label>
                <textarea
                  rows={2}
                  className={inputCls}
                  value={form.notes}
                  onChange={(e) => setField('notes', e.target.value)}
                />
              </div>

              <div className="flex flex-col-reverse gap-3 border-t border-slate-200 pt-4 sm:flex-row sm:justify-between">
                <button
                  onClick={() => {
                    setStep('upload');
                    setError(null);
                  }}
                  disabled={saving}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
                >
                  Upload a different file
                </button>
                <button
                  onClick={handleSubmit}
                  disabled={saving}
                  className="flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle className="h-4 w-4" />}
                  Create purchase order
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
