# GUNA Self Drive Car Rental — Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Default Deny**: All unspecified Firestore paths are denied for read and write.
2. **Admin Authorization**: Admin privileges are verified exclusively via a verified bootstrapped owner email (`request.auth.token.email == 'charanmguru504@gmail.com' && request.auth.token.email_verified == true`) or an existing `/admins/{request.auth.uid}` document. Non-admins cannot register themselves into `/admins`.
3. **PII Isolation on `/enquiries/{enquiryId}`**: Customer enquiries contain phone numbers, names, and emails. Public visitors may ONLY submit (`create`) a strictly validated enquiry with `status == 'new'` and `adminNotes == ''`. Public or non-admin `get`, `list`, `update`, and `delete` are strictly denied.
4. **Published Fleet Isolation on `/vehicles/{vehicleId}`**: Public visitors may `get` or `list` vehicles ONLY when `resource.data.published == true`. Draft/unpublished vehicles (`published == false`) are strictly admin-only. All writes require verified admin status and strict schema validation.
5. **Temporal Integrity & Immutability**: `createdAt` must equal `request.time` on creation and cannot be mutated on update. `updatedAt` must equal `request.time` on every write.
6. **Bounded Arrays & Strings**: Every string has an explicit `.size()` ceiling, `photos` is bounded to `<= 12` entries, and document IDs match `^[a-zA-Z0-9_\-]+$` (`<= 128` chars).

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Shadow Field Injection on Enquiry Create**: Submitting an enquiry with an extra field `{ isVerified: true }`.
2. **Pre-Confirmed Status Spoofing on Enquiry Create**: Public visitor creating an enquiry with `{ status: "confirmed" }` instead of `"new"`.
3. **Admin Note Injection on Enquiry Create**: Public visitor creating an enquiry with non-empty `{ adminNotes: "Free car approved" }`.
4. **Unauthenticated PII Read**: Anonymous or regular signed-in user calling `get` or `list` on `/enquiries`.
5. **Draft Vehicle Scraping**: Public visitor calling `get` on an unpublished vehicle (`published: false`) or listing all vehicles without `where('published', '==', true)`.
6. **Self-Assigned Admin Escalation**: Regular user creating `/admins/{ownUid}` with `{ role: "admin" }`.
7. **Unverified Admin Email Spoofing**: Account with `email: "charanmguru504@gmail.com"` and `email_verified: false` attempting admin write.
8. **ID Poisoning**: Creating an enquiry or vehicle with a 200-character or special-character document ID (`../etc/passwd`).
9. **Timestamp Backdating**: Submitting `createdAt` as a client timestamp instead of `request.time`.
10. **Immutable Field Tampering**: Admin updating an enquiry while changing `referenceCode` or `createdAt`.
11. **Oversized Array / Denial of Wallet**: Admin writing a vehicle with 25 entries in `photos` (`> 12`) or a 50KB `notes` string.
12. **Type/Value Poisoning on Update**: Updating `status` on an enquiry to a boolean (`true`) or an unlisted string (`"hacked"`).
