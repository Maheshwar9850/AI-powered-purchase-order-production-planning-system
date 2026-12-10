import { useState, useMemo } from 'react';
import {
  CheckCircle,
  XCircle,
  Clock,
  Shield,
  Loader2,
  AlertTriangle,
  Search,
  ArrowRight,
} from 'lucide-react';
import { LoadingTable, ErrorState } from '../components/Loading.jsx';
import { useFetch } from '../hooks/useFetch.js';
import { fetchApprovals, approveRequest, rejectRequest } from '../api/client.js';
import { formatDateTime, timeAgo } from '../utils/formatters.js';

// Status badge component
function ApprovalStatusBadge({ status }) {
  const s = (status || '').toUpperCase();
  const map = {
    PENDING: { label: 'Pending', cls: 'badge badge--awaiting-approval' },
    APPROVED: { label: 'Approved', cls: 'badge badge--approved' },
    REJECTED: { label: 'Rejected', cls: 'badge badge--rejected' },
  };
  const cfg = map[s] || { label: status, cls: 'badge badge--awaiting-approval' };
  return <span className={cfg.cls}>{cfg.label}</span>;
}

export default function Approvals() {
  const { data: approvals, loading, error, refetch } = useFetch(fetchApprovals, []);
  const [actionLoading, setActionLoading] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState('all');

  const handleAction = async (id, action) => {
    setActionLoading(id);
    setFeedback(null);
    try {
      if (action === 'approve') {
        await approveRequest(id);
        setFeedback({ type: 'success', message: 'Approved successfully!' });
      } else {
        await rejectRequest(id);
        setFeedback({ type: 'success', message: 'Rejected successfully.' });
      }
      refetch();
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err.response?.data?.message || 'Action failed',
      });
    } finally {
      setActionLoading(null);
    }
  };

  // Compute KPI data
  const kpiData = useMemo(() => {
    if (!approvals || !Array.isArray(approvals)) {
      return { totalApprovals: 0, pending: 0, processed: 0 };
    }
    const totalApprovals = approvals.length;
    const pending = approvals.filter((a) => a.status === 'PENDING').length;
    const processed = approvals.filter((a) => a.status !== 'PENDING').length;
    return { totalApprovals, pending, processed };
  }, [approvals]);

  // Filter approvals
  const filteredApprovals = useMemo(() => {
    if (!approvals || !Array.isArray(approvals)) return [];
    
    return approvals.filter(approval => {
      const matchesSearch = 
        searchQuery === '' ||
        approval.entityId?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        approval.comments?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        approval.description?.toLowerCase().includes(searchQuery.toLowerCase());
      
      const matchesType = 
        filterType === 'all' ||
        filterType === 'PENDING' && approval.status === 'PENDING' ||
        filterType === 'PROCESSED' && approval.status !== 'PENDING' ||
        filterType === 'PRODUCTION_PLAN' && approval.entityType === 'PRODUCTION_PLAN' ||
        filterType === 'PURCHASE_REQUEST' && approval.entityType === 'PURCHASE_REQUEST';
      
      return matchesSearch && matchesType;
    });
  }, [approvals, searchQuery, filterType]);

  // Filter counts
  const filterCounts = useMemo(() => {
    if (!approvals || !Array.isArray(approvals)) {
      return { all: 0, pending: 0, processed: 0, productionPlan: 0, purchaseRequest: 0 };
    }
    const pending = approvals.filter(a => a.status === 'PENDING').length;
    const processed = approvals.filter(a => a.status !== 'PENDING').length;
    const productionPlan = approvals.filter(a => a.entityType === 'PRODUCTION_PLAN').length;
    const purchaseRequest = approvals.filter(a => a.entityType === 'PURCHASE_REQUEST').length;
    return { all: approvals.length, pending, processed, productionPlan, purchaseRequest };
  }, [approvals]);

  // Split into pending and processed
  const pendingList = filteredApprovals.filter((a) => a.status === 'PENDING');
  const processedList = filteredApprovals.filter((a) => a.status !== 'PENDING');

  if (loading) return <LoadingTable rows={5} cols={5} />;
  if (error) return <ErrorState message={error} onRetry={refetch} />;

  const handleFilterClick = (type) => {
    setFilterType(type);
  };

  return (
    <div>
      {/* Page Header */}
      <div className="dashboard-header">
        <div>
          <h1>Approvals</h1>
          <p>Review and authorize pending workflow actions.</p>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mb-6">
        {/* Total Approvals */}
        <div
          className="kpi-card kpi-card--blue"
          onClick={() => handleFilterClick('all')}
        >
          <div className="kpi-card-header">
            <div className="kpi-card-icon kpi-card-icon--blue">
              <Shield />
            </div>
          </div>
          <div className="kpi-card-title">Total Approvals</div>
          <div className="kpi-card-value">{kpiData.totalApprovals}</div>
          <div className="kpi-card-footer">
            <span className="kpi-card-sub">All workflow requests</span>
            <div className="kpi-card-arrow kpi-card-arrow--blue">
              <ArrowRight />
            </div>
          </div>
        </div>

        {/* Pending */}
        <div
          className="kpi-card kpi-card--orange"
          onClick={() => handleFilterClick('PENDING')}
        >
          <div className="kpi-card-header">
            <div className="kpi-card-icon kpi-card-icon--orange">
              <Clock />
            </div>
          </div>
          <div className="kpi-card-title">Pending</div>
          <div className="kpi-card-value">{kpiData.pending}</div>
          <div className="kpi-card-footer">
            <span className="kpi-card-sub">Requires your action</span>
            <div className="kpi-card-arrow kpi-card-arrow--orange">
              <ArrowRight />
            </div>
          </div>
        </div>

        {/* Processed */}
        <div
          className="kpi-card kpi-card--green"
          onClick={() => handleFilterClick('PROCESSED')}
        >
          <div className="kpi-card-header">
            <div className="kpi-card-icon kpi-card-icon--green">
              <CheckCircle />
            </div>
          </div>
          <div className="kpi-card-title">Processed</div>
          <div className="kpi-card-value">{kpiData.processed}</div>
          <div className="kpi-card-footer">
            <span className="kpi-card-sub">Approved or rejected</span>
            <div className="kpi-card-arrow kpi-card-arrow--green">
              <ArrowRight />
            </div>
          </div>
        </div>
      </div>

      {/* Feedback */}
      {feedback && (
        <div
          className={`rounded-xl border p-4 flex items-center gap-2 shadow-sm mb-6 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle className="w-5 h-5" />
          ) : (
            <AlertTriangle className="w-5 h-5" />
          )}
          <span className="font-medium text-sm">{feedback.message}</span>
        </div>
      )}

      {/* Filter Toolbar */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 mb-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center gap-4">
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => handleFilterClick('all')}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                filterType === 'all'
                  ? 'bg-blue-100 text-blue-700'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              All ({filterCounts.all})
            </button>
            <button
              onClick={() => handleFilterClick('PENDING')}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                filterType === 'PENDING'
                  ? 'bg-orange-100 text-orange-700'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              Pending ({filterCounts.pending})
            </button>
            <button
              onClick={() => handleFilterClick('PROCESSED')}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                filterType === 'PROCESSED'
                  ? 'bg-green-100 text-green-700'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              Processed ({filterCounts.processed})
            </button>
            <button
              onClick={() => handleFilterClick('PRODUCTION_PLAN')}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                filterType === 'PRODUCTION_PLAN'
                  ? 'bg-purple-100 text-purple-700'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              Production Plans
            </button>
            <button
              onClick={() => handleFilterClick('PURCHASE_REQUEST')}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                filterType === 'PURCHASE_REQUEST'
                  ? 'bg-indigo-100 text-indigo-700'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              Purchase Requests
            </button>
          </div>
          <div className="navbar-search" style={{ width: 280 }}>
            <Search />
            <input
              type="text"
              placeholder="Search by entity ID or description..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
        </div>
      </div>

      {/* Pending Approvals Section */}
      {pendingList.length > 0 && (
        <div className="mb-8">
          <h3 className="text-base font-bold text-slate-800 mb-4 flex items-center gap-2">
            <Clock className="w-5 h-5 text-orange-500" />
            Pending Approvals ({pendingList.length})
          </h3>
          <div className="space-y-4">
            {pendingList.map((approval) => (
              <div
                key={approval._id}
                className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 hover:border-blue-200 transition"
              >
                <div className="flex items-start gap-4">
                  <div className="bg-amber-50 text-amber-600 p-3 rounded-xl flex-shrink-0">
                    <Clock style={{ width: 24, height: 24 }} />
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-semibold text-slate-900">
                        {approval.entityType?.replace('_', ' ')}
                      </p>
                      <ApprovalStatusBadge status={approval.status} />
                      <span className="font-mono text-xs text-slate-500 bg-slate-100 px-2 py-1 rounded">
                        Entity: {approval.entityId?.slice(-8)}
                      </span>
                    </div>
                    {(approval.comments || approval.description) && (
                      <p className="text-sm text-slate-700 mt-1">
                        {approval.comments || approval.description}
                      </p>
                    )}
                    <p className="text-xs text-slate-400 mt-1">
                      Requested {timeAgo(approval.requestedAt || approval.createdAt)} •{' '}
                      {formatDateTime(approval.requestedAt || approval.createdAt)}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  <button
                    onClick={() => handleAction(approval._id, 'reject')}
                    disabled={actionLoading === approval._id}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-red-600 bg-red-50/70 hover:bg-red-100 border border-red-200 rounded-lg transition disabled:opacity-50 cursor-pointer"
                  >
                    {actionLoading === approval._id ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <XCircle className="w-4 h-4" />
                    )}
                    Reject
                  </button>
                  <button
                    onClick={() => handleAction(approval._id, 'approve')}
                    disabled={actionLoading === approval._id}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-sm transition disabled:opacity-50 cursor-pointer"
                  >
                    {actionLoading === approval._id ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <CheckCircle className="w-4 h-4" />
                    )}
                    Approve
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Processed History Section */}
      {processedList.length > 0 && (
        <div>
          <h3 className="text-base font-bold text-slate-800 mb-4 flex items-center gap-2">
            <CheckCircle className="w-5 h-5 text-emerald-500" />
            Processed ({processedList.length})
          </h3>
          <div className="space-y-3">
            {processedList.map((approval) => (
              <div
                key={approval._id}
                className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 flex items-center justify-between gap-4"
              >
                <div className="flex items-center gap-4">
                  <div
                    className={`p-2.5 rounded-xl flex-shrink-0 ${
                      approval.status === 'APPROVED'
                        ? 'bg-emerald-50 text-emerald-600'
                        : 'bg-red-50 text-red-600'
                    }`}
                  >
                    {approval.status === 'APPROVED' ? (
                      <CheckCircle style={{ width: 20, height: 20 }} />
                    ) : (
                      <XCircle style={{ width: 20, height: 20 }} />
                    )}
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-semibold text-slate-900">
                        {approval.entityType?.replace('_', ' ')}
                      </p>
                      <ApprovalStatusBadge status={approval.status} />
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {approval.status === 'APPROVED' ? 'Approved' : 'Rejected'}{' '}
                      {timeAgo(approval.actionAt)} • {formatDateTime(approval.actionAt)}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Empty State */}
      {filteredApprovals.length === 0 && (
        <div className="empty-state">
          <Shield />
          <p>
            {approvals?.length === 0
              ? 'No approvals yet'
              : 'No approvals match your search criteria.'}
          </p>
        </div>
      )}
    </div>
  );
}
