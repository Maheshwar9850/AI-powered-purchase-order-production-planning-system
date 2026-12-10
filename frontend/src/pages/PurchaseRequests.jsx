import { useState, useMemo } from 'react';
import {
  FileText,
  Package,
  AlertTriangle,
  DollarSign,
  Plus,
  Search,
  ArrowRight,
} from 'lucide-react';
import { LoadingTable, ErrorState } from '../components/Loading.jsx';
import { useFetch } from '../hooks/useFetch.js';
import { fetchPurchaseRequests } from '../api/client.js';
import { formatDate, formatNumber, formatCurrency } from '../utils/formatters.js';

// Status badge component for request cards
function RequestStatusBadge({ status }) {
  const s = (status || '').toUpperCase().replace(/ /g, '_');
  const map = {
    APPROVED: { label: 'Approved', cls: 'badge badge--approved' },
    PENDING_APPROVAL: { label: 'Pending Approval', cls: 'badge badge--awaiting-approval' },
    REJECTED: { label: 'Rejected', cls: 'badge badge--rejected' },
  };
  const cfg = map[s] || { label: status, cls: 'badge badge--awaiting-approval' };
  return <span className={cfg.cls}>{cfg.label}</span>;
}

// Priority badge
function PriorityBadge({ priority }) {
  const p = (priority || '').toUpperCase();
  const map = {
    URGENT: { label: 'Urgent', cls: 'badge badge--urgent' },
    HIGH: { label: 'High', cls: 'badge badge--high' },
    MEDIUM: { label: 'Medium', cls: 'badge badge--medium' },
    LOW: { label: 'Low', cls: 'badge badge--low' },
  };
  const cfg = map[p] || { label: priority, cls: 'badge badge--medium' };
  return <span className={cfg.cls}>{cfg.label}</span>;
}

