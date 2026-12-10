import { useState, useMemo } from 'react';
import {
  Factory,
  Calendar,
  Package,
  Clock,
  Sparkles,
  Search,
  ArrowRight,
  AlertTriangle,
} from 'lucide-react';
import { LoadingTable, ErrorState } from '../components/Loading.jsx';
import { useFetch } from '../hooks/useFetch.js';
import { fetchProductionPlans } from '../api/client.js';
import { formatDate, formatNumber } from '../utils/formatters.js';

// Status badge component for plan cards
function PlanStatusBadge({ status }) {
  const s = (status || '').toUpperCase().replace(/ /g, '_');
  const map = {
    APPROVED: { label: 'Approved', cls: 'badge badge--approved' },
    PENDING_APPROVAL: { label: 'Awaiting Approval', cls: 'badge badge--awaiting-approval' },
    REJECTED: { label: 'Rejected', cls: 'badge badge--rejected' },
    IN_PROGRESS: { label: 'In Progress', cls: 'badge badge--in-production' },
    COMPLETED: { label: 'Completed', cls: 'badge badge--completed' },
  };
  const cfg = map[s] || { label: status, cls: 'badge badge--approved' };
  return <span className={cfg.cls}>{cfg.label}</span>;
}

// Status badge for schedule items
function ScheduleStatusBadge({ status }) {
  const s = (status || '').toUpperCase();
  const map = {
    SCHEDULED: { label: 'Scheduled', cls: 'badge badge--planning' },
    COMPLETED: { label: 'Completed', cls: 'badge badge--completed' },
    IN_PROGRESS: { label: 'In Progress', cls: 'badge badge--in-production' },
  };
  const cfg = map[s] || { label: status, cls: 'badge badge--planning' };
  return <span className={cfg.cls}>{cfg.label}</span>;
}

// Priority badge
function PriorityBadge({ priority }) {
  const p = (priority || '').toUpperCase();
  const map = {
    HIGH: { label: 'High Priority', cls: 'badge badge--high' },
    MEDIUM: { label: 'Medium Priority', cls: 'badge badge--medium' },
    LOW: { label: 'Low Priority', cls: 'badge badge--low' },
  };
  const cfg = map[p] || { label: priority, cls: 'badge badge--low' };
  return <span className={cfg.cls}>{cfg.label}</span>;
}

