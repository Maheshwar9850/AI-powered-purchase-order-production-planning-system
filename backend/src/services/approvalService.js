import Approval from '../models/Approval.js';
import ProductionPlan from '../models/ProductionPlan.js';
import PurchaseRequest from '../models/PurchaseRequest.js';
import User from '../models/User.js';
import PurchaseOrder from '../models/PurchaseOrder.js';
import { logWorkflowEvent } from './workflowService.js';

export const createApprovalRequest = async ({
  entityType,
  entityId,
  requestedByUserId = null,
  comments = ''
}) => {
  // Prevent duplicate active pending approvals for the same entity
  const existingApproval = await Approval.findOne({ entityType, entityId, status: 'PENDING' });
  if (existingApproval) {
    return existingApproval;
  }

  let requestedBy = requestedByUserId;
  if (!requestedBy) {
    const defaultUser = await User.findOne({ role: { $in: ['PRODUCTION_MANAGER', 'PROCUREMENT_MANAGER', 'ADMIN'] } });
    requestedBy = defaultUser ? defaultUser._id : (await User.findOne())._id;
  }

  const approval = await Approval.create({
    entityType,
    entityId,
    status: 'PENDING',
    requestedBy,
    comments,
    requestedAt: new Date()
  });

  // Resolve associated PO for logging workflow event
  let poId = null;
  if (entityType === 'PRODUCTION_PLAN') {
    const plan = await ProductionPlan.findById(entityId);
    if (plan) poId = plan.purchaseOrderId;
  } else if (entityType === 'PURCHASE_REQUEST') {
    const pr = await PurchaseRequest.findById(entityId);
    if (pr) poId = pr.purchaseOrderId;
  }

  if (poId) {
    await logWorkflowEvent({
      purchaseOrderId: poId,
      eventType: 'APPROVAL_REQUESTED',
      actorType: 'USER',
      actorId: requestedBy,
      description: `Approval requested for ${entityType} (${entityId}).`,
      metadata: { approvalId: approval._id, entityType, entityId }
    });
  }

  return approval;
};

// PO statuses that approval decisions are allowed to move. Later lifecycle
// states (IN_PRODUCTION, COMPLETED, CANCELLED) are never overwritten here.
const APPROVAL_DRIVEN_PO_STATUSES = ['PLANNING', 'AWAITING_APPROVAL', 'APPROVED', 'REJECTED'];

/**
 * Derives the Purchase Order status from its production plan(s) and purchase request(s):
 * - any plan or PR REJECTED                      -> REJECTED
 * - a plan exists and every plan + PR APPROVED   -> APPROVED
 * - otherwise                                    -> AWAITING_APPROVAL
 * Deterministic: same linked records always give the same PO status.
 */
export const syncPurchaseOrderStatus = async (purchaseOrderId, actorId = null) => {
  const po = await PurchaseOrder.findById(purchaseOrderId);
  if (!po || !APPROVAL_DRIVEN_PO_STATUSES.includes(po.status)) {
    return po;
  }

  const [plans, requests] = await Promise.all([
    ProductionPlan.find({ purchaseOrderId }, { status: 1 }),
    PurchaseRequest.find({ purchaseOrderId }, { status: 1 })
  ]);
  if (plans.length === 0) {
    return po;
  }

  const linked = [...plans, ...requests];
  let nextStatus = 'AWAITING_APPROVAL';
  if (linked.some(entity => entity.status === 'REJECTED')) {
    nextStatus = 'REJECTED';
  } else if (linked.every(entity => entity.status === 'APPROVED')) {
    nextStatus = 'APPROVED';
  }

  if (po.status !== nextStatus) {
    const previousStatus = po.status;
    po.status = nextStatus;
    await po.save();
    await logWorkflowEvent({
      purchaseOrderId: po._id,
      eventType: `PO_${nextStatus}`,
      actorType: actorId ? 'USER' : 'SYSTEM',
      actorId,
      description: `PO ${po.poNumber} status changed from ${previousStatus} to ${nextStatus} based on approval decisions.`,
      metadata: { previousStatus, status: nextStatus },
      forceCreate: true
    });
  }

  return po;
};

