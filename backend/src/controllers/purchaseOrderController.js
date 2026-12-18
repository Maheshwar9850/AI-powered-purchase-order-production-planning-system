import PurchaseOrder from '../models/PurchaseOrder.js';
import Customer from '../models/Customer.js';
import Product from '../models/Product.js';
import BOM from '../models/BOM.js';
import Document from '../models/Document.js';
import { calculateMaterialRequirements } from '../services/inventoryService.js';
import { generateProductionPlan } from '../services/productionPlanningService.js';
import { generatePurchaseRequest } from '../services/purchaseRequestService.js';
import { createApprovalRequest, syncPurchaseOrderStatus } from '../services/approvalService.js';
import { getTimeline, logWorkflowEvent } from '../services/workflowService.js';
import { sendSuccess, sendError } from '../utils/apiResponse.js';
import { getNextSequenceNumber } from '../utils/sequenceNumber.js';
import { extractTextFromDocument } from '../services/textExtractionService.js';
import { extractPurchaseOrderFields } from '../services/geminiExtractionService.js';
import { buildPurchaseOrderDraft } from '../services/poMatchingService.js';
import path from 'path';

const LOW_OCR_CONFIDENCE = 0.7;
const MIN_EXTRACTED_TEXT = 20;

const emptyDraft = () => ({
  customerName: '',
  customerId: null,
  customerMatch: null,
  poNumber: '',
  orderDate: '',
  deliveryDate: '',
  priority: 'MEDIUM',
  items: [],
  confidence: 0,
  warnings: []
});

/**
 * POST /api/purchase-orders/extract (multipart, field "file")
 * Stores the upload, extracts text (pdf-parse, OCR fallback), asks Gemini for
 * structured fields and matches them to master data. Does NOT create a PO:
 * the draft is returned for the user to review, then saved via POST /.
 */
export const extractPurchaseOrder = async (req, res, next) => {
  let document = null;
  try {
    const file = req.file;
    document = await Document.create({
      fileName: file.originalname,
      filePath: path.relative(process.cwd(), file.path),
      documentType: 'CUSTOMER_PO_PDF',
      mimeType: file.mimetype,
      fileSize: file.size,
      extractionStatus: 'PENDING'
    });

    const textResult = await extractTextFromDocument(file.path, file.mimetype);
    const warnings = [...textResult.warnings];
    if (textResult.method === 'OCR') {
      warnings.push('Document was read with OCR (scanned or image file); check values carefully.');
      if (textResult.ocrConfidence !== null && textResult.ocrConfidence < LOW_OCR_CONFIDENCE) {
        warnings.push(`Low OCR confidence (${Math.round(textResult.ocrConfidence * 100)}%).`);
      }
    }

    let draft = emptyDraft();
    let status = 'FAILED';
    let extractionError = null;
    const text = textResult.text || '';

    if (text.replace(/\s+/g, '').length < MIN_EXTRACTED_TEXT) {
      warnings.push('No readable text was found in the document. Fill in the order manually.');
    } else {
      try {
        const extracted = await extractPurchaseOrderFields(text);
        draft = await buildPurchaseOrderDraft(extracted);
        status = 'COMPLETED';
      } catch (error) {
        if (!error.errorCode) throw error;
        console.warn(`[PO Extract] ${error.errorCode}: ${error.message}`);
        extractionError = { code: error.errorCode, message: error.message };
        warnings.push(error.errorCode === 'GEMINI_NOT_CONFIGURED'
          ? 'AI extraction is not configured on the server (GEMINI_API_KEY). Fill in the order manually.'
          : `AI extraction failed: ${error.message}`);
      }
    }

    let confidence = draft.confidence;
    if (textResult.ocrConfidence !== null && textResult.ocrConfidence !== undefined) {
      confidence = Math.min(confidence, textResult.ocrConfidence);
    }
    draft = { ...draft, confidence, warnings: [...warnings, ...draft.warnings] };

    document.ocrText = text;
    document.extractionMethod = textResult.method;
    document.extractionStatus = status;
    document.extractionConfidence = confidence;
    document.extractedData = draft;
    await document.save();

    return sendSuccess(res, status === 'COMPLETED'
      ? 'Purchase order extracted. Review the draft before saving.'
      : 'Document stored, but fields could not be extracted automatically.', {
      documentId: document._id,
      fileName: document.fileName,
      extractionStatus: status,
      extractionMethod: textResult.method,
      textLength: text.length,
      extractionError,
      draft
    }, 200);
  } catch (error) {
    if (document) {
      await Document.updateOne({ _id: document._id }, { extractionStatus: 'FAILED' }).catch(() => {});
    }
    next(error);
  }
};

