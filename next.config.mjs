/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  // Embedded PostgreSQL is only loaded for local development (SAHWA_LOCAL_DB).
  serverExternalPackages: ['@electric-sql/pglite'],
  outputFileTracingIncludes: { '/api/studio': ['./studio/index.html'], '/**': ['./db/migrations/004-platform.sql', './db/migrations/005-owner-email-login.sql', './db/migrations/006-platform-simplification.sql', './db/migrations/007-team-workspace.sql', './db/migrations/008-hide-own-submissions.sql', './db/migrations/009-platform-improvements.sql', './db/migrations/010-relation-access.sql', './db/migrations/011-owner-preview.sql', './db/migrations/012-dynamic-forms.sql', './db/migrations/013-finance.sql', './db/migrations/014-media-issues.sql', './db/migrations/015-simple-finance.sql', './db/migrations/016-finance-try.sql', './db/migrations/017-achievements.sql', './db/migrations/018-committees.sql', './db/migrations/019-student-needs.sql', './db/migrations/020-review.sql', './db/migrations/021-super-admin-and-sections.sql', './db/migrations/022-sahwa-forms-v2.sql', './db/migrations/023-organizational-history.sql', './db/migrations/024-public-accounts.sql', './db/migrations/025-programs-ramadan-mvp.sql', './docs/guide/structure.md'] },
  async redirects() {
    return [{ source: '/contact', destination: '/social', permanent: true }];
  },
};
export default nextConfig;
