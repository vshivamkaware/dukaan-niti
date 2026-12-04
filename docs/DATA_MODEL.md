# Firestore Data Model

Logical starting point; validate query patterns, limits, rules and indexes before implementation.

```text
users/{uid}
businesses/{businessId}
businesses/{businessId}/members/{uid}
businesses/{businessId}/products/{productId}
businesses/{businessId}/customers/{customerId}
businesses/{businessId}/suppliers/{supplierId}
businesses/{businessId}/sales/{saleId}
businesses/{businessId}/inventoryMovements/{movementId}
businesses/{businessId}/ledgerEvents/{eventId}
businesses/{businessId}/supplierBills/{billId}
businesses/{businessId}/purchaseOrders/{purchaseOrderId}
businesses/{businessId}/expenses/{expenseId}
businesses/{businessId}/invoices/{invoiceId}
businesses/{businessId}/aiConversations/{conversationId}
businesses/{businessId}/aiActions/{actionId}
businesses/{businessId}/notifications/{notificationId}
businesses/{businessId}/auditLogs/{auditId}
```

## Core fields

### user
`displayName`, `phoneE164` (only if required), `email`, `preferredLanguage`, `status`, `createdAt`, `updatedAt`.

### business
`name`, `slug`, `businessType`, `address`, optional geolocation, `phone`, `currency=INR`, `timezone=Asia/Kolkata`, `defaultLanguage`, `status`, timestamps.

### member
`uid`, `role`, `status`, `invitedBy`, `createdAt`.

### product
`name`, `normalizedName`, aliases, `sku`, `barcode`, `categoryId`, brand/variant, `baseUnit`, explicit unit conversions, `purchaseCostMinor`, `sellingPriceMinor`, `currency`, `stockQty`, `reorderPoint`, `preferredSupplierId`, expiry tracking and status. Consider separate stock projections for multiple branches.

### customer
`name`, `phoneE164`, communication consent, preferred language, `creditLimitMinor`, derived `balanceProjectionMinor`, timestamps. Ledger events remain authoritative.

### ledger event
`eventType`, `customerId`, `sourceType`, `sourceId`, `amountMinor`, `currency`, `direction`, `occurredAt`, `recordedAt`, `createdBy`, `idempotencyKey`, optional `reversalOfEventId`, reason and metadata. Posted events are immutable.

### inventory movement
`productId`, `movementType`, quantity, unit, source type/id, occurredAt, createdBy, idempotencyKey, notes.

### supplier bill
`supplierId`, supplier name snapshot, bill number/date, source image path, extraction status/confidence, line items, subtotal/tax/total in minor units, review status, confirmer and timestamps.

### AI action
`intent`, status (`proposed|confirmed|cancelled|expired|failed`), proposed payload, payload hash, confidence, warnings, conversation ID, creator, confirmation expiry, idempotency key, committed event IDs and timestamps.

## Rules
- No unbounded arrays for transaction histories.
- Paginate activity feeds.
- Tenant ID must be checked in server-side authorization and security rules.
- Never use client-side filtering as security.
- Money in paise; currency code explicit.
- Keep original OCR values and normalized values separately.

## Future collections
Marketplace: stores, catalogueItems, storeInventory, carts, orders, orderItems, fulfilments, deliveryAssignments, customerAddresses, subscriptions, loyaltyAccounts/events, reviews.
Network: networkSuppliers, supplierListings, supplierQuotes, groupPurchaseCampaigns, groupPurchaseCommitments, stockTransferRequests, retailClusters.
Add only when the relevant phase is approved.
