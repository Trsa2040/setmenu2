---
name: Visitor image presentation
description: User constraints when adding package and advertisement details to visitor images.
---

Keep the existing visitor image design when adding package or advertisement information and interactions.

**Why:** The user explicitly requested: «بدون تغير في تصميم الصور بس اضافه».

**How to apply:** Preserve existing photo dimensions, cropping, and visual treatment. A newly opened package viewer may show the full image without cropping; do not use that as a reason to redesign the original cards.

All visitor pages use the existing orange and white palette, including individual restaurant and cafe pages. Email remains a contact icon rather than a full address row.

**Why:** The user superseded the earlier monochrome venue-page request by selecting «واجهة الزوار فقط» and «البرتقالي الحالي مع الأبيض» for color consistency.

**How to apply:** Use the existing shared primary color for visitor actions and selected states, not route-specific monochrome overrides or a different cafe palette. Keep semantic success/error colors and original photos/logos. Put contact icons in the logo/name row. Do not restyle owner/admin dashboards.

Put descriptions and components inside the images for both advertisements and packages, without a separate strip underneath.

**Why:** The user clarified «الوصف يكون داخل الصوره بدون الشريط» and explicitly selected «الإعلانات والباقات».

**How to apply:** Add readable text over the existing photos, not a separate information bar. Long descriptions must remain readable without introducing a separate strip.

Tapping a package photo should enlarge it without opening or displaying the venue. Advertisement photos must remain static and must not open a zoom viewer.

**Why:** The user requested «عند الضغط على الصوره فقط كبر الصوره بدون عرض المنشاة», then specifically clarified «صورة الاعلان لايحتاج الى تكبير».

**How to apply:** Keep venue navigation separate from photo interaction. Preserve package zoom with its own details and same-category navigation. Do not add click-to-zoom or hover enlargement to advertisement images.

The enlarged image's size is approved; do not surround it with solid black top or bottom strips.

**Why:** The user requested «حذف الشريط الاسود في الاعلى وفي الاسفل والكتفاء بالصوره مع بياناتها وحجمها ممتاز».

**How to apply:** Preserve the full, uncropped contained-image dimensions and place its own details over the actual image area, without header/footer bars or a venue-information panel.

Group same-category packages behind one stacked card and make the text larger on enlargement.

**Why:** The user requested «باقات الفطور اجعلها خلف بعض وكذالك الغداء والعشاء»، «الخط يكبر عند تكبير الصوره»، and «كلمة 2 باقات بدون خلفية او شريط».

**How to apply:** On the Restaurants and Cafes listings, preserve the front photo's size, indicate additional packages behind it, and retain same-category browsing in the zoom viewer.

Give the package-count label a translucent black background.

**Why:** The user superseded the earlier bare-text preference by circling the count labels and requesting «اجعل لها شريط اسود شفاف. مثل ماهو موضح بالصوره».

**How to apply:** Keep the count badge at the top. A smooth bottom gradient behind package text is now explicitly requested; do not replace it with a solid information strip.

Inside an individual venue's Meals and Offers section, show every package in a category side by side, not stacked.

**Why:** The user clarified «الوجبات والعروض في صفحة المطعم لا تجعل الباقات متكدسه على بعض مثلا الفطور اجعل الباقات محاذيه».

**How to apply:** Keep the listing-page stacks unchanged. Within a venue, retain the existing card images and same-category zoom browsing while exposing each package as its own adjacent card.

Keep text on the small cards compact and neatly spaced; retain the larger text in the zoom viewer.

**Why:** When asked whether smaller text should affect the cards or the zoomed image too, the user explicitly chose «البطاقات الصغيرة فقط».

**How to apply:** Scope card typography adjustments separately from enlarged-image typography, without changing image dimensions or reducing the zoom viewer's text.

Compact cards show a combined ingredient/description summary limited to two lines with ellipsis; the expanded viewer retains the full text.

**Why:** The user requested cleaner compact-card density, a smooth readability gradient, and an uncropped expanded preview without faded outer framing.

**How to apply:** Do not restore scrolling text inside small cards. Keep full details accessible in the viewer, preserve language-aware navigation and price alignment, and allow a wider desktop grid on venue details.

Show only the authored package name as the small card's heading, and place the price below its details at the left of the image.

**Why:** The user requested «احذف كلمة فطور وغداء ونكتفي باسم الباقه ... والسعر اجعله تحت», then clarified «السعر يسار الصوره».

**How to apply:** Do not add a separate category-name heading on the photo or duplicate its package name. Retain category grouping and put the package price on its own final line inside the image, left-aligned in Arabic and right-aligned in English. Keep the description in a separate non-overlapping area above it.

**Why for language alignment:** The user subsequently requested changing the price side in the English page while fixing overlapping package descriptions and prices.

Do not show a photo's readability gradient over an empty image while it is still loading. Show a clear localized loading/error state without fading the whole page; retain the approved photo treatment after load.

**Why:** The user reported faded first-open visitor pages. Before/after browser evidence showed blank package photos under dark gradients that filled in later without any scrolling; no page-wide opacity overlay was present.

**How to apply:** Check image readiness, cached completion, failure and source changes rather than darkening/brightening entire pages or forcing scroll-based repaints. Preserve normal lazy loading and photo dimensions.
