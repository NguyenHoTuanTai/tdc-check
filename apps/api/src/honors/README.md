# Shared honors domain

This folder is the shared import point for the honors feature (`./entities`). It exposes the D1/D2 design, file, student profile, and publication entities together with the review workflow entities integrated from the `10 mir` package.

The workspace's existing `honor_templates` and `honor_publications` tables remain canonical because the 10 mir package defines incompatible versions of those same tables. The additive `IntegrateHonorsFoundation1795200000000` migration adds the review workflow tables and extends `honor_files`; do not register or run the older `AddHonors1794000000000` migration alongside the workspace migrations.

Run the shared registry test with:

```sh
npm run -w apps/api test -- --runTestsByPath test/honor-foundation.spec.ts
```