export const getPurchaseOrders = async (req, res, next) => {
  try {
    const orders = await PurchaseOrder.find()
      .populate('customerId')
      .populate('items.productId')
      .sort({ createdAt: -1 });
    return sendSuccess(res, 'Purchase orders fetched successfully', orders);
  } catch (error) {
    next(error);
  }
};

export const getPurchaseOrderById = async (req, res, next) => {
  try {
    const order = await PurchaseOrder.findById(req.params.id)
      .populate('customerId')
      .populate('documentId')
      .populate('items.productId');
    if (!order) {
      return sendError(res, 'Purchase Order not found', 'PO_NOT_FOUND', 404);
    }
    return sendSuccess(res, 'Purchase Order fetched successfully', order);
  } catch (error) {
    next(error);
  }
};

export const createPurchaseOrder = async (req, res, next) => {
  try {
    const { customerId, items, poNumber, documentId } = req.body;

    // Optional link to the uploaded source document (from /extract)
    let sourceDocument = null;
    if (documentId) {
      sourceDocument = await Document.findById(documentId);
      if (!sourceDocument) {
        return sendError(res, `Document not found for ID '${documentId}'`, 'DOCUMENT_NOT_FOUND', 400);
      }
      if (sourceDocument.purchaseOrderId) {
        return sendError(res, 'This document is already linked to a purchase order.', 'DOCUMENT_ALREADY_LINKED', 409);
      }
    }

    // Validate Customer
    const customer = await Customer.findById(customerId);
    if (!customer) {
      return sendError(res, `Customer not found for ID '${customerId}'`, 'CUSTOMER_NOT_FOUND', 400);
    }

    // Validate Items & Products
    if (!items || !Array.isArray(items) || items.length === 0) {
      return sendError(res, 'Purchase order must contain at least one item', 'INVALID_ITEMS', 400);
    }

    const validatedItems = [];
    for (const item of items) {
      if (!item.quantity || item.quantity <= 0) {
        return sendError(res, 'Item quantity must be greater than zero', 'INVALID_QUANTITY', 400);
      }
      const product = await Product.findById(item.productId);
      if (!product) {
        return sendError(res, `Product not found for ID '${item.productId}'`, 'PRODUCT_NOT_FOUND', 400);
      }
      validatedItems.push({
        productId: product._id,
        productCode: product.productCode,
        productName: product.name,
        quantity: item.quantity,
        unit: item.unit || 'SET',
        requiredDeliveryDate: item.requiredDeliveryDate || req.body.expectedDeliveryDate
      });
    }

    // Auto-generate PO Number if missing
    let finalPoNumber = poNumber;
    if (!finalPoNumber) {
      finalPoNumber = await getNextSequenceNumber(PurchaseOrder, 'poNumber', `PO-CUST-${new Date().getFullYear()}-`);
    }

    const order = await PurchaseOrder.create({
      ...req.body,
      poNumber: finalPoNumber,
      customerId: customer._id,
      customerSnapshot: {
        customerCode: customer.customerCode,
        companyName: customer.companyName
      },
      items: validatedItems,
      totalItems: validatedItems.length,
      documentId: sourceDocument ? sourceDocument._id : null,
      sourceType: sourceDocument ? 'OCR_UPLOAD' : (req.body.sourceType || 'MANUAL'),
      extractionConfidence: sourceDocument
        ? (req.body.extractionConfidence ?? sourceDocument.extractionConfidence)
        : 1,
      status: 'RECEIVED'
    });

    if (sourceDocument) {
      sourceDocument.purchaseOrderId = order._id;
      await sourceDocument.save();
    }

    // Log initial workflow event
    await logWorkflowEvent({
      purchaseOrderId: order._id,
      eventType: 'PO_RECEIVED',
      actorType: 'SYSTEM',
      description: `Purchase Order ${order.poNumber} received from ${customer.companyName}.`,
      metadata: {
        poNumber: order.poNumber,
        totalItems: validatedItems.length,
        sourceType: order.sourceType,
        documentId: sourceDocument ? sourceDocument._id : null
      }
    });

    return sendSuccess(res, 'Purchase Order created successfully', order, 201);
  } catch (error) {
    next(error);
  }
};

