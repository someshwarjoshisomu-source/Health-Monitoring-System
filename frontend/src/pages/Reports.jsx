import PageWrapper from '../components/layout/PageWrapper';
import PatientReports from '../components/reports/PatientReports';

const Reports = () => (
  <PageWrapper>
    <div className="mb-8">
      <h1 className="text-3xl font-bold tracking-tight text-gray-900">Medical Reports</h1>
      <p className="mt-1 text-sm text-gray-500">View your report history and current risk summaries.</p>
    </div>
    <PatientReports />
  </PageWrapper>
);

export default Reports;
