import { useNavigate } from 'react-router-dom';
import {
  ShoppingCart,
  Factory,
  FileText,
  CheckSquare,
  AlertTriangle,
  Star,
  ArrowRight,
  TrendingUp,
  Package,
  Clock,
  Eye,
  MoreVertical,
  Calendar,
  ChevronDown,
  ClipboardList,
  BarChart3,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Label,
} from 'recharts';
import StatusBadge from '../components/StatusBadge.jsx';
import { LoadingCard, ErrorState } from '../components/Loading.jsx';
import { useFetch } from '../hooks/useFetch.js';
import { fetchDashboardSummary, fetchDashboardProduction, fetchPurchaseOrders } from '../api/client.js';
import { formatDate, formatNumber } from '../utils/formatters.js';

const PIE_COLORS = ['#3b6cf5', '#22c55e', '#f59e0b'];

// Custom label renderer for donut chart – draws percentage outside each arc
function renderCustomLabel({ cx, cy, midAngle, innerRadius, outerRadius, percent }) {
  const RADIAN = Math.PI / 180;
  const radius = outerRadius + 22;
  const x = cx + radius * Math.cos(-midAngle * RADIAN);
  const y = cy + radius * Math.sin(-midAngle * RADIAN);
  return (
    <text x={x} y={y} fill="#475569" textAnchor="middle" dominantBaseline="central" fontSize={12} fontWeight={600}>
      {`${(percent * 100).toFixed(1)}%`}
    </text>
  );
}

// Custom bar label
function renderBarLabel({ x, y, width, value }) {
  return (
    <text x={x + width / 2} y={y - 8} fill="#334155" textAnchor="middle" fontSize={12} fontWeight={600}>
      {formatNumber(value)}
    </text>
  );
}

// Priority badge component for table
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

// Status badge for table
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

