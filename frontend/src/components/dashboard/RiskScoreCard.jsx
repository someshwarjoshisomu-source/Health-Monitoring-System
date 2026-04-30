import { ShieldAlert, ShieldCheck, Shield } from 'lucide-react';
import { useState } from 'react';

const RiskScoreCard = ({ riskLevel, confidence, summary, predictionEngine, riskFactors = [], recommendations = [], trust = null }) => {
  const [showWhy, setShowWhy] = useState(false);
  const config = {
    Low: {
      styles: 'bg-green-50 border-green-200 text-green-700',
      icon: <ShieldCheck className="h-12 w-12 text-green-600 mb-4" />,
      title: 'Safe',
      description: 'Your health trends are looking good. Keep up the good work!',
    },
    Medium: {
      styles: 'bg-yellow-50 border-yellow-200 text-yellow-700',
      icon: <Shield className="h-12 w-12 text-yellow-600 mb-4" />,
      title: 'Caution',
      description: 'Some of your recent metrics show slight deviations. Monitor your health and consider resting.',
    },
    High: {
      styles: 'bg-red-50 border-red-200 text-red-700',
      icon: <ShieldAlert className="h-12 w-12 text-red-600 mb-4" />,
      title: 'Alert',
      description: 'Warning! Your health metrics indicate a high risk. Please consult a doctor or alert your caregiver.',
    },
    default: {
      styles: 'bg-gray-50 border-gray-200 text-gray-700',
      icon: <Shield className="h-12 w-12 text-gray-400 mb-4" />,
      title: 'No Data',
      description: 'Enter your health data to receive a risk prediction.',
    }
  };

  const { styles, icon, title, description } = config[riskLevel] || config.default;
  const confidenceLabel = trust?.confidenceLabel || (
    confidence !== null && confidence !== undefined
      ? (confidence >= 0.85 ? 'High confidence' : confidence >= 0.65 ? 'Moderate confidence' : 'Low confidence')
      : 'Not available'
  );
  const modelSource = trust?.modelSource || (predictionEngine?.includes('fallback') ? 'fallback' : 'ml');
  const topRiskFactors = trust?.whyChanged?.topRiskFactors?.length ? trust.whyChanged.topRiskFactors : riskFactors;

  return (
    <div className={`col-span-full md:col-span-1 border rounded-2xl p-8 flex flex-col items-center justify-center text-center shadow-sm transition-all duration-300 ${styles}`}>
      {icon}
      <h2 className="text-sm font-semibold uppercase tracking-wider mb-2 opacity-80">Current Risk Status</h2>
      <h1 className="text-5xl font-black mb-4 tracking-tight">{title}</h1>
      <p className="max-w-xs text-sm font-medium opacity-90 mb-3">{summary || description}</p>
      
      {confidence !== null && confidence !== undefined && (
        <div className="mt-2 inline-flex items-center px-3 py-1 rounded-full bg-white bg-opacity-50 text-sm font-bold shadow-sm">
          AI Confidence: {(confidence * 100).toFixed(0)}%
        </div>
      )}
      <div className="mt-2 inline-flex items-center rounded-full bg-white/60 px-3 py-1 text-xs font-semibold">
        {confidenceLabel}
      </div>

      {trust?.missingDataImpact?.level === 'warning' && (
        <div className="mt-2 rounded-full bg-yellow-100 px-3 py-1 text-xs font-semibold text-yellow-800">
          Data quality note: {trust.missingDataImpact.message}
        </div>
      )}

      {predictionEngine && (
        <p className="mt-3 text-xs font-semibold uppercase tracking-wider opacity-70">
          Engine: {predictionEngine} ({modelSource})
        </p>
      )}

      <button
        type="button"
        onClick={() => setShowWhy((previous) => !previous)}
        className="mt-4 text-xs font-semibold uppercase tracking-wider underline underline-offset-2"
      >
        Why this result?
      </button>

      {showWhy && (
        <div className="mt-3 w-full rounded-xl bg-white/50 p-4 text-left">
          <p className="text-xs font-semibold uppercase tracking-wider opacity-80">Top Factors</p>
          {topRiskFactors?.length > 0 ? (
            <ul className="mt-2 space-y-2 text-sm opacity-90">
              {topRiskFactors.slice(0, 3).map((factor) => (
                <li key={factor}>{factor}</li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm opacity-80">No factor-level explanation available for this entry.</p>
          )}
        </div>
      )}

      {recommendations.length > 0 && (
        <div className="mt-4 w-full rounded-xl bg-white/40 p-4 text-left">
          <p className="text-xs font-semibold uppercase tracking-wider opacity-80">Next Step</p>
          <p className="mt-2 text-sm opacity-90">{recommendations[0]}</p>
        </div>
      )}
    </div>
  );
};

export default RiskScoreCard;
