import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';

const MetricsChart = ({ data }) => {
  // Format data for chart (reverse so chronological is left to right)
  const chartData = [...data].reverse().map((record) => {
    const date = new Date(record.createdAt);
    return {
      date: `${date.getMonth() + 1}/${date.getDate()} ${date.getHours()}:${date.getMinutes().toString().padStart(2, '0')}`,
      heartRate: record.heartRate,
      sleep: record.sleep,
      activity: record.activity,
    };
  });

  if (chartData.length === 0) {
    return (
      <div className="h-64 flex items-center justify-center bg-gray-50 rounded-xl border border-gray-100">
        <p className="text-gray-500 font-medium">No health data available yet.</p>
      </div>
    );
  }

  return (
    <div className="min-w-0 bg-white p-6 rounded-xl shadow-sm border border-gray-100">
      <h3 className="text-lg font-semibold text-gray-900 mb-6">Recent Health Trends</h3>
      <div className="h-80 min-h-[320px] w-full min-w-0">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={chartData}
            margin={{
              top: 5,
              right: 30,
              left: 20,
              bottom: 5,
            }}
          >
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f0f0f0" />
            <XAxis 
              dataKey="date" 
              tick={{ fontSize: 12, fill: '#6b7280' }} 
              tickMargin={10} 
              axisLine={false} 
              tickLine={false} 
            />
            <YAxis 
              yAxisId="left" 
              tick={{ fontSize: 12, fill: '#6b7280' }} 
              axisLine={false} 
              tickLine={false} 
            />
            <YAxis 
              yAxisId="right" 
              orientation="right" 
              tick={{ fontSize: 12, fill: '#6b7280' }} 
              axisLine={false} 
              tickLine={false} 
            />
            <Tooltip 
              contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1)' }}
            />
            <Legend wrapperStyle={{ paddingTop: '20px' }} />
            <Line 
              yAxisId="left" 
              type="monotone" 
              dataKey="heartRate" 
              stroke="#ef4444" 
              strokeWidth={3} 
              activeDot={{ r: 6 }} 
              name="Heart Rate (bpm)" 
            />
            <Line 
              yAxisId="right" 
              type="monotone" 
              dataKey="sleep" 
              stroke="#6366f1" 
              strokeWidth={3} 
              name="Sleep (hrs)" 
            />
            <Line 
              yAxisId="left" 
              type="monotone" 
              dataKey="activity" 
              stroke="#22c55e" 
              strokeWidth={3} 
              name="Activity (mins)" 
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};

export default MetricsChart;
