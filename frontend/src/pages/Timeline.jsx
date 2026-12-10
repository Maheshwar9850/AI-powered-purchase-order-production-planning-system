import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Clock, FileText, ArrowRight } from 'lucide-react';
import { LoadingPage, ErrorState } from '../components/Loading.jsx';
import { useFetch } from '../hooks/useFetch.js';
import { fetchPurchaseOrders, fetchPOTimeline } from '../api/client.js';
import { formatDate, formatDateTime, timeAgo } from '../utils/formatters.js';

// Status badge component
function POStatusBadge({ status }) {
  const s = (status || '').toUpperCase();
  const map = {
    PLANNING: { label: 'Planning', cls: 'badge badge--planning' },
    APPROVED: { label: 'Approved', cls: 'badge badge--approved' },
    AWAITING_APPROVAL: { label: 'Awaiting Approval', cls: 'badge badge--awaiting-approval' },
    IN_PRODUCTION: { label: 'In Production', cls: 'badge badge--in-production' },
    COMPLETED: { label: 'Completed', cls: 'badge badge--completed' },
  };
  const cfg = map[s] || { label: status, cls: 'badge badge--planning' };
  return <span className={cfg.cls}>{cfg.label}</span>;
}

// Priority badge
function PriorityBadge({ priority }) {
  const p = (priority || '').toUpperCase();
  const map = {
    HIGH: { label: 'High', cls: 'badge badge--high' },
    MEDIUM: { label: 'Medium', cls: 'badge badge--medium' },
    LOW: { label: 'Low', cls: 'badge badge--low' },
  };
  const cfg = map[p] || { label: priority, cls: 'badge badge--medium' };
  return <span className={cfg.cls}>{cfg.label}</span>;
}

// Event icon colors
const eventIconColors = {
  PO_RECEIVED: 'bg-blue-600',
  PO_VALIDATED: 'bg-indigo-600',
  INVENTORY_CHECK: 'bg-cyan-600',
  INVENTORY_CHECKED: 'bg-teal-600',
  PRODUCTION_PLAN_GENERATED: 'bg-purple-600',
  PURCHASE_REQUEST_GENERATED: 'bg-amber-600',
  APPROVAL_REQUESTED: 'bg-orange-600',
  APPROVAL_APPROVED: 'bg-emerald-600',
  APPROVAL_REJECTED: 'bg-red-600',
  PO_STATUS_UPDATED: 'bg-blue-500',
  PO_PROCESSING: 'bg-blue-400',
  WORKFLOW_COMPLETE: 'bg-emerald-600',
};

// Event title formatter
function formatEventTitle(eventType) {
  return eventType
    ?.replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (l) => l.toUpperCase()) || eventType;
}

