import { useContext, useEffect, useState } from 'react';
import { AuthContext } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import PageWrapper from '../components/layout/PageWrapper';
import api from '../services/api';
import {
  Droplets,
  AlertTriangle,
  CheckCircle,
  TrendingUp,
  FlaskConical,
  CalendarDays,
  Building2,
  ClipboardList
} from 'lucide-react';

const fields = [
  { key: 'hemoglobin', label: 'Hemoglobin (g/dL)', placeholder: '14.0' },
  { key: 'wbc', label: 'WBC (/mcL)', placeholder: '7500' },
  { key: 'rbc', label: 'RBC (M/mcL)', placeholder: '5.0' },
  { key: 'platelets', label: 'Platelets (/mcL)', placeholder: '250000' },
  { key: 'bloodSugar', label: 'Blood Sugar (mg/dL)', placeholder: '90' },
  { key: 'cholesterol', label: 'Cholesterol (mg/dL)', placeholder: '180' },
  { key: 'creatinine', label: 'Creatinine (mg/dL)', placeholder: '1.0' }
];

const sevColor = (sev) => sev === 'severe'
  ? 'bg-red-100 text-red-700 border-red-200'
  : sev === 'mild'
    ? 'bg-yellow-100 text-yellow-700 border-yellow-200'
    : 'bg-green-100 text-green-700 border-green-200';

const riskColor = (risk) => risk === 'High'
  ? 'bg-red-50 border-red-200 text-red-700'
  : risk === 'Medium'
    ? 'bg-yellow-50 border-yellow-200 text-yellow-700'
    : 'bg-green-50 border-green-200 text-green-700';