export const updatePurchaseOrder = async (req, res, next) => {
  try {
    const order = await PurchaseOrder.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true
    });
    if (!order) {
      return sendError(res, 'Purchase Order not found', 'PO_NOT_FOUND', 404);
    }
    return sendSuccess(res, 'Purchase Order updated successfully', order);
  } catch (error) {
    next(error);
  }
};

export const updatePurchaseOrderStatus = async (req, res, next) => {
  try {
    const { status } = req.body;
    const allowedStatuses = [
      'RECEIVED', 'PROCESSING', 'EXTRACTED', 'VALIDATED',
      'INVENTORY_CHECKED', 'PLANNING', 'AWAITING_APPROVAL',
      'APPROVED', 'REJECTED', 'IN_PRODUCTION', 'COMPLETED', 'CANCELLED'
    ];

    if (!status || !allowedStatuses.includes(status)) {
      return sendError(res, `Invalid status value '${status}'`, 'INVALID_STATUS', 400);
    }

    const order = await PurchaseOrder.findByIdAndUpdate(
      req.params.id,
      { status },
      { new: true }
    );

    if (!order) {
      return sendError(res, 'Purchase Order not found', 'PO_NOT_FOUND', 404);
    }

    await logWorkflowEvent({
      purchaseOrderId: order._id,
      eventType: `STATUS_UPDATED_${status}`,
      actorType: 'USER',
      description: `PO status updated to ${status}.`,
      metadata: { status }
    });

    return sendSuccess(res, `Purchase Order status updated to ${status}`, order);
  } catch (error) {
    next(error);
  }
};

export const validatePurchaseOrder = async (req, res, next) => {
  try {
    const order = await PurchaseOrder.findById(req.params.id);
    if (!order) {
      return sendError(res, 'Purchase Order not found', 'PO_NOT_FOUND', 404);
    }

    const validationResults = {
      isValid: true,
      customerValid: false,
      productsValid: true,
      bomsValid: true,
      datesValid: true,
      errors: []
    };

    // Verify Customer
    const customer = await Customer.findById(order.customerId);
    if (customer && customer.status === 'ACTIVE') {
      validationResults.customerValid = true;
    } else {
      validationResults.isValid = false;
      validationResults.errors.push('Referenced customer does not exist or is inactive.');
    }

    // Verify Products & BOMs
    for (const item of order.items) {
      const product = await Product.findById(item.productId);
      if (!product || !product.isActive) {
        validationResults.productsValid = false;
        validationResults.isValid = false;
        validationResults.errors.push(`Product ${item.productCode} is missing or inactive.`);
        continue;
      }
      if (!product.activeBomId) {
        validationResults.bomsValid = false;
        validationResults.isValid = false;
        validationResults.errors.push(`Product ${item.productCode} does not have an active BOM configured.`);
        continue;
      }
      const bom = await BOM.findById(product.activeBomId);
      if (!bom || bom.status !== 'ACTIVE') {
        validationResults.bomsValid = false;
        validationResults.isValid = false;
        validationResults.errors.push(`Active BOM for ${item.productCode} is invalid or inactive.`);
      }
    }

    // Verify Delivery Dates
    if (new Date(order.expectedDeliveryDate) < new Date(order.poDate)) {
      validationResults.datesValid = false;
      validationResults.isValid = false;
      validationResults.errors.push('Expected delivery date cannot be prior to order date.');
    }

    if (validationResults.isValid) {
      if (['RECEIVED', 'PROCESSING', 'EXTRACTED'].includes(order.status)) {
        order.status = 'VALIDATED';
        await order.save();
      }
      await logWorkflowEvent({
        purchaseOrderId: order._id,
        eventType: 'VALIDATION_COMPLETED',
        actorType: 'SYSTEM',
        description: `PO ${order.poNumber} validation completed successfully.`,
        metadata: validationResults
      });
    }

    return sendSuccess(res, 'Purchase Order validation completed', validationResults);
  } catch (error) {
    next(error);
  }
};