export default function ProductionPlans() {
  const { data: plans, loading, error, refetch } = useFetch(fetchProductionPlans, []);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  // Compute KPI data
  const kpiData = useMemo(() => {
    if (!plans || !Array.isArray(plans)) {
      return { totalPlans: 0, totalOutput: 0, pendingApproval: 0, avgDuration: 0 };
    }
    const totalPlans = plans.length;
    const totalOutput = plans.reduce((s, p) => s + (p.totalQuantity || 0), 0);
    const pendingApproval = plans.filter((p) => p.status === 'PENDING_APPROVAL').length;
    const avgDuration = totalPlans > 0
      ? Math.round(plans.reduce((s, p) => s + (p.totalProductionDays || 0), 0) / totalPlans)
      : 0;
    return { totalPlans, totalOutput, pendingApproval, avgDuration };
  }, [plans]);

  // Filter plans based on search and status
  const filteredPlans = useMemo(() => {
    if (!plans || !Array.isArray(plans)) return [];
    
    return plans.filter(plan => {
      const poNumber = typeof plan.purchaseOrderId === 'object'
        ? plan.purchaseOrderId?.poNumber
        : plan.purchaseOrderId?.slice(-8) || '';
      
      const matchesSearch = 
        searchQuery === '' ||
        poNumber?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        plan._id?.toLowerCase().includes(searchQuery.toLowerCase());
      
      const matchesStatus = 
        statusFilter === 'all' ||
        plan.status === statusFilter;
      
      return matchesSearch && matchesStatus;
    });
  }, [plans, searchQuery, statusFilter]);

  // Status filter counts
  const statusCounts = useMemo(() => {
    if (!plans || !Array.isArray(plans)) {
      return { all: 0, approved: 0, pending: 0 };
    }
    const approved = plans.filter(p => p.status === 'APPROVED').length;
    const pending = plans.filter(p => p.status === 'PENDING_APPROVAL').length;
    return { all: plans.length, approved, pending };
  }, [plans]);

  if (loading) return <LoadingTable rows={5} cols={6} />;
  if (error) return <ErrorState message={error} onRetry={refetch} />;

  const handleGeneratePlanClick = () => {
    alert('Generate New Plan - Feature coming soon');
  };

  const handleFilterClick = (status) => {
    setStatusFilter(status);
  };

  const getPONumber = (plan) => {
    return typeof plan.purchaseOrderId === 'object'
      ? plan.purchaseOrderId?.poNumber
      : plan.purchaseOrderId?.slice(-8) || `Plan ${plan._id?.slice(-8)}`;
  };

  return (
    <div>
      {/* Page Header */}
      <div className="dashboard-header">
        <div>
          <h1>Production Plans</h1>
          <p>Monitor and manage manufacturing schedules and outputs.</p>
        </div>
        <button
          onClick={handleGeneratePlanClick}
          className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg px-4 py-2.5 font-medium transition-colors cursor-pointer"
        >
          <Sparkles style={{ width: 20, height: 20 }} />
          Generate New Plan
        </button>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 mb-6">
        {/* Total Plans */}
        <div
          className="kpi-card kpi-card--blue"
          onClick={() => setStatusFilter('all')}
        >
          <div className="kpi-card-header">
            <div className="kpi-card-icon kpi-card-icon--blue">
              <Factory />
            </div>
          </div>
          <div className="kpi-card-title">Total Plans</div>
          <div className="kpi-card-value">{kpiData.totalPlans}</div>
          <div className="kpi-card-footer">
            <span className="kpi-card-sub">{kpiData.totalPlans} active production schedules</span>
            <div className="kpi-card-arrow kpi-card-arrow--blue">
              <ArrowRight />
            </div>
          </div>
        </div>

        {/* Total Output */}
        <div className="kpi-card kpi-card--blue">
          <div className="kpi-card-header">
            <div className="kpi-card-icon kpi-card-icon--blue">
              <Package />
            </div>
          </div>
          <div className="kpi-card-title">Total Output</div>
          <div className="kpi-card-value">{formatNumber(kpiData.totalOutput)}</div>
          <div className="kpi-card-footer">
            <span className="kpi-card-sub">Combined scheduled production</span>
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
              <Clock />
            </div>
          </div>
          <div className="kpi-card-title">Pending Approval</div>
          <div className="kpi-card-value">{kpiData.pendingApproval}</div>
          <div className="kpi-card-footer">
            <span className="kpi-card-sub">Requires manager review</span>
            <div className="kpi-card-arrow kpi-card-arrow--orange">
              <ArrowRight />
            </div>
          </div>
        </div>

        {/* Avg Duration */}
        <div className="kpi-card kpi-card--purple">
          <div className="kpi-card-header">
            <div className="kpi-card-icon kpi-card-icon--purple">
              <Calendar />
            </div>
          </div>
          <div className="kpi-card-title">Avg. Duration</div>
          <div className="kpi-card-value">{kpiData.avgDuration} days</div>
          <div className="kpi-card-footer">
            <span className="kpi-card-sub">Across active schedules</span>
            <div className="kpi-card-arrow kpi-card-arrow--purple">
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
              placeholder="Search plans, POs, products..."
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
              onClick={() => handleFilterClick('PENDING_APPROVAL')}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                statusFilter === 'PENDING_APPROVAL'
                  ? 'bg-orange-100 text-orange-700'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              Pending Approval ({statusCounts.pending})
            </button>
          </div>
        </div>
        <div className="text-sm text-slate-500">
          Showing {filteredPlans.length} of {plans?.length ?? 0} schedules
        </div>
      </div>

      {/* Production Plan Cards */}
      <div className="space-y-6">
        {filteredPlans.length > 0 ? (
          filteredPlans.map((plan) => {
            const poNumber = getPONumber(plan);
            return (
              <div key={plan._id} className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
                {/* Card Header */}
                <div className="px-6 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="bg-blue-50 text-blue-600 p-2.5 rounded-xl">
                      <Factory style={{ width: 20, height: 20 }} />
                    </div>
                    <div>
                      <h3 className="font-semibold text-slate-900">{poNumber}</h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {formatDate(plan.plannedStartDate)} → {formatDate(plan.plannedEndDate)} • {plan.totalProductionDays} days
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <PlanStatusBadge status={plan.status} />
                    {plan.priority && <PriorityBadge priority={plan.priority} />}
                  </div>
                </div>

                {/* Schedule Sub-Table */}
                {plan.schedule && plan.schedule.length > 0 && (
                  <div style={{ overflowX: 'auto' }}>
                    <table className="recent-orders-table">
                      <thead>
                        <tr>
                          <th>Date</th>
                          <th>Product</th>
                          <th>Quantity</th>
                          <th>Shift</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {plan.schedule.map((s, i) => (
                          <tr key={i}>
                            <td>{formatDate(s.date)}</td>
                            <td>
                              <div>
                                <div className="table-customer-name">{s.productCode}</div>
                                <div className="table-customer-code">{s.productName || ''}</div>
                              </div>
                            </td>
                            <td style={{ fontWeight: 600 }}>{formatNumber(s.plannedQuantity)} sets</td>
                            <td style={{ color: '#94a3b8', fontSize: 13 }}>
                              {s.shift?.replace('_', ' ') || '—'}
                            </td>
                            <td>
                              <ScheduleStatusBadge status={s.status} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* Planning Assumptions Footer */}
                {plan.assumptions && plan.assumptions.length > 0 && (
                  <div className="px-6 py-4 bg-slate-50/70 border-t border-slate-100">
                    <p className="text-xs font-semibold text-slate-700 mb-1">Planning Assumptions</p>
                    <ul className="text-xs text-slate-600 space-y-1 list-disc list-inside">
                      {plan.assumptions.map((a, i) => (
                        <li key={i}>{a}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            );
          })
        ) : (
          <div className="empty-state">
            <Factory />
            <p>
              {plans?.length === 0
                ? 'No production plans generated yet'
                : 'No plans match your search criteria.'}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
