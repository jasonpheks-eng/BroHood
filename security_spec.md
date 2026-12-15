# Security Specification: BROTHERHOOD Storefront

## Data Invariants
1. Global storefront configuration (`settings/global`), studio gallery (`studio_gallery/{docId}`), catalog items (`products/{productId}`), and community gallery (`creators_club/{postId}`) contain only public storefront content (no user PII) and are readable by storefront visitors.
2. All writes (`create`, `update`, `delete`) across `settings`, `studio_gallery`, `products`, and `creators_club` are restricted strictly to verified Admins (`isAdmin()`).
3. Admin status is granted to the verified bootstrapped owner email (`wtlmerch@gmail.com` with `email_verified == true`) or an existing `admins/{uid}` document.
4. `admins/{adminId}` cannot be written from client SDKs (`create, update, delete: if false`), preventing self-assigned privilege escalation.
5. Every write payload is strictly validated by standalone `isValid*` helpers enforcing required fields, `hasOnly(...)` key allowlists, type checks, string/array bounds, and server-time immutability on `createdAt`.

## The "Dirty Dozen" Payloads
1. **Setting Spoof**: Unauthenticated or non-admin user trying to mutate `settings/global`. -> `PERMISSION_DENIED`
2. **Email Spoof**: Auth token claiming admin email with `email_verified == false`. -> `PERMISSION_DENIED`
3. **Price Poisoning**: Admin trying to save a negative or non-numeric `price` on `products/{id}`. -> `PERMISSION_DENIED`
4. **Ghost Field Injection**: Adding `isAdmin: true` or arbitrary shadow fields to `products/{id}`, `settings/global`, `studio_gallery/{id}`, or `creators_club/{id}`. -> `PERMISSION_DENIED`
5. **ID Poisoning**: Creating or updating a document with a >128-char or non-alphanumeric ID. -> `PERMISSION_DENIED`
6. **Settings Deletion**: Trying to delete `settings/global` or `studio_gallery/config`. -> `PERMISSION_DENIED`
7. **Non-Admin Product Injection**: Non-admin authenticated user creating a product. -> `PERMISSION_DENIED`
8. **Color Format Bypass**: Setting an invalid non-hex string as `primaryColor`, `backgroundColor`, or `imageColor`. -> `PERMISSION_DENIED`
9. **Timestamp Forgery / Immutability Bypass**: Setting a backdated client `createdAt` on create or altering `createdAt` during product/post update. -> `PERMISSION_DENIED`
10. **Role Escalation**: Non-admin user trying to write a document into `/admins/{uid}`. -> `PERMISSION_DENIED`
11. **Unbounded Array / Payload Exhaustion**: Submitting >50 gallery items or >200KB string fields. -> `PERMISSION_DENIED`
12. **Creator Post Spoof**: Unauthenticated user creating or deleting `creators_club/{postId}` entries. -> `PERMISSION_DENIED`
