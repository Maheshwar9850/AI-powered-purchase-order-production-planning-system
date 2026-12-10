import { useState, useMemo } from 'react';
import {
  Warehouse,
  AlertTriangle,
  CheckCircle,
  Package,
  Plus,
  Search,
  ArrowRight,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';
import { LoadingTable, ErrorState } from '../components/Loading.jsx';
import { useFetch } from '../hooks/useFetch.js';
import { fetchInventory } from '../api/client.js';
import { formatNumber } from '../utils/formatters.js';

// Status badge component for table
function InventoryStatusBadge({ status }) {
  const s = (status || '').toUpperCase();
  const map = {
    SUFFICIENT: { label: 'Sufficient', cls: 'badge badge--approved' },
    SHORTAGE: { label: 'Shortage', cls: 'badge badge--high' },
  };
  const cfg = map[s] || { label: status, cls: 'badge badge--approved' };
  return <span className={cfg.cls}>{cfg.label}</span>;
}

export default function Inventory() {
  const { data: inventory, loading, error, refetch } = useFetch(fetchInventory, []);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  // Compute KPI data
  const kpiData = useMemo(() => {
    if (!inventory || !Array.isArray(inventory)) {
      return { totalMaterials: 0, shortages: 0, totalStock: 0, healthy: 0 };
    }
    const totalMaterials = inventory.length;
    const shortages = inventory.filter(
      (i) => (i.availableQuantity - i.reservedQuantity) <= (i.reorderLevel || 0)
    ).length;
    const totalStock = inventory.reduce((s, i) => s + i.availableQuantity, 0);
    const healthy = totalMaterials - shortages;
    return { totalMaterials, shortages, totalStock, healthy };
  }, [inventory]);

  // Chart data
  const chartData = useMemo(() => {
    if (!inventory || !Array.isArray(inventory)) return [];
    return inventory.map((item) => ({
      name: item.materialCode,
      available: item.availableQuantity,
      reserved: item.reservedQuantity,
      usable: Math.max(0, item.availableQuantity - item.reservedQuantity),
    }));
  }, [inventory]);

  // Filter inventory based on search and status
  const filteredInventory = useMemo(() => {
    if (!inventory || !Array.isArray(inventory)) return [];
    
    return inventory.filter(item => {
      const matchesSearch = 
        searchQuery === '' ||
        item.materialCode?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.warehouse?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.location?.toLowerCase().includes(searchQuery.toLowerCase());
      
      const usable = Math.max(0, item.availableQuantity - item.reservedQuantity);
      const isShort = usable <= (item.reorderLevel || 0);
      
      const matchesStatus = 
        statusFilter === 'all' ||
        (statusFilter === 'SHORTAGE' && isShort) ||
        (statusFilter === 'SUFFICIENT' && !isShort);
      
      return matchesSearch && matchesStatus;
    });
  }, [inventory, searchQuery, statusFilter]);

  // Status filter counts
  const statusCounts = useMemo(() => {
    if (!inventory || !Array.isArray(inventory)) {
      return { all: 0, sufficient: 0, shortage: 0 };
    }
    const sufficient = inventory.filter(i => {
      const usable = Math.max(0, i.availableQuantity - i.reservedQuantity);
      return usable > (i.reorderLevel || 0);
    }).length;
    const shortage = inventory.filter(i => {
      const usable = Math.max(0, i.availableQuantity - i.reservedQuantity);
      return usable <= (i.reorderLevel || 0);
    }).length;
    return { all: inventory.length, sufficient, shortage };
  }, [inventory]);

  if (loading) return <LoadingTable rows={6} cols={5} />;
  if (error) return <ErrorState message={error} onRetry={refetch} />;

  const handleAddMaterialClick = () => {
    alert('Add Material - Feature coming soon');
  };

  const handleFilterClick = (status) => {
    setStatusFilter(status);
  };

  return (
    <div>
      {/* Page Header */}
      <div className="dashboard-header">
        <div>
          <h1>Inventory Management</h1>
          <p>Monitor raw materials and component stock levels.</p>
        </div>
        <button
          onClick={handleAddMaterialClick}
          className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg px-4 py-2.5 font-medium transition-colors cursor-pointer"
        >
          <Plus style={{ width: 20, height: 20 }} />
          Add Material
        </button>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 mb-6">
        {/* Total Materials */}
        <div
          className="kpi-card kpi-card--blue"
          onClick={() => setStatusFilter('all')}
        >
          <div className="kpi-card-header">
            <div className="kpi-card-icon kpi-card-icon--blue">
              <Package />
            </div>
          </div>
          <div className="kpi-card-title">Total Materials</div>
          <div className="kpi-card-value">{kpiData.totalMaterials}</div>
          <div className="kpi-card-footer">
            <span className="kpi-card-sub">{kpiData.totalMaterials} Active SKUs tracked</span>
            <div className="kpi-card-arrow kpi-card-arrow--blue">
              <ArrowRight />
            </div>
          </div>
        </div>

        {/* Material Shortages */}
        <div
          className="kpi-card kpi-card--red"
          onClick={() => setStatusFilter('SHORTAGE')}
        >
          <div className="kpi-card-header">
            <div className="kpi-card-icon kpi-card-icon--red">
              <AlertTriangle />
            </div>
          </div>
          <div className="kpi-card-title">Material Shortages</div>
          <div className="kpi-card-value">{kpiData.shortages}</div>
          <div className="kpi-card-footer">
            <span className="kpi-card-sub">Below reorder level</span>
            <div className="kpi-card-arrow kpi-card-arrow--red">
              <ArrowRight />
            </div>
          </div>
        </div>

        {/* Total Stock */}
        <div className="kpi-card kpi-card--purple">
          <div className="kpi-card-header">
            <div className="kpi-card-icon kpi-card-icon--purple">
              <Warehouse />
            </div>
          </div>
          <div className="kpi-card-title">Total Stock</div>
          <div className="kpi-card-value">{formatNumber(kpiData.totalStock)}</div>
          <div className="kpi-card-footer">
            <span className="kpi-card-sub">Combined available units</span>
            <div className="kpi-card-arrow kpi-card-arrow--purple">
              <ArrowRight />
            </div>
          </div>
        </div>

        {/* Healthy Materials */}
        <div
          className="kpi-card kpi-card--green"
          onClick={() => setStatusFilter('SUFFICIENT')}
        >
          <div className="kpi-card-header">
            <div className="kpi-card-icon kpi-card-icon--green">
              <CheckCircle />
            </div>
          </div>
          <div className="kpi-card-title">Healthy Materials</div>
          <div className="kpi-card-value">{kpiData.healthy}</div>
          <div className="kpi-card-footer">
            <span className="kpi-card-sub">Above reorder level</span>
            <div className="kpi-card-arrow kpi-card-arrow--green">
              <ArrowRight />
            </div>
          </div>
        </div>
      </div>

      {/* Grouped Bar Chart Card */}
      {chartData.length > 0 && (
        <div className="chart-card mb-6">
          <div className="chart-card-header">
            <div className="chart-card-title">
              <div className="chart-card-title-icon chart-card-title-icon--blue">
                <Warehouse style={{ width: 18, height: 18 }} />
              </div>
              Inventory Levels by Material
            </div>
            <div className="flex items-center gap-4 text-xs font-medium">
              <div className="flex items-center gap-2">
                <div style={{ width: 10, height: 10, borderRadius: 2, background: '#4F46E5' }} />
                <span style={{ color: '#475569' }}>Available</span>
              </div>
              <div className="flex items-center gap-2">
                <div style={{ width: 10, height: 10, borderRadius: 2, background: '#F59E0B' }} />
                <span style={{ color: '#475569' }}>Reserved</span>
              </div>
              <div className="flex items-center gap-2">
                <div style={{ width: 10, height: 10, borderRadius: 2, background: '#10B981' }} />
                <span style={{ color: '#475569' }}>Usable Stock</span>
              </div>
            </div>
          </div>
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={chartData} barGap={4} margin={{ top: 20, right: 20, left: 10, bottom: 10 }}>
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
                tick={{ fontSize: 11, fill: '#64748b', fontWeight: 500 }}
                dx={-5}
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
              <Bar dataKey="available" fill="#4F46E5" radius={[4, 4, 0, 0]} name="Available" />
              <Bar dataKey="reserved" fill="#F59E0B" radius={[4, 4, 0, 0]} name="Reserved" />
              <Bar dataKey="usable" fill="#10B981" radius={[4, 4, 0, 0]} name="Usable Stock" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* Inventory Table Card */}
      <div className="recent-orders-card">
        {/* Toolbar */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 p-5 border-b border-slate-200/80">
          <div className="flex flex-col sm:flex-row sm:items-center gap-4">
            <div className="navbar-search" style={{ width: 280 }}>
              <Search />
              <input
                type="text"
                placeholder="Search by material code or location..."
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
                onClick={() => handleFilterClick('SUFFICIENT')}
                className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                  statusFilter === 'SUFFICIENT'
                    ? 'bg-green-100 text-green-700'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                Sufficient ({statusCounts.sufficient})
              </button>
              <button
                onClick={() => handleFilterClick('SHORTAGE')}
                className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                  statusFilter === 'SHORTAGE'
                    ? 'bg-red-100 text-red-700'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                Shortage ({statusCounts.shortage})
              </button>
            </div>
          </div>
          <div className="text-sm text-slate-500">
            Showing {filteredInventory.length} of {inventory?.length ?? 0} materials
          </div>
        </div>

        {/* Data Table */}
        {filteredInventory.length > 0 ? (
          <div style={{ overflowX: 'auto' }}>
            <table className="recent-orders-table">
              <thead>
                <tr>
                  <th>Material Code</th>
                  <th>Available</th>
                  <th>Reserved</th>
                  <th>Usable Stock</th>
                  <th>Reorder Level</th>
                  <th>Location</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {filteredInventory.map((item) => {
                  const usable = Math.max(0, item.availableQuantity - item.reservedQuantity);
                  const isShort = usable <= (item.reorderLevel || 0);
                  return (
                    <tr key={item._id}>
                      <td>
                        <span className="font-mono font-semibold text-blue-600 text-sm">
                          {item.materialCode}
                        </span>
                      </td>
                      <td style={{ fontWeight: 500 }}>{formatNumber(item.availableQuantity)}</td>
                      <td style={{ color: '#d97706', fontWeight: 500 }}>{formatNumber(item.reservedQuantity)}</td>
                      <td style={{ fontWeight: 600, color: '#1e293b' }}>{formatNumber(usable)}</td>
                      <td style={{ color: '#94a3b8' }}>{formatNumber(item.reorderLevel || 0)}</td>
                      <td>
                        <div>
                          <div className="table-customer-name">{item.warehouse || '—'}</div>
                          <div className="table-customer-code">{item.location || ''}</div>
                        </div>
                      </td>
                      <td>
                        <InventoryStatusBadge status={isShort ? 'SHORTAGE' : 'SUFFICIENT'} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty-state">
            <Warehouse />
            <p>
              {inventory?.length === 0
                ? 'No inventory records found'
                : 'No materials match your search criteria.'}
            </p>
          </div>
        )}

        {/* Table Footer */}
        {filteredInventory.length > 0 && (
          <div className="px-6 py-3.5 border-t border-slate-100 text-xs text-slate-500">
            Showing {filteredInventory.length === 0 ? 0 : 1} to {filteredInventory.length} of {filteredInventory.length} entries
          </div>
        )}
      </div>
    </div>
  );
}
