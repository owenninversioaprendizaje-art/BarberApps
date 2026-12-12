# Proposed migration sequence

1. Preserve the Supabase version and its published commit.
2. Provision a separate non-production MariaDB/MySQL database.
3. Import the schema and sanitized operational seed from this package.
4. Define a replacement user/session model; do not copy Supabase password hashes.
5. Implement owner, admin and barber authorization.
6. Rebuild public catalog, availability and booking operations.
7. Rebuild staff bookings, inventory sales, payments and closures using transactions.
8. Rebuild reports and the two views.
9. Replace branding-image storage with the selected file service.
10. Add API integration tests and permission tests.
11. Point a separate frontend copy at the new backend.
12. Run parallel acceptance tests without changing the Supabase production version.
13. Migrate real operational data only after reconciliation and owner approval.
14. Cut over the customer domain with a documented rollback to the Supabase version.

