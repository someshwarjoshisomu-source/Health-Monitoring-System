const MetricCard = ({ title, value, unit, icon, colorClass }) => {
  return (
    <div className={`bg-white p-6 rounded-xl shadow-sm hover:shadow-md transition-shadow duration-200 border border-gray-100 flex items-center`}>
      <div className={`p-4 rounded-xl mr-5 ${colorClass}`}>
        {icon}
      </div>
      <div>
        <h3 className="text-sm font-medium text-gray-500 mb-1">{title}</h3>
        <div className="flex items-baseline">
          <span className="text-3xl font-bold text-gray-900">{value !== undefined ? value : '--'}</span>
          <span className="ml-2 text-sm font-medium text-gray-500">{unit}</span>
        </div>
      </div>
    </div>
  );
};

export default MetricCard;