const BloodReports = () => {
  const { user, loading } = useContext(AuthContext);
  const navigate = useNavigate();
  const [reports, setReports] = useState([]);
  const [result, setResult] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [parsingUpload, setParsingUpload] = useState(false);
  const [parseWarnings, setParseWarnings] = useState([]);
  const [parseMeta, setParseMeta] = useState(null);
  const [error, setError] = useState('');
  const [selectedReport, setSelectedReport] = useState(null);
  const [form, setForm] = useState({
    reportLabel: '',
    labName: '',
    reportDate: new Date().toISOString().slice(0, 10),
    fastingStatus: 'unknown',
    notes: '',
    hemoglobin: '',
    wbc: '',
    rbc: '',
    platelets: '',
    bloodSugar: '',
    cholesterol: '',
    creatinine: ''
  });

  const fetchReports = async () => {
    try {
      const res = await api.get('/api/blood-reports');
      setReports(res.data);
    } catch (fetchError) {
      console.error(fetchError);
    }
  };

  useEffect(() => {
    if (!loading && !user) navigate('/login');
  }, [user, loading, navigate]);

  useEffect(() => {
    if (user) {
      const timer = setTimeout(() => {
        void fetchReports();
      }, 0);

      return () => clearTimeout(timer);
    }

    return undefined;
  }, [user]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    const values = {};
    const correctedFields = [];
    Object.entries(form).forEach(([key, value]) => {
      if (fields.some((field) => field.key === key) && value !== '') {
        values[key] = parseFloat(value);
        if (parseMeta?.values?.[key] !== undefined && Number(parseMeta.values[key]) !== Number(values[key])) {
          correctedFields.push(key);
        }
      }
    });

    if (Object.keys(values).length === 0) {
      setError('Enter at least one lab value.');
      setSubmitting(false);
      return;
    }

    try {
      const res = await api.post('/api/blood-reports/analyze', {
        values,
        referenceSource: 'WHO',
        reportLabel: form.reportLabel,
        labName: form.labName,
        reportDate: form.reportDate,
        fastingStatus: form.fastingStatus,
        notes: form.notes,
        sourceType: parseMeta ? 'parsed' : 'manual',
        ingestion: parseMeta ? {
          fileName: parseMeta.fileName || '',
          extractionConfidence: parseMeta.confidence,
          fieldConfidence: parseMeta.fieldConfidence || {},
          parserWarnings: parseMeta.parserWarnings || [],
          correctedFields
        } : undefined
      });
      setResult(res.data);
      void fetchReports();
    } catch (submitError) {
      setError(submitError.response?.data?.message || 'Analysis failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUploadParse = async (event) => {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    setParsingUpload(true);
    setParseWarnings([]);

    try {
      const text = await file.text();
      const response = await api.post('/api/blood-reports/parse-upload', {
        fileName: file.name,
        rawText: text
      });

      const parsed = response.data;
      setParseMeta(parsed);

      setForm((previous) => {
        const next = { ...previous };
        fields.forEach((field) => {
          next[field.key] = parsed.values[field.key] !== undefined ? String(parsed.values[field.key]) : previous[field.key];
        });
        return next;
      });
    } catch (uploadError) {
      setParseWarnings(uploadError.response?.data?.parsed?.parserWarnings || [uploadError.response?.data?.message || 'Unable to parse the uploaded report.']);
    } finally {
      setParsingUpload(false);
      event.target.value = '';
    }
  };

  if (loading) {
    return <div className="flex h-screen items-center justify-center bg-[#f8fafc]"><div className="h-12 w-12 animate-spin rounded-full border-b-2 border-blue-700"></div></div>;
  }

  return (
    <PageWrapper>
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900 tracking-tight">Blood Report Analyzer</h1>
        <p className="mt-1 text-sm text-gray-500">Enter a practical blood panel and get a clinically readable interpretation with risk, trend, and follow-up guidance.</p>
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
        <div className="rounded-xl border border-gray-100 bg-white p-6 shadow-sm">
          <h3 className="mb-4 flex items-center text-lg font-semibold text-gray-900"><Droplets className="mr-2 h-5 w-5 text-red-500" /> Enter Values</h3>
          {error && <div className="mb-4 rounded bg-red-50 p-2 text-sm text-red-600">{error}</div>}
          {parseWarnings.length > 0 && (
            <div className="mb-4 rounded border border-yellow-200 bg-yellow-50 p-2 text-sm text-yellow-700">
              {parseWarnings.map((warning, index) => <p key={`${warning}-${index}`}>{warning}</p>)}
            </div>
          )}
          {parseMeta && (
            <div className="mb-4 rounded border border-blue-100 bg-blue-50 p-2 text-xs text-blue-700">
              Parsed from <span className="font-semibold">{parseMeta.fileName || 'uploaded file'}</span> with {Math.round((parseMeta.confidence || 0) * 100)}% extraction confidence. Please review before saving.
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="rounded-lg border border-gray-200 p-3">
              <label className="mb-2 block text-xs font-medium text-gray-600">Upload report text/PDF-exported text for auto-extract</label>
              <input type="file" accept=".txt,.csv,.pdf" onChange={handleUploadParse} className="block w-full text-sm text-gray-600" />
              <p className="mt-2 text-xs text-gray-400">{parsingUpload ? 'Parsing upload...' : 'Tip: if OCR misses a value, you can correct it manually below before saving.'}</p>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-600">Report label</label>
                <div className="relative">
                  <ClipboardList className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
                  <input value={form.reportLabel} onChange={e => setForm({ ...form, reportLabel: e.target.value })} className="block w-full rounded-lg border border-gray-200 py-2 pl-9 pr-3 text-sm" placeholder="Annual checkup" />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-600">Lab / source</label>
                <div className="relative">
                  <Building2 className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
                  <input value={form.labName} onChange={e => setForm({ ...form, labName: e.target.value })} className="block w-full rounded-lg border border-gray-200 py-2 pl-9 pr-3 text-sm" placeholder="Apollo Diagnostics" />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-600">Report date</label>
                <div className="relative">
                  <CalendarDays className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
                  <input type="date" value={form.reportDate} onChange={e => setForm({ ...form, reportDate: e.target.value })} className="block w-full rounded-lg border border-gray-200 py-2 pl-9 pr-3 text-sm" />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-600">Sample context</label>
                <select value={form.fastingStatus} onChange={e => setForm({ ...form, fastingStatus: e.target.value })} className="block w-full rounded-lg border border-gray-200 px-3 py-2 text-sm">
                  <option value="unknown">Unknown</option>
                  <option value="fasting">Fasting</option>
                  <option value="non_fasting">Non-fasting</option>
                </select>
              </div>
            </div>

            {fields.map((field) => (
              <div key={field.key}>
                <label className="mb-1 block text-xs font-medium text-gray-600">{field.label}</label>
                <input type="number" step="any" value={form[field.key]} onChange={e => setForm({ ...form, [field.key]: e.target.value })} className="block w-full rounded-lg border border-gray-200 px-3 py-2 text-sm" placeholder={field.placeholder} />
              </div>
            ))}

            <div>
              <label className="mb-1 block text-xs font-medium text-gray-600">Clinical notes</label>
              <textarea rows="3" value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} className="block w-full rounded-lg border border-gray-200 px-3 py-2 text-sm" placeholder="Optional context: fatigue, follow-up after treatment, non-fasting sample, etc." />
            </div>

            <p className="text-xs text-gray-400">Reference source: WHO-style clinical ranges</p>
            <button type="submit" disabled={submitting} className="w-full rounded-lg bg-blue-600 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:bg-blue-300">
              {submitting ? 'Analyzing...' : 'Analyze Report'}
            </button>
          </form>
        </div>

        <div>
          {result && (
            <div className="space-y-6">
              <div className={`rounded-xl border-2 p-6 text-center ${riskColor(result.analysis.overallRisk)}`}>
                <p className="mb-1 text-xs font-semibold uppercase tracking-wider">Overall Risk</p>
                <p className="text-4xl font-black">{result.analysis.overallRisk}</p>
                <p className="mt-2 text-sm font-medium">{result.analysis.severityLabel}</p>
              </div>

              <div className="rounded-xl border border-gray-100 bg-white p-5 shadow-sm">
                <h4 className="text-sm font-semibold text-gray-900">Clinical Summary</h4>
                <p className="mt-2 text-sm text-gray-700">{result.analysis.summary}</p>
                {result.analysis.trend?.summary && <p className="mt-3 text-sm text-blue-700">Trend: {result.analysis.trend.summary}</p>}
              </div>

              <details className="rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
                <summary className="cursor-pointer text-sm font-semibold text-gray-900">Why this result?</summary>
                <div className="mt-3 space-y-2 text-sm text-gray-700">
                  <div className="inline-flex rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
                    Confidence: {result.analysis?.trust?.confidenceLabel || 'Not available'}
                  </div>
                  {result.analysis?.trust?.missingDataImpact?.level === 'warning' && (
                    <div className="inline-flex rounded-full bg-yellow-100 px-3 py-1 text-xs font-semibold text-yellow-800">
                      {result.analysis.trust.missingDataImpact.message}
                    </div>
                  )}
                  <p className="text-xs uppercase tracking-wider text-gray-500">
                    Model source: {result.analysis?.trust?.modelSource || 'unknown'}
                  </p>
                  {(result.analysis?.trust?.whyChanged?.topRiskFactors || []).length > 0 ? (
                    <ul className="space-y-1">
                      {result.analysis.trust.whyChanged.topRiskFactors.map((factor, index) => (
                        <li key={`${factor}-${index}`}>- {factor}</li>
                      ))}
                    </ul>
                  ) : (
                    <p>No detailed factor explanation available for this report.</p>
                  )}
                </div>
              </details>

              {result.analysis.multiFactorRisks.length > 0 && (
                <div className="rounded-xl border border-red-200 bg-red-50 p-4">
                  <h4 className="mb-2 flex items-center text-sm font-bold text-red-800"><AlertTriangle className="mr-2 h-4 w-4" /> Multi-Factor Risks</h4>
                  <ul className="space-y-1">
                    {result.analysis.multiFactorRisks.map((item, index) => <li key={index} className="text-sm text-red-700">- {item}</li>)}
                  </ul>
                </div>
              )}

              <div className="rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
                <h4 className="mb-3 text-sm font-semibold text-gray-900">Parameter Analysis</h4>
                <div className="space-y-2">
                  {result.analysis.abnormalities.map((item, index) => (
                    <div key={index} className={`flex items-center justify-between rounded-lg border p-2.5 ${sevColor(item.severity)}`}>
                      <div>
                        <span className="text-sm font-medium capitalize">{item.parameter.replace(/([A-Z])/g, ' $1')}</span>
                        <span className="ml-2 text-xs opacity-75">({item.normalRange})</span>
                      </div>
                      <div className="flex items-center">
                        <span className="mr-2 text-sm font-bold">{item.value}</span>
                        {item.severity === 'normal' ? <CheckCircle className="h-4 w-4" /> : <AlertTriangle className="h-4 w-4" />}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {result.analysis.keyFindings?.length > 0 && (
                <div className="rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
                  <h4 className="mb-2 flex items-center text-sm font-semibold text-gray-900"><FlaskConical className="mr-2 h-4 w-4 text-rose-500" /> Key Findings</h4>
                  <ul className="space-y-1">
                    {result.analysis.keyFindings.map((item, index) => <li key={index} className="text-sm text-gray-700">- {item}</li>)}
                  </ul>
                </div>
              )}

              {result.analysis.recommendations?.length > 0 && (
                <div className="rounded-xl border border-emerald-100 bg-emerald-50 p-4">
                  <h4 className="mb-2 text-sm font-semibold text-emerald-900">Recommended Follow-Up</h4>
                  <ul className="space-y-1">
                    {result.analysis.recommendations.map((item, index) => <li key={index} className="text-sm text-emerald-800">- {item}</li>)}
                  </ul>
                </div>
              )}

              {result.analysis.urgentActions?.length > 0 && (
                <div className="rounded-xl border border-red-200 bg-red-50 p-4">
                  <h4 className="mb-2 text-sm font-semibold text-red-900">Urgent Actions</h4>
                  <ul className="space-y-1">
                    {result.analysis.urgentActions.map((item, index) => <li key={index} className="text-sm text-red-800">- {item}</li>)}
                  </ul>
                </div>
              )}

              {result.analysis.insights.length > 0 && (
                <div className="rounded-xl border border-blue-100 bg-blue-50 p-4">
                  <h4 className="mb-2 flex items-center text-sm font-semibold text-blue-900"><TrendingUp className="mr-2 h-4 w-4" /> Insights</h4>
                  <ul className="space-y-1">
                    {result.analysis.insights.map((item, index) => <li key={index} className="text-sm text-blue-800">- {item}</li>)}
                  </ul>
                </div>
              )}
            </div>
          )}

          {selectedReport && (
            <div className="mt-6 space-y-4 rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-sm font-semibold text-gray-900">{selectedReport.reportLabel || 'Blood panel details'}</h4>
                  <p className="text-xs text-gray-500">
                    {new Date(selectedReport.reportDate || selectedReport.createdAt).toLocaleDateString()}
                    {selectedReport.labName ? ` | ${selectedReport.labName}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedReport(null)}
                  className="rounded-lg border border-gray-200 px-3 py-1 text-xs font-semibold text-gray-600 hover:bg-gray-50"
                >
                  Close
                </button>
              </div>

              <div className={`rounded-xl border p-4 ${riskColor(selectedReport.analysis?.overallRisk)}`}>
                <p className="text-xs font-semibold uppercase tracking-wider">Overall Risk</p>
                <p className="mt-1 text-2xl font-bold">{selectedReport.analysis?.overallRisk || 'Unknown'}</p>
                <p className="mt-1 text-sm">{selectedReport.analysis?.severityLabel || 'No severity label'}</p>
              </div>

              <div className="rounded-lg bg-gray-50 p-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">Summary</p>
                <p className="mt-2 text-sm text-gray-700">{selectedReport.analysis?.summary || 'No summary available.'}</p>
                {selectedReport.analysis?.doctorSummary && (
                  <p className="mt-2 text-sm text-blue-800">{selectedReport.analysis.doctorSummary}</p>
                )}
              </div>

              {(selectedReport.analysis?.keyFindings || []).length > 0 && (
                <div className="rounded-lg border border-gray-100 p-4">
                  <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">Key Findings</p>
                  <ul className="mt-2 space-y-1 text-sm text-gray-700">
                    {selectedReport.analysis.keyFindings.map((item, index) => <li key={`${item}-${index}`}>- {item}</li>)}
                  </ul>
                </div>
              )}

              {(selectedReport.analysis?.recommendations || []).length > 0 && (
                <div className="rounded-lg border border-emerald-100 bg-emerald-50 p-4">
                  <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">Recommendations</p>
                  <ul className="mt-2 space-y-1 text-sm text-emerald-800">
                    {selectedReport.analysis.recommendations.map((item, index) => <li key={`${item}-${index}`}>- {item}</li>)}
                  </ul>
                </div>
              )}

              {(selectedReport.analysis?.urgentActions || []).length > 0 && (
                <div className="rounded-lg border border-red-200 bg-red-50 p-4">
                  <p className="text-xs font-semibold uppercase tracking-wider text-red-700">Urgent Actions</p>
                  <ul className="mt-2 space-y-1 text-sm text-red-800">
                    {selectedReport.analysis.urgentActions.map((item, index) => <li key={`${item}-${index}`}>- {item}</li>)}
                  </ul>
                </div>
              )}
            </div>
          )}

          {reports.length > 0 && (
            <div className="mt-6 rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
              <h4 className="mb-3 text-sm font-semibold text-gray-900">Past Reports</h4>
              <div className="space-y-3">
                {reports.slice(0, 5).map((report) => (
                  <button
                    key={report._id}
                    type="button"
                    onClick={() => setSelectedReport(report)}
                    className="w-full rounded-lg p-3 text-left hover:bg-gray-50"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-gray-600">{new Date(report.reportDate || report.createdAt).toLocaleDateString()}</span>
                      <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${riskColor(report.analysis?.overallRisk)}`}>{report.analysis?.overallRisk || 'N/A'}</span>
                    </div>
                    <p className="mt-1 text-sm font-medium text-gray-800">{report.reportLabel || 'Blood panel'}</p>
                    <p className="mt-1 text-xs text-gray-500">{report.analysis?.summary}</p>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </PageWrapper>
  );
};

export default BloodReports;
