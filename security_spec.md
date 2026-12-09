# Security Specification — Hawker Lane Pre-Order Platform

## 1. Data Invariants
1. **Identity & Role Integrity**: Users cannot self-assign `role: "admin"` during `/users/{userId}` creation or update; admin privileges come strictly from the bootstrapped verified email or `/admins/{uid}` documents.
2. **PII Isolation**: User profiles (`/users/{userId}`), orders (`/orders/{orderId}`), and payments (`/payments/{paymentId}`) contain PII (`email`, `phone`, `customerEmail`) and can only be read by the document owner (`userId == request.auth.uid`) or a verified admin.
3. **Catalog Integrity**: Only verified admins can create, update, or delete `/stalls/{stallId}` and `/menuItems/{itemId}`. Every `menuItem` must reference an existing `stallId` on creation.
4. **Atomic Order + Payment Creation**: Every order created in `/orders/{orderId}` must atomically create its corresponding `/payments/{paymentId}` via `existsAfter()`, and vice versa, with positive integer amounts (`totalCents == subtotalCents + feeCents`).
5. **Terminal State & Action Locking**: Customers may only cancel an order while its status is `confirmed`; once `preparing`, `ready`, `completed`, or `cancelled`, only admins may alter status. Customers cannot alter payment status (`paid` / `refunded`) or prices.
6. **Temporal Integrity**: All `createdAt` and `updatedAt` fields must match `request.time`, and `createdAt` and `userId` are immutable after creation.

## 2. Dirty Dozen Adversarial Payloads
1. **Self-Admin Privilege Escalation (`users`)**: User creates `/users/{uid}` with `role: "admin"`. Expected: `PERMISSION_DENIED`.
2. **Role Tampering on Update (`users`)**: User updates own `/users/{uid}` changing `role` from `"customer"` to `"admin"`. Expected: `PERMISSION_DENIED`.
3. **Cross-User PII Read (`users`)**: Authenticated User A reads `/users/{userB}` or lists `/users`. Expected: `PERMISSION_DENIED`.
4. **Unverified Email Spoofing (`orders` / `admins`)**: Attacker signs in with `email_verified: false` matching admin email. Expected: `PERMISSION_DENIED`.
5. **ID Poisoning (`stalls` / `orders`)**: Attacker writes to `/orders/bad$id..with..chars` or a 500-char ID. Expected: `PERMISSION_DENIED`.
6. **Shadow Ghost Field (`orders`)**: Attacker includes `isFree: true` or `discountApplied: 100` in order payload. Expected: `PERMISSION_DENIED`.
7. **Orphaned Order Without Payment (`orders`)**: Customer creates `/orders/{id}` without atomically writing `/payments/{paymentId}` in the same batch. Expected: `PERMISSION_DENIED`.
8. **Forged UserId (`orders`)**: User A creates an order with `userId: "userB"`. Expected: `PERMISSION_DENIED`.
9. **Price Manipulation / Negative Amount (`orders` / `payments`)**: Attacker submits `totalCents: -100` or `subtotalCents: 0` or `amountCents: 0`. Expected: `PERMISSION_DENIED`.
10. **State Shortcutting (`orders`)**: Customer updates their own order status from `"confirmed"` to `"completed"` or `"ready"`, or updates `paymentStatus` to `"paid"`. Expected: `PERMISSION_DENIED`.
11. **Terminal State Violation (`orders`)**: Customer cancels an order whose existing status is already `"preparing"` or `"completed"`. Expected: `PERMISSION_DENIED`.
12. **Blanket List Query Scraping (`orders` / `payments`)**: Non-admin executes unscoped `list` on `/orders` or `/payments` without filtering `userId == request.auth.uid`. Expected: `PERMISSION_DENIED`.