export default function PurchaseRequests() {
  const { data: requests, loading, error, refetch } = useFetch(fetchPurchaseRequests, []);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  // Compute KPI data
  const kpiData = useMemo(() => {
    if (!requests || !Array.isArray(requests)) {
      return { totalRequests: 0, pendingApproval: 0, estTotalCost: 0, shortageItems: 0 };
    }
    const totalRequests = requests.length;
    const pendingApproval = requests.filter((r) => r.status === 'PENDING_APPROVAL').length;
    const estTotalCost = requests.reduce((s, r) => s + (r.totalEstimatedCost || 0), 0);
    const shortageItems = requests.reduce((s, r) => s + (r.items?.length || 0), 0);
    return { totalRequests, pendingApproval, estTotalCost, shortageItems };
  }, [requests]);

  // Filter requests based on search and status
  const filteredRequests = useMemo(() => {
    if (!requests || !Array.isArray(requests)) return [];
    
    return requests.filter(req => {
      const matchesSearch = 
        searchQuery === '' ||
        req.requestNumber?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        req.reason?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        req.items?.some(item => 
          item.materialName?.toLowerCase().includes(searchQuery.toLowerCase()) ||
          item.materialCode?.toLowerCase().includes(searchQuery.toLowerCase())
        );
      
      const matchesStatus = 
        statusFilter === 'all' ||
        req.status === statusFilter;
      
      return matchesSearch && matchesStatus;
    });
  }, [requests, searchQuery, statusFilter]);

  // Status filter counts
  const statusCounts = useMemo(() => {
    if (!requests || !Array.isArray(requests)) {
      return { all: 0, pending: 0, approved: 0, rejected: 0 };
    }
    const pending = requests.filter(r => r.status === 'PENDING_APPROVAL').length;
    const approved = requests.filter(r => r.status === 'APPROVED').length;
    const rejected = requests.filter(r => r.status === 'REJECTED').length;
    return { all: requests.length, pending, approved, rejected };
  }, [requests]);

  if (loading) return <LoadingTable rows={5} cols={5} />;
  if (error) return <ErrorState message={error} onRetry={refetch} />;

  const handleNewRequestClick = () => {
    alert('New Purchase Request - Feature coming soon');
  };

  const handleFilterClick = (status) => {
    setStatusFilter(status);
  };

  return (
    <div>
      {/* Page Header */}
      <div className="dashboard-header">
        <div>
          <h1>Purchase Requests</h1>
          <p>Auto-generated procurement requests for material shortages.</p>
        </div>
        <button
          onClick={handleNewRequestClick}
          className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg px-4 py-2.5 font-medium transition-colors cursor-pointer"
        >
          <Plus style={{ width: 20, height: 20 }} />
          New Purchase Request
        </button>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 mb-6">
        {/* Total Requests */}
        <div
          className="kpi-card kpi-card--blue"
          onClick={() => setStatusFilter('all')}
        >
          <div className="kpi-card-header">
            <div className="kpi-card-icon kpi-card-icon--blue">
              <FileText />
            </div>
          </div>
          <div className="kpi-card-title">Total Requests</div>
          <div className="kpi-card-value">{kpiData.totalRequests}</div>
          <div className="kpi-card-footer">
            <span className="kpi-card-sub">Procurement requests raised</span>
            <div className="kpi-card-arrow kpi-card-arrow--blue">
              <ArrowRight />
            </div>
          </div>
        </div>

        {/* Pending Approval */}
        <div
          className="kpi-card kpi-card--orange"
          onClick={() => setStatusFilter('PENDING_APPROVAL')}
        >
          <div className="kpi-card-header">
            <div className="kpi-card-icon kpi-card-icon--orange">
              <AlertTriangle />
            </div>
          </div>
          <div className="kpi-card-title">Pending Approval</div>
          <div className="kpi-card-value">{kpiData.pendingApproval}</div>
          <div className="kpi-card-footer">
            <span className="kpi-card-sub">Needs manager review</span>
            <div className="kpi-card-arrow kpi-card-arrow--orange">
              <ArrowRight />
            </div>
          </div>
        </div>

        {/* Est. Total Cost */}
        <div className="kpi-card kpi-card--green">
          <div className="kpi-card-header">
            <div className="kpi-card-icon kpi-card-icon--green">
              <DollarSign />
            </div>
          </div>
          <div className="kpi-card-title">Est. Total Cost</div>
          <div className="kpi-card-value">{formatCurrency(kpiData.estTotalCost)}</div>
          <div className="kpi-card-footer">
            <span className="kpi-card-sub">Combined procurement cost</span>
            <div className="kpi-card-arrow kpi-card-arrow--green">
              <ArrowRight />
            </div>
          </div>
        </div>

        {/* Shortage Items */}
        <div className="kpi-card kpi-card--red">
          <div className="kpi-card-header">
            <div className="kpi-card-icon kpi-card-icon--red">
              <Package />
            </div>
          </div>
          <div className="kpi-card-title">Shortage Items</div>
          <div className="kpi-card-value">{kpiData.shortageItems}</div>
          <div className="kpi-card-footer">
            <span className="kpi-card-sub">Materials below requirement</span>
            <div className="kpi-card-arrow kpi-card-arrow--red">
              <ArrowRight />
            </div>
          </div>
        </div>
      </div>

      {/* Search & Status Filter Toolbar */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 mb-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center gap-4">
          <div className="navbar-search" style={{ width: 280 }}>
            <Search />
            <input
              type="text"
              placeholder="Search PR number, material, or PO..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => handleFilterClick('all')}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                statusFilter === 'all'
                  ? 'bg-blue-100 text-blue-700'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              All ({statusCounts.all})
            </button>
            <button
              onClick={() => handleFilterClick('PENDING_APPROVAL')}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                statusFilter === 'PENDING_APPROVAL'
                  ? 'bg-orange-100 text-orange-700'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              Pending Approval ({statusCounts.pending})
            </button>
            <button
              onClick={() => handleFilterClick('APPROVED')}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                statusFilter === 'APPROVED'
                  ? 'bg-green-100 text-green-700'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              Approved ({statusCounts.approved})
            </button>
            <button
              onClick={() => handleFilterClick('REJECTED')}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                statusFilter === 'REJECTED'
                  ? 'bg-red-100 text-red-700'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              Rejected ({statusCounts.rejected})
            </button>
          </div>
        </div>
        <div className="text-sm text-slate-500">
          Showing {filteredRequests.length} of {requests?.length ?? 0} requests
        </div>
      </div>

      {/* Purchase Request Cards */}
      <div className="space-y-6">
        {filteredRequests.length > 0 ? (
          filteredRequests.map((req) => (
            <div key={req._id} className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
              {/* Card Header */}
              <div className="px-6 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="bg-blue-50 text-blue-600 p-2.5 rounded-xl">
                    <FileText style={{ width: 20, height: 20 }} />
                  </div>
                  <div>
                    <h3 className="font-semibold text-slate-900">{req.requestNumber}</h3>
                    <p className="text-xs text-slate-500 mt-0.5">{req.reason}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {req.priority && <PriorityBadge priority={req.priority} />}
                  <RequestStatusBadge status={req.status} />
                </div>
              </div>

              {/* Line-Items Sub-Table */}
              {req.items && req.items.length > 0 && (
                <div style={{ overflowX: 'auto' }}>
                  <table className="recent-orders-table">
                    <thead>
                      <tr>
                        <th>Material</th>
                        <th>Code</th>
                        <th>Required</th>
                        <th>Available</th>
                        <th>Shortage</th>
                        <th>Unit</th>
                        <th>Est. Cost</th>
                      </tr>
                    </thead>
                    <tbody>
                      {req.items.map((item, idx) => (
                        <tr key={idx}>
                          <td style={{ fontWeight: 500 }}>{item.materialName}</td>
                          <td>
                            <span className="font-mono text-xs text-slate-500 bg-slate-100 px-2 py-1 rounded">
                              {item.materialCode}
                            </span>
                          </td>
                          <td>{formatNumber(item.requiredQuantity)}</td>
                          <td>{formatNumber(item.availableQuantity)}</td>
                          <td style={{ fontWeight: 600, color: '#dc2626' }}>
                            {formatNumber(item.shortageQuantity)}
                          </td>
                          <td>
                            <span className="text-xs uppercase text-slate-500 font-medium">
                              {item.unit}
                            </span>
                          </td>
                          <td style={{ textAlign: 'right' }}>
                            {formatCurrency(item.estimatedCost)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Card Footer */}
              <div className="px-6 py-3.5 bg-slate-50/70 border-t border-slate-100 flex items-center justify-between text-xs">
                <span className="text-slate-500">Created {formatDate(req.createdAt)}</span>
                <span className="font-semibold text-slate-900">
                  Total: {formatCurrency(req.totalEstimatedCost)}
                </span>
              </div>
            </div>
          ))
        ) : (
          <div className="empty-state">
            <FileText />
            <p>
              {requests?.length === 0
                ? 'No purchase requests yet'
                : 'No requests match your search criteria.'}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
