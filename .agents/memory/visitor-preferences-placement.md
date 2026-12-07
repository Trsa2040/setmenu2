---
name: Visitor language and currency controls
description: User-specified scope for language and currency controls in visitor pages.
---

Show visitor language and currency selectors on both the Restaurants (`/`) and Cafes (`/cafes`) listings, not on Favorites, Contact Us, or an individual venue page.

**Why:** The user asked to restore the previous header and mobile layout (floating controls on Restaurants and Cafes, desktop-only top header) while keeping the unified orange palette and crisp typography.

**How to apply:** Render the floating compact controls on mobile and the desktop header controls on `/` and `/cafes` only; keep Favorites, Contact Us, and venue details free of those controls, and preserve owner/admin controls.

The Super Admin controls currency-selector visibility and the visitor currency list independently of country-filter visibility. When the selector is hidden, visitor prices use SAR, overriding any previously saved visitor selection without rewriting stored price or invoice currencies.

**Why:** The user requested control over showing/hiding the visitor currency icon and adding currencies, then explicitly chose “اعتماد عملة المنصة SAR” for the hidden-icon state.

**How to apply:** Apply the visibility setting to shared desktop and mobile visitor controls. Preserve hidden currencies as conversion sources for historical prices; hiding a choice must not reinterpret existing amounts.

Do not display the scroll-triggered venue mini-header or enable cover-image enlargement (neither a zoom button nor a click-to-open lightbox).

**Why:** The user identified the mini-header in a marked screenshot and requested removal of enlargement as well. They corrected the implementation when removing only the visible zoom button left image-click enlargement working.

**How to apply:** Preserve carousel swiping and ordinary cover actions, but do not reintroduce the mini-header, zoom control or cover lightbox. This supersedes earlier requests for a venue-gallery lightbox.
