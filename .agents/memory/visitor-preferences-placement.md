---
name: Visitor language and currency controls
description: User-specified scope for language and currency controls in visitor pages.
---

Show visitor language and currency selectors on both the Restaurants and Cafes listing pages, not on an individual venue page.

**Why:** The user explicitly clarified “في الصفحة الرئيسية للزوار فقط، دون صفحة المنشأة” after rejecting their placement on the venue cover, then requested “ايقونة اللغه والعملة غير موجوده في صفحة الكفيهات ارجو التعديل”.

**How to apply:** Include both listing pages on desktop and mobile, using the same placement without duplicating visible controls. Keep selectors off individual venue pages. This does not remove administrative or vendor dashboard language controls; selected visitor preferences still apply to venue content.

Do not display the scroll-triggered venue mini-header or enable cover-image enlargement (neither a zoom button nor a click-to-open lightbox).

**Why:** The user identified the mini-header in a marked screenshot and requested removal of enlargement as well. They corrected the implementation when removing only the visible zoom button left image-click enlargement working.

**How to apply:** Preserve carousel swiping and ordinary cover actions, but do not reintroduce the mini-header, zoom control or cover lightbox. This supersedes earlier requests for a venue-gallery lightbox.
