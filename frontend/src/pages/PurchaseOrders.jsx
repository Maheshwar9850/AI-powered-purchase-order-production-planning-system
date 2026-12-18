import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Upload,
  Search,
  Eye,
  MoreVertical,
  ClipboardList,
  Clock,
  CheckCircle,
  AlertCircle,
  ArrowRight,
} from 'lucide-react';
import { LoadingTable, ErrorState } from '../components/Loading.jsx';
import UploadPOModal from '../components/UploadPOModal.jsx';
import { useFetch } from '../hooks/useFetch.js';
import { fetchPurchaseOrders } from '../api/client.js';
import { formatDate, formatNumber } from '../utils/formatters.js';

// Priority badge component
function PriorityBadge({ priority }) {
  const p = (priority || '').toUpperCase();
  const map = {
    HIGH: { label: 'High', cls: 'badge badge--high' },
    MEDIUM: { label: 'Medium', cls: 'badge badge--medium' },
    LOW: { label: 'Low', cls: 'badge badge--low' },
    URGENT: { label: 'Urgent', cls: 'badge badge--urgent' },
  };
  const cfg = map[p] || { label: priority, cls: 'badge badge--low' };
  return <span className={cfg.cls}>{cfg.label}</span>;
}

// Status badge component
function TableStatusBadge({ status }) {
  const s = (status || '').toUpperCase().replace(/ /g, '_');
  const map = {
    PLANNING: { label: 'Planning', cls: 'badge badge--planning' },
    APPROVED: { label: 'Approved', cls: 'badge badge--approved' },
    AWAITING_APPROVAL: { label: 'Awaiting Approval', cls: 'badge badge--awaiting-approval' },
    REJECTED: { label: 'Rejected', cls: 'badge badge--rejected' },
    PROCESSING: { label: 'Processing', cls: 'badge badge--processing' },
    IN_PRODUCTION: { label: 'In Production', cls: 'badge badge--in-production' },
    COMPLETED: { label: 'Completed', cls: 'badge badge--completed' },
  };
  const cfg = map[s] || { label: status, cls: 'badge badge--planning' };
  return <span className={cfg.cls}>{cfg.label}</span>;
}