export const processPurchaseOrderWorkflow = async (req, res, next) => {
  try {
    const poId = req.params.id;
    const po = await PurchaseOrder.findById(poId);
    if (!po) {
      return sendError(res, 'Purchase Order not found', 'PO_NOT_FOUND', 404);
    }

    // 1. Inventory Availability Check
    const inventoryReport = await calculateMaterialRequirements(po);
    await logWorkflowEvent({
      purchaseOrderId: po._id,
      eventType: 'INVENTORY_CHECKED',
      actorType: 'SYSTEM',
      description: `Automated BOM exploded and stock checked. Status: ${inventoryReport.overallStatus}.`,
      metadata: { hasShortage: inventoryReport.hasShortage }
    });

    // Every step below reuses existing records (plan, PR, pending approvals), so if a
    // previous run failed part-way, calling Process again resumes instead of duplicating.

    // 2. Generate/Reuse Production Plan
    const productionPlan = await generateProductionPlan(po._id);
    // Only request approval while the plan is still undecided (never re-open an approved/rejected plan)
    const planApproval = productionPlan.status === 'PENDING_APPROVAL'
      ? await createApprovalRequest({
          entityType: 'PRODUCTION_PLAN',
          entityId: productionPlan._id,
          comments: 'Awaiting executive manager approval for shop-floor schedule.'
        })
      : null;

    // 3. Generate/Reuse Purchase Request ONLY IF shortages exist
    let purchaseRequest = null;
    let prApproval = null;

    if (inventoryReport.hasShortage) {
      purchaseRequest = await generatePurchaseRequest({
        purchaseOrderId: po._id,
        productionPlanId: productionPlan._id
      });

      if (purchaseRequest && purchaseRequest.status === 'PENDING_APPROVAL') {
        prApproval = await createApprovalRequest({
          entityType: 'PURCHASE_REQUEST',
          entityId: purchaseRequest._id,
          comments: 'Awaiting executive manager approval for raw material shortage procurement.'
        });
      }
    }

    // 4. Move PO out of PLANNING once plan/PR exist (AWAITING_APPROVAL, or APPROVED/REJECTED if already decided)
    const updatedPo = await syncPurchaseOrderStatus(po._id);

    const workflowSummary = {
      purchaseOrderId: po._id,
      poNumber: po.poNumber,
      inventoryStatus: inventoryReport.overallStatus,
      hasShortage: inventoryReport.hasShortage,
      productionPlan: {
        id: productionPlan._id,
        status: productionPlan.status,
        approvalId: planApproval ? planApproval._id : null
      },
      purchaseRequest: purchaseRequest ? {
        id: purchaseRequest._id,
        requestNumber: purchaseRequest.requestNumber,
        status: purchaseRequest.status,
        approvalId: prApproval ? prApproval._id : null
      } : null,
      poStatus: updatedPo ? updatedPo.status : po.status
    };

    return sendSuccess(res, 'Purchase Order workflow processed successfully', workflowSummary);
  } catch (error) {
    next(error);
  }
};

export const generatePurchaseRequestForPO = async (req, res, next) => {
  try {
    const poId = req.params.id;
    const pr = await generatePurchaseRequest({ purchaseOrderId: poId });
    if (!pr) {
      return sendSuccess(res, 'No purchase request required (sufficient stock available for all materials)', null);
    }
    return sendSuccess(res, 'Purchase Request generated successfully', pr, 201);
  } catch (error) {
    next(error);
  }
};

export const getPurchaseOrderTimeline = async (req, res, next) => {
  try {
    const poId = req.params.id;
    const events = await getTimeline(poId);
    return sendSuccess(res, 'Purchase Order workflow timeline fetched successfully', events);
  } catch (error) {
    next(error);
  }
};
