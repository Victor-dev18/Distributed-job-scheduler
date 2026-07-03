import { useState, useEffect } from 'react';
import axios from 'axios';
import { Activity, Plus, RefreshCw, Server, RotateCcw } from 'lucide-react'; 

function App() {
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [jobName, setJobName] = useState('');
  const [priority, setPriority] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fetchJobs = async () => {
    try {
      const response = await axios.get('http://localhost:5000/api/jobs');
      setJobs(response.data);
      setLoading(false);
    } catch (error) {
      console.error("Error fetching jobs:", error);
    }
  };

  useEffect(() => {
    fetchJobs();
    const interval = setInterval(fetchJobs, 3000);
    return () => clearInterval(interval);
  }, []);

  const handleCreateJob = async (e) => {
    e.preventDefault();
    if (!jobName) return;
    setIsSubmitting(true);
    try {
      await axios.post('http://localhost:5000/api/jobs', {
        name: jobName,
        payload: { source: "web-dashboard", timestamp: Date.now() },
        priority: parseInt(priority)
      });
      setJobName('');
      setPriority(0);
      fetchJobs(); 
    } catch (error) {
      console.error("Failed to create job", error);
    }
    setIsSubmitting(false);
  };

  // NEW: Function to retry a DLQ job
  const handleRetryJob = async (jobId) => {
    try {
      await axios.post(`http://localhost:5000/api/jobs/${jobId}/retry`);
      fetchJobs(); // Refresh immediately to show it queued
    } catch (error) {
      console.error("Failed to retry job", error);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-300 p-8 font-sans">
      <div className="max-w-5xl mx-auto space-y-6">
        
        <header className="border-b border-cyan-900 pb-4 flex justify-between items-end">
          <div>
            <h1 className="text-3xl font-bold text-cyan-400 tracking-wider flex items-center gap-3">
              <Activity className="w-8 h-8 text-cyan-500" />
              NEURO-NET <span className="text-slate-500 text-xl font-light">| DISTRIBUTED SCHEDULER</span>
            </h1>
            <p className="text-sm text-slate-500 mt-2">Command Center & Live Telemetry</p>
          </div>
          <div className="flex items-center gap-2 text-xs bg-slate-900 px-3 py-1.5 rounded-full border border-slate-800">
            <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse"></span>
            System Online
          </div>
        </header>

        <div className="bg-slate-900 border border-slate-800 rounded-lg p-5 shadow-lg">
          <h2 className="text-sm font-semibold text-cyan-300 mb-4 flex items-center gap-2">
            <Plus className="w-4 h-4" /> Inject New Task
          </h2>
          <form onSubmit={handleCreateJob} className="flex gap-4 items-end">
            <div className="flex-1">
              <label className="block text-xs text-slate-500 mb-1">Job Name / Definition</label>
              <input 
                type="text" 
                value={jobName}
                onChange={(e) => setJobName(e.target.value)}
                placeholder="e.g., Generate Analytics Report"
                className="w-full bg-slate-950 border border-slate-700 rounded p-2 text-sm text-cyan-500 focus:outline-none focus:border-cyan-500 transition-colors"
                required
              />
            </div>
            <div className="w-32">
              <label className="block text-xs text-slate-500 mb-1">Priority (0-10)</label>
              <input 
                type="number" 
                value={priority}
                onChange={(e) => setPriority(e.target.value)}
                min="0" max="10"
                className="w-full bg-slate-950 border border-slate-700 rounded p-2 text-sm text-cyan-500 focus:outline-none focus:border-cyan-500"
              />
            </div>
            <button 
              type="submit" 
              disabled={isSubmitting}
              className="bg-cyan-950 hover:bg-cyan-900 border border-cyan-800 text-cyan-400 px-6 py-2 rounded text-sm font-medium transition-colors disabled:opacity-50"
            >
              {isSubmitting ? 'Deploying...' : 'Deploy Job'}
            </button>
          </form>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-lg shadow-xl overflow-hidden">
          <div className="p-4 bg-slate-800/50 border-b border-slate-700 flex justify-between items-center">
            <h2 className="text-sm font-semibold text-slate-300 flex items-center gap-2">
              <Server className="w-4 h-4 text-slate-500" /> Active Queue
            </h2>
            <span className="flex items-center gap-2 text-xs bg-cyan-950/50 text-cyan-400 px-2 py-1 rounded border border-cyan-900">
              <RefreshCw className="w-3 h-3 animate-spin" /> Live Sync
            </span>
          </div>
          
          {loading ? (
            <div className="p-8 text-center text-slate-500 text-sm animate-pulse">Establishing secure connection...</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse whitespace-nowrap">
                <thead>
                  <tr className="bg-slate-950/50 text-slate-500 text-xs uppercase tracking-wider">
                    <th className="p-4 font-medium">Task ID</th>
                    <th className="p-4 font-medium">Definition</th>
                    <th className="p-4 font-medium">Status</th>
                    <th className="p-4 font-medium">Priority</th>
                    <th className="p-4 font-medium">Assigned Node</th>
                    <th className="p-4 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {jobs.map((job) => (
                    <tr key={job.id} className="border-b border-slate-800 hover:bg-slate-800/30 transition-colors">
                      <td className="p-4 font-mono text-cyan-600 text-sm">#{job.id}</td>
                      <td className="p-4 text-sm text-slate-300">{job.name}</td>
                      <td className="p-4">
                        <span className={`px-2.5 py-1 text-[10px] uppercase tracking-wider font-semibold rounded-full border ${
                          job.status === 'Completed' ? 'bg-emerald-950/30 border-emerald-900/50 text-emerald-500' :
                          job.status === 'Running' ? 'bg-amber-950/30 border-amber-900/50 text-amber-500' :
                          job.status === 'DLQ' ? 'bg-red-950/30 border-red-900/50 text-red-500 animate-pulse' :
                          'bg-slate-800 border-slate-700 text-slate-400'
                        }`}>
                          {job.status}
                        </span>
                      </td>
                      <td className="p-4 text-sm text-slate-400">{job.priority}</td>
                      <td className="p-4 font-mono text-xs text-slate-500">
                        {job.worker_id ? (
                          <span className="flex items-center gap-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-cyan-500"></span>
                            {job.worker_id}
                          </span>
                        ) : 'Unassigned'}
                      </td>
                      <td className="p-4 text-right">
                        {/* NEW: Render Retry button ONLY if status is DLQ */}
                        {job.status === 'DLQ' && (
                          <button 
                            onClick={() => handleRetryJob(job.id)}
                            className="flex items-center gap-1 ml-auto text-xs bg-red-950 hover:bg-red-900 text-red-400 px-3 py-1.5 rounded border border-red-800 transition-colors"
                          >
                            <RotateCcw className="w-3 h-3" /> Retry
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default App;