export default function Timeline() {
  const navigate = useNavigate();
  const { data: orders, loading: ordersLoading, error: ordersError, refetch } =
    useFetch(fetchPurchaseOrders, []);
  const [selectedPO, setSelectedPO] = useState(null);
  const [events, setEvents] = useState([]);
  const [eventsLoading, setEventsLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Auto-select first PO on load
  useEffect(() => {
    if (orders && orders.length > 0 && !selectedPO) {
      handleSelectPO(orders[0]);
    }
  }, [orders, selectedPO]);

  const handleSelectPO = async (order) => {
    setSelectedPO(order);
    setEventsLoading(true);
    try {
      const res = await fetchPOTimeline(order._id);
      const data = res.data?.data || res.data;
      setEvents(Array.isArray(data) ? data : data?.events || []);
    } catch {
      setEvents([]);
    } finally {
      setEventsLoading(false);
    }
  };

  if (ordersLoading) return <LoadingPage message="Loading orders..." />;
  if (ordersError) return <ErrorState message={ordersError} onRetry={refetch} />;

  const orderList = orders || [];
  const filteredOrders = searchQuery
    ? orderList.filter(
        (o) =>
          o.poNumber?.toLowerCase().includes(searchQuery.toLowerCase()) ||
          o.customerSnapshot?.companyName?.toLowerCase().includes(searchQuery.toLowerCase())
      )
    : orderList;

  return (
    <div>
      {/* Page Header */}
      <div className="dashboard-header">
        <div>
          <h1>Workflow Timeline</h1>
          <p>Track the end-to-end lifecycle of purchase orders through the system.</p>
        </div>
      </div>

      {/* Two-Column Master-Detail Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: PO List */}
        <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
          {/* Header & Search */}
          <div className="p-4 border-b border-slate-100">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">
              Purchase Orders ({filteredOrders.length})
            </div>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder="Search PO number or customer..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
              />
            </div>
          </div>

          {/* PO List */}
          <div className="divide-y divide-slate-100 max-h-[640px] overflow-y-auto">
            {filteredOrders.length === 0 ? (
              <div className="p-8 text-center text-slate-400 text-sm">No orders found</div>
            ) : (
              filteredOrders.map((order) => (
                <button
                  key={order._id}
                  onClick={() => handleSelectPO(order)}
                  className={`w-full text-left p-4 cursor-pointer transition-colors flex items-center justify-between gap-3 ${
                    selectedPO?._id === order._id
                      ? 'bg-blue-50/80 border-l-4 border-l-blue-600'
                      : 'hover:bg-slate-50 border-l-4 border-l-transparent'
                  }`}
                >
                  <div className="flex-1 min-w-0">
                    <div className={`font-semibold text-sm ${
                      selectedPO?._id === order._id ? 'text-blue-700' : 'text-slate-800'
                    }`}>
                      {order.poNumber}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5 truncate">
                      {order.customerSnapshot?.companyName}
                    </div>
                  </div>
                  <POStatusBadge status={order.status} />
                </button>
              ))
            )}
          </div>
        </div>

        {/* Right Column: Timeline */}
        <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
          {!selectedPO ? (
            /* Empty / No Selection State */
            <div className="p-12 text-center">
              <div className="bg-blue-50 text-blue-600 w-14 h-14 rounded-2xl mx-auto flex items-center justify-center mb-4">
                <FileText style={{ width: 28, height: 28 }} />
              </div>
              <h3 className="text-lg font-semibold text-slate-900 mb-2">Select a Purchase Order</h3>
              <p className="text-sm text-slate-500 max-w-md mx-auto">
                Choose a PO from the left panel to inspect its complete audit trail and workflow events
              </p>
            </div>
          ) : (
            /* Selected PO Timeline */
            <>
              {/* Selected PO Summary Header */}
              <div className="p-6 border-b border-slate-100 bg-slate-50/50 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <div className="bg-blue-600 text-white p-3 rounded-xl">
                    <FileText style={{ width: 24, height: 24 }} />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-slate-900">{selectedPO.poNumber}</h3>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {selectedPO.customerSnapshot?.companyName} · {selectedPO.customerSnapshot?.customerCode} ·
                      Delivery: {formatDate(selectedPO.deliveryDate)}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  {selectedPO.priority && <PriorityBadge priority={selectedPO.priority} />}
                  <POStatusBadge status={selectedPO.status} />
                  <button
                    onClick={() => navigate(`/purchase-orders/${selectedPO._id}`)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-blue-600 hover:text-blue-700 hover:bg-blue-50 rounded-lg transition"
                  >
                    View Full PO
                    <ArrowRight style={{ width: 16, height: 16 }} />
                  </button>
                </div>
              </div>

              {/* Vertical Stepper / Event Feed */}
              <div className="p-6">
                {eventsLoading ? (
                  <div className="flex items-center justify-center py-12">
                    <div className="w-8 h-8 rounded-full border-2 border-blue-500 border-t-transparent animate-spin" />
                  </div>
                ) : events.length === 0 ? (
                  <div className="text-center py-12 text-slate-400">
                    <Clock className="w-12 h-12 mx-auto mb-3 text-slate-300" />
                    <p className="font-medium text-slate-600">No workflow events yet</p>
                    <p className="text-sm mt-1">Process this PO to generate timeline events</p>
                  </div>
                ) : (
                  <div className="relative">
                    {/* Timeline Line */}
                    <div className="absolute left-4 top-2 bottom-2 w-0.5 bg-slate-200" />
                    
                    {/* Events */}
                    <div className="space-y-6">
                      {events.map((evt, idx) => {
                        const iconColor = eventIconColors[evt.eventType] || 'bg-slate-400';
                        return (
                          <div key={idx} className="flex items-start gap-4 relative">
                            {/* Icon Badge */}
                            <div className={`w-8 h-8 rounded-full ${iconColor} flex items-center justify-center z-10 shrink-0 border-2 border-white shadow-sm`}>
                              <Clock className="w-4 h-4 text-white" />
                            </div>

                            {/* Event Card */}
                            <div className="flex-1 ml-6 bg-slate-50/60 hover:bg-slate-50 border border-slate-200/70 rounded-xl p-4 transition-colors">
                              {/* Top Row */}
                              <div className="flex items-start justify-between gap-3">
                                <div className="flex-1">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <p className="font-semibold text-sm text-slate-900">
                                      {formatEventTitle(evt.eventType)}
                                    </p>
                                    <span className="text-xs font-medium text-slate-500 bg-white border border-slate-200 px-2 py-0.5 rounded">
                                      {evt.actorType || 'System'}
                                    </span>
                                  </div>
                                </div>
                                <div className="text-right text-xs text-slate-500 whitespace-nowrap">
                                  <div>{timeAgo(evt.timestamp || evt.createdAt)}</div>
                                  <div className="text-[10px] text-slate-400 mt-0.5">
                                    {formatDateTime(evt.timestamp || evt.createdAt)}
                                  </div>
                                </div>
                              </div>

                              {/* Description */}
                              {evt.description && (
                                <p className="text-sm text-slate-700 mt-1.5">{evt.description}</p>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
