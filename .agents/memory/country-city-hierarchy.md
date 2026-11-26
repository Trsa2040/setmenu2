---
name: Country-city hierarchy
description: Records the default used when countries were introduced above existing city data.
---

Every city must belong to exactly one country. Existing cities were assigned to Saudi Arabia when the country relationship was introduced.

**Why:** The previous data model stored cities without countries, and the user delegated arranging the migration rather than identifying each legacy city manually.

**How to apply:** Require a country when creating or editing a city. Visitor country selection filters the available cities and establishments; changing country clears the selected city.

Production uses a staged constraint rollout: publish `country_id` as nullable, backfill unassigned legacy cities at application startup, verify production has no nulls, then enforce `NOT NULL` in a later publish.

**Why:** Adding a required column directly made the managed publish diff truncate the city table with `CASCADE`, risking deletion of dependent restaurant data.

**How to apply:** Do not restore the required database constraint until the production backfill has been confirmed. New city creation remains application-required throughout the transition.

Branch-authored English city names are optional overrides of the selected directory city's English name, not edits to the shared city directory.

**Why:** The user requested an editable English city field per branch. Editing the shared city would unexpectedly change other owners' locations.

**How to apply:** Preserve the city relationship, use the directory English name when the override is blank, and clear an old override when the owner selects a different city.

When no countries are visible, hide the entire visitor Countries control, including its label, icon, arrow, and dropdown. Country visibility is a non-destructive display setting.

**Why:** The user explicitly requested that the whole control disappear when countries are hidden and that existing records remain intact across all pages.

**How to apply:** Keep per-country Show/Hide under Super Admin control, remove empty visitor control wrappers rather than only their options, and never delete countries, cities, or venues to hide the selector.