export default function Dashboard() {
  const navigate = useNavigate();

  const { data: summary, loading: summaryLoading, error: summaryError, refetch: refetchSummary } =
    useFetch(fetchDashboardSummary, []);
  const { data: production, loading: prodLoading } =
    useFetch(fetchDashboardProduction, []);
  const { data: orders, loading: ordersLoading } =
    useFetch(fetchPurchaseOrders, []);

  if (summaryLoading) return <LoadingCard count={8} />;
  if (summaryError) return <ErrorState message={summaryError} onRetry={refetchSummary} />;

  // KPI data
  const kpiCards = [
    {
      title: 'Purchase Orders',
      value: summary?.purchaseOrders?.total ?? 0,
      icon: ClipboardList,
      onClick: () => navigate('/purchase-orders'),
      color: 'blue',
      sub: `${summary?.purchaseOrders?.pending ?? 0} pending`,
    },
    {
      title: 'Production Plans',
      value: summary?.productionPlans?.total ?? 0,
      icon: BarChart3,
      onClick: () => navigate('/production-plans'),
      color: 'green',
      sub: `${summary?.productionPlans?.pendingApproval ?? 0} awaiting approval`,
    },
    {
      title: 'Purchase Requests',
      value: summary?.purchaseRequests?.total ?? 0,
      icon: ShoppingCart,
      onClick: () => navigate('/purchase-requests'),
      color: 'orange',
      sub: `${summary?.purchaseRequests?.pendingApproval ?? 0} pending`,
    },
    {
      title: 'Pending Approvals',
      value: summary?.approvals?.pending ?? 0,
      icon: CheckSquare,
      onClick: () => navigate('/approvals'),
      color: 'purple',
      sub: summary?.approvals?.pending > 0 ? 'Action required' : 'All clear',
    },
    {
      title: 'Material Shortages',
      value: summary?.shortages ?? 0,
      icon: AlertTriangle,
      onClick: () => navigate('/inventory'),
      color: 'red',
      sub: summary?.shortages > 0 ? 'Check inventory' : 'Stock adequate',
    },
    {
      title: 'Approved POs',
      value: summary?.purchaseOrders?.approved ?? 0,
      icon: Star,
      color: 'teal',
      sub: 'Ready for production',
    },
  ];

  // PO status distribution pie data
  const poStatusData = (() => {
    if (!orders || !Array.isArray(orders)) return [];
    const counts = {};
    orders.forEach((o) => {
      counts[o.status] = (counts[o.status] || 0) + 1;
    });
    return Object.entries(counts).map(([name, value]) => ({ name, value }));
  })();

  const totalPOs = poStatusData.reduce((sum, item) => sum + item.value, 0);

  // Production chart data
  const productionChartData = (() => {
    if (!production?.plans || !Array.isArray(production.plans)) return [];
    return production.plans.slice(0, 6).map((plan) => ({
      name: plan.purchaseOrderId?.poNumber || 'N/A',
      quantity: plan.totalQuantity,
    }));
  })();

  // Recent orders
  const recentOrders = orders && Array.isArray(orders) ? orders.slice(0, 5) : [];

  // Current date
  const currentDate = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  return (
    <div>
      {/* Dashboard Header */}
      <div className="dashboard-header">
        <div>
          <h1>Dashboard</h1>
          <p>Overview of manufacturing operations and key metrics.</p>
        </div>
        <div className="dashboard-date-selector">
          {currentDate}
          <Calendar />
        </div>
      </div>

      {/* KPI Cards */}
      <div className="kpi-grid">
        {kpiCards.map((card, i) => {
          const Icon = card.icon;
          return (
            <div
              key={i}
              className={`kpi-card kpi-card--${card.color}`}
              onClick={card.onClick}
            >
              <div className="kpi-card-header">
                <div className={`kpi-card-icon kpi-card-icon--${card.color}`}>
                  <Icon />
                </div>
                <TrendingUp className="kpi-card-secondary-icon" />
              </div>
              <div className="kpi-card-title">{card.title}</div>
              <div className="kpi-card-value">{card.value}</div>
              <div className="kpi-card-footer">
                <span className="kpi-card-sub">{card.sub}</span>
                <div className={`kpi-card-arrow kpi-card-arrow--${card.color}`}>
                  <ArrowRight />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Charts Row */}
      <div className="charts-grid">
        {/* PO Status Distribution – Donut */}
        <div className="chart-card">
          <div className="chart-card-header">
            <div className="chart-card-title">
              <div className="chart-card-title-icon chart-card-title-icon--blue">
                <Package style={{ width: 18, height: 18 }} />
              </div>
              Purchase Order Status Distribution
            </div>
            <button className="chart-dropdown">
              All Purchase Orders
              <ChevronDown />
            </button>
          </div>

          {poStatusData.length > 0 ? (
            <div className="donut-chart-layout">
              <div className="donut-chart-container">
                <ResponsiveContainer width={260} height={260}>
                  <PieChart>
                    <Pie
                      data={poStatusData}
                      cx="50%"
                      cy="50%"
                      innerRadius={70}
                      outerRadius={105}
                      paddingAngle={3}
                      dataKey="value"
                      stroke="none"
                      label={renderCustomLabel}
                      labelLine={false}
                    >
                      {poStatusData.map((_, idx) => (
                        <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        borderRadius: '10px',
                        border: '1px solid #e2e8f0',
                        boxShadow: '0 4px 12px rgba(0,0,0,0.08)',
                        fontSize: '13px',
                        padding: '10px 14px',
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
                {/* Center label */}
                <div className="donut-chart-center">
                  <span className="donut-chart-center-value">{totalPOs}</span>
                  <span className="donut-chart-center-label">Total POs</span>
                </div>
              </div>

              {/* Legend */}
              <div className="chart-legend">
                {poStatusData.map((item, idx) => {
                  const pct = totalPOs > 0 ? ((item.value / totalPOs) * 100).toFixed(1) : 0;
                  return (
                    <div key={idx} className="chart-legend-item">
                      <div
                        className="chart-legend-dot"
                        style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }}
                      />
                      <span className="chart-legend-label">{item.name}</span>
                      <span className="chart-legend-value">
                        {item.value} ({pct}%)
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="empty-state" style={{ minHeight: 260 }}>
              <Package />
              <p>No purchase orders yet</p>
            </div>
          )}
        </div>

        {/* Production Plan Output – Bar Chart */}
        <div className="chart-card">
          <div className="chart-card-header">
            <div className="chart-card-title">
              <div className="chart-card-title-icon chart-card-title-icon--indigo">
                <Factory style={{ width: 18, height: 18 }} />
              </div>
              Production Plan Output (Sets)
            </div>
            <button className="chart-dropdown">
              This Month
              <ChevronDown />
            </button>
          </div>

          {productionChartData.length > 0 ? (
            <ResponsiveContainer width="100%" height={280}>
              <BarChart
                data={productionChartData}
                barSize={56}
                margin={{ top: 30, right: 20, left: 10, bottom: 10 }}
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis
                  dataKey="name"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 11, fill: '#64748b', fontWeight: 500 }}
                  dy={8}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 12, fill: '#64748b', fontWeight: 500 }}
                  dx={-5}
                  label={{
                    value: 'Output (Sets)',
                    angle: -90,
                    position: 'insideLeft',
                    offset: 0,
                    style: { fontSize: 12, fill: '#94a3b8', fontWeight: 500 },
                  }}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: '10px',
                    border: '1px solid #e2e8f0',
                    boxShadow: '0 4px 12px rgba(0,0,0,0.08)',
                    fontSize: '13px',
                    padding: '10px 14px',
                  }}
                  cursor={{ fill: 'rgba(59, 108, 245, 0.06)' }}
                />
                <Bar
                  dataKey="quantity"
                  fill="#4f6ef7"
                  radius={[6, 6, 0, 0]}
                  label={renderBarLabel}
                />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="empty-state" style={{ minHeight: 280 }}>
              <Factory />
              <p>No production plans yet</p>
            </div>
          )}
        </div>
      </div>

      {/* Recent Purchase Orders Table */}
      <div className="recent-orders-card">
        <div className="recent-orders-header">
          <div className="recent-orders-title">
            <div className="recent-orders-title-icon">
              <ClipboardList />
            </div>
            Recent Purchase Orders
          </div>
          <button
            className="recent-orders-view-all"
            onClick={() => navigate('/purchase-orders')}
          >
            View All →
          </button>
        </div>

        {recentOrders.length > 0 ? (
          <div style={{ overflowX: 'auto' }}>
            <table className="recent-orders-table">
              <thead>
                <tr>
                  <th>PO Number</th>
                  <th>Customer</th>
                  <th>Items</th>
                  <th>Delivery Date</th>
                  <th>Priority</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {recentOrders.map((order) => (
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
                    <td>{formatDate(order.expectedDeliveryDate)}</td>
                    <td>
                      <PriorityBadge priority={order.priority} />
                    </td>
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
            <Package />
            <p>No purchase orders yet</p>
          </div>
        )}
      </div>
    </div>
  );
}