export default function PurchaseOrders() {
  const navigate = useNavigate();
  const { data: orders, loading, error, refetch } = useFetch(fetchPurchaseOrders, []);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [uploadOpen, setUploadOpen] = useState(false);

  // Compute KPI counts from orders
  const kpiData = useMemo(() => {
    if (!orders || !Array.isArray(orders)) {
      return { total: 0, awaitingApproval: 0, planning: 0, approved: 0 };
    }
    const total = orders.length;
    const awaitingApproval = orders.filter(o => o?.status === 'AWAITING_APPROVAL').length;
    const planning = orders.filter(o => o?.status === 'PLANNING').length;
    const approved = orders.filter(o => o?.status === 'APPROVED').length;
    return { total, awaitingApproval, planning, approved };
  }, [orders]);

  // Filter orders based on search and status
  const filteredOrders = useMemo(() => {
    if (!orders || !Array.isArray(orders)) return [];
    
    return orders.filter(order => {
      const matchesSearch = 
        searchQuery === '' ||
        order.poNumber?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        order.customerSnapshot?.companyName?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        order.customerSnapshot?.customerCode?.toLowerCase().includes(searchQuery.toLowerCase());
      
      const matchesStatus = 
        statusFilter === 'all' ||
        order.status === statusFilter;
      
      return matchesSearch && matchesStatus;
    });
  }, [orders, searchQuery, statusFilter]);

  // Status filter counts
  const statusCounts = useMemo(() => {
    if (!orders || !Array.isArray(orders)) {
      return { all: 0, planning: 0, approved: 0, awaitingApproval: 0 };
    }
    return {
      all: orders.length,
      planning: orders.filter(o => o?.status === 'PLANNING').length,
      approved: orders.filter(o => o?.status === 'APPROVED').length,
      awaitingApproval: orders.filter(o => o?.status === 'AWAITING_APPROVAL').length,
    };
  }, [orders]);

  if (loading) return <LoadingTable rows={8} cols={6} />;
  if (error) return <ErrorState message={error} onRetry={refetch} />;

  const handleUploadClick = () => setUploadOpen(true);

  const handlePOCreated = (created) => {
    setUploadOpen(false);
    refetch();
    if (created?._id) navigate(`/purchase-orders/${created._id}`);
  };

  const handleFilterClick = (status) => {
    setStatusFilter(status);
  };

  return (
    <div>
      <UploadPOModal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        onCreated={handlePOCreated}
      />

      {/* Page Header */}
      <div className="dashboard-header">
        <div>
          <h1>Purchase Orders</h1>
          <p>Manage and track incoming customer purchase orders.</p>
        </div>
        <button
          onClick={handleUploadClick}
          className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg px-4 py-2.5 font-medium transition-colors cursor-pointer"
        >
          <Upload style={{ width: 20, height: 20 }} />
          Upload Purchase Order
        </button>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 mb-6">
        {/* Total Purchase Orders */}
        <div
          className="kpi-card kpi-card--blue"
          onClick={() => setStatusFilter('all')}
        >
          <div className="kpi-card-header">
            <div className="kpi-card-icon kpi-card-icon--blue">
              <ClipboardList />
            </div>
          </div>
          <div className="kpi-card-title">Total Purchase Orders</div>
          <div className="kpi-card-value">{kpiData.total}</div>
          <div className="kpi-card-footer">
            <span className="kpi-card-sub">{kpiData.total} orders registered</span>
            <div className="kpi-card-arrow kpi-card-arrow--blue">
              <ArrowRight />
            </div>
          </div>
        </div>

        {/* Awaiting Approval */}
        <div
          className="kpi-card kpi-card--orange"
          onClick={() => setStatusFilter('AWAITING_APPROVAL')}
        >
          <div className="kpi-card-header">
            <div className="kpi-card-icon kpi-card-icon--orange">
              <Clock />
            </div>
          </div>
          <div className="kpi-card-title">Awaiting Approval</div>
          <div className="kpi-card-value">{kpiData.awaitingApproval}</div>
          <div className="kpi-card-footer">
            <span className="kpi-card-sub">Requires manager review</span>
            <div className="kpi-card-arrow kpi-card-arrow--orange">
              <ArrowRight />
            </div>
          </div>
        </div>

        {/* In Planning */}
        <div
          className="kpi-card kpi-card--purple"
          onClick={() => setStatusFilter('PLANNING')}
        >
          <div className="kpi-card-header">
            <div className="kpi-card-icon kpi-card-icon--purple">
              <AlertCircle />
            </div>
          </div>
          <div className="kpi-card-title">In Planning</div>
          <div className="kpi-card-value">{kpiData.planning}</div>
          <div className="kpi-card-footer">
            <span className="kpi-card-sub">Production scheduling</span>
            <div className="kpi-card-arrow kpi-card-arrow--purple">
              <ArrowRight />
            </div>
          </div>
        </div>

        {/* Approved Orders */}
        <div
          className="kpi-card kpi-card--green"
          onClick={() => setStatusFilter('APPROVED')}
        >
          <div className="kpi-card-header">
            <div className="kpi-card-icon kpi-card-icon--green">
              <CheckCircle />
            </div>
          </div>
          <div className="kpi-card-title">Approved Orders</div>
          <div className="kpi-card-value">{kpiData.approved}</div>
          <div className="kpi-card-footer">
            <span className="kpi-card-sub">Ready for manufacturing</span>
            <div className="kpi-card-arrow kpi-card-arrow--green">
              <ArrowRight />
            </div>
          </div>
        </div>
      </div>

      {/* Main Table Card */}
      <div className="recent-orders-card">
        {/* Filter & Search Toolbar */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 p-5 border-b border-slate-200/80">
          {/* Left: Search + Status Pills */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-4">
            <div className="navbar-search" style={{ width: 280 }}>
              <Search />
              <input
                type="text"
                placeholder="Search orders..."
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
                onClick={() => handleFilterClick('PLANNING')}
                className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                  statusFilter === 'PLANNING'
                    ? 'bg-blue-100 text-blue-700'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                Planning ({statusCounts.planning})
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
                onClick={() => handleFilterClick('AWAITING_APPROVAL')}
                className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                  statusFilter === 'AWAITING_APPROVAL'
                    ? 'bg-orange-100 text-orange-700'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                Awaiting Approval ({statusCounts.awaitingApproval})
              </button>
            </div>
          </div>

          {/* Right: Counter */}
          <div className="text-sm text-slate-500">
            Showing {filteredOrders.length} of {orders?.length ?? 0} orders
          </div>
        </div>

        {/* Data Table */}
        {filteredOrders.length > 0 ? (
          <div style={{ overflowX: 'auto' }}>
            <table className="recent-orders-table">
              <thead>
                <tr>
                  <th>PO Number</th>
                  <th>Customer</th>
                  <th>Items</th>
                  <th>Priority</th>
                  <th>Delivery Date</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredOrders.map((order) => (
                  <tr key={order._id}>
                    <td>
                      <span
                        className="table-po-number"
                        onClick={() => navigate(`/purchase-orders/${order._id}`)}
                      >
                        {order.poNumber}
                      </span>
                    </td>
                    <td>
                      <div>
                        <div className="table-customer-name">
                          {order.customerSnapshot?.companyName || '—'}
                        </div>
                        <div className="table-customer-code">
                          {order.customerSnapshot?.customerCode || ''}
                        </div>
                      </div>
                    </td>
                    <td style={{ fontWeight: 500 }}>{formatNumber(order.totalItems)}</td>
                    <td>
                      <PriorityBadge priority={order.priority} />
                    </td>
                    <td>{formatDate(order.expectedDeliveryDate)}</td>
                    <td>
                      <TableStatusBadge status={order.status} />
                    </td>
                    <td>
                      <div className="table-actions">
                        <button
                          className="table-view-btn"
                          onClick={() => navigate(`/purchase-orders/${order._id}`)}
                        >
                          <Eye />
                          View
                        </button>
                        <button className="table-more-btn" aria-label="More actions">
                          <MoreVertical style={{ width: 16, height: 16 }} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty-state">
            <ClipboardList />
            <p>
              {orders?.length === 0
                ? 'No purchase orders found. Create your first PO to get started.'
                : 'No orders match your search criteria.'}
            </p>
          </div>
        )}

        {/* Table Footer */}
        {filteredOrders.length > 0 && (
          <div className="px-6 py-4 border-t border-slate-200/80 text-sm text-slate-500">
            Showing 1 to {filteredOrders.length} of {filteredOrders.length} entries
          </div>
        )}
      </div>
    </div>
  );
}
