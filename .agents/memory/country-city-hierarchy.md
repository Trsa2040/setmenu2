---
name: Country-city hierarchy
description: Records the default used when countries were introduced above existing city data.
---

Every city must belong to exactly one country. Existing cities were assigned to Saudi Arabia when the country relationship was introduced.

**Why:** The previous data model stored cities without countries, and the user delegated arranging the migration rather than identifying each legacy city manually.

**How to apply:** Require a country when creating or editing a city. Visitor country selection filters the available cities and establishments; changing country clears the selected city.