export const approveEntity = async ({ approvalId, approvedByUserId = null, comments = '' }) => {
  const approval = await Approval.findById(approvalId);
  if (!approval) {
    const err = new Error('Approval record not found.');
    err.statusCode = 404;
    err.errorCode = 'APPROVAL_NOT_FOUND';
    throw err;
  }

  if (approval.status !== 'PENDING') {
    const err = new Error(`Approval has already been processed with status '${approval.status}'.`);
    err.statusCode = 400;
    err.errorCode = 'APPROVAL_ALREADY_PROCESSED';
    throw err;
  }

  let approvedBy = approvedByUserId;
  if (!approvedBy) {
    const adminUser = await User.findOne({ role: 'ADMIN' });
    approvedBy = adminUser ? adminUser._id : (await User.findOne())._id;
  }

  approval.status = 'APPROVED';
  approval.approvedBy = approvedBy;
  if (comments) approval.comments = comments;
  approval.actionAt = new Date();
  await approval.save();

  // Update target entity status
  let poId = null;
  if (approval.entityType === 'PRODUCTION_PLAN') {
    const plan = await ProductionPlan.findByIdAndUpdate(
      approval.entityId,
      { status: 'APPROVED' },
      { new: true }
    );
    if (plan) poId = plan.purchaseOrderId;
  } else if (approval.entityType === 'PURCHASE_REQUEST') {
    const pr = await PurchaseRequest.findByIdAndUpdate(
      approval.entityId,
      { status: 'APPROVED' },
      { new: true }
    );
    if (pr) poId = pr.purchaseOrderId;
  }

  if (poId) {
    await logWorkflowEvent({
      purchaseOrderId: poId,
      eventType: 'APPROVAL_APPROVED',
      actorType: 'USER',
      actorId: approvedBy,
      description: `Approval decision APPROVED for ${approval.entityType}.`,
      metadata: { approvalId: approval._id, entityType: approval.entityType, entityId: approval.entityId }
    });
    await syncPurchaseOrderStatus(poId, approvedBy);
  }

  return approval;
};

export const rejectEntity = async ({ approvalId, rejectedByUserId = null, comments = '' }) => {
  const approval = await Approval.findById(approvalId);
  if (!approval) {
    const err = new Error('Approval record not found.');
    err.statusCode = 404;
    err.errorCode = 'APPROVAL_NOT_FOUND';
    throw err;
  }

  if (approval.status !== 'PENDING') {
    const err = new Error(`Approval has already been processed with status '${approval.status}'.`);
    err.statusCode = 400;
    err.errorCode = 'APPROVAL_ALREADY_PROCESSED';
    throw err;
  }

  let rejectedBy = rejectedByUserId;
  if (!rejectedBy) {
    const adminUser = await User.findOne({ role: 'ADMIN' });
    rejectedBy = adminUser ? adminUser._id : (await User.findOne())._id;
  }

  approval.status = 'REJECTED';
  approval.approvedBy = rejectedBy;
  if (comments) approval.comments = comments;
  approval.actionAt = new Date();
  await approval.save();

  // Update target entity status
  let poId = null;
  if (approval.entityType === 'PRODUCTION_PLAN') {
    const plan = await ProductionPlan.findByIdAndUpdate(
      approval.entityId,
      { status: 'REJECTED' },
      { new: true }
    );
    if (plan) poId = plan.purchaseOrderId;
  } else if (approval.entityType === 'PURCHASE_REQUEST') {
    const pr = await PurchaseRequest.findByIdAndUpdate(
      approval.entityId,
      { status: 'REJECTED' },
      { new: true }
    );
    if (pr) poId = pr.purchaseOrderId;
  }

  if (poId) {
    await logWorkflowEvent({
      purchaseOrderId: poId,
      eventType: 'APPROVAL_REJECTED',
      actorType: 'USER',
      actorId: rejectedBy,
      description: `Approval decision REJECTED for ${approval.entityType}.`,
      metadata: { approvalId: approval._id, entityType: approval.entityType, entityId: approval.entityId, comments }
    });
    await syncPurchaseOrderStatus(poId, rejectedBy);
  }

  return approval;
};

export default {
  createApprovalRequest,
  syncPurchaseOrderStatus,
  approveEntity,
  rejectEntity
};
