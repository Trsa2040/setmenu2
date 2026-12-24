---
name: Vendor branch management
description: Full-page branch entry and owner-authored bilingual branch data requirements.
---

Adding a branch must open Branch Settings directly, not a popup or preliminary creation page. New and existing branches share the full settings form. Keep the page accessible for older incomplete branches, but enforce completeness when saving.

**Why:** The user requested a comfortable full-page workflow and explicitly rejected the add-branch modal and scattered branch-data entry.

**How to apply:** Do not create database drafts just by opening settings. Save complete settings in one operation. Keep separate menu/package business tools without scattering the branch profile across them. Use “رقم التواصل” for vendor phone labels.

Branch settings require English fields, contact/location/commercial details, and commercial-register and license PDFs. Do not show branch logo, agreement upload, or venue photos in new/edit branch settings, or require them to save. Preserve previously uploaded files and visitor images. Subscription activation requirements remain separate.

**Why:** The user subsequently requested “في إعدادات الفرع قسم الشعار والمرفققات النظامية اخذف شعار الفرع و احذف الاتفاقية واحذف صورالمكان”, superseding the earlier requirement for these three attachments.

**How to apply:** Keep the full editing page accessible without a logo, explain save failures, and enforce activation requirements on the server across owner and administrative activation paths, not only on the button.

Before an owner submits a branch for approval, require both a saved branch logo and at least three venue gallery images. Keep their upload controls outside the legal-documents section, show their completion state in the checklist, and link checklist items directly to the relevant controls.

**Why:** The user explicitly requested the photo and visual-identity checklist items, then confirmed venue photos are a submission prerequisite.

**How to apply:** Enforce both requirements in the approval API as well as the UI. Saving ordinary branch details remains possible without either image.

Keep “صور المكان” as a visible tab in the branch-management navigation for all branch statuses, not just as a link in the draft or rejection checklist. Explain that at least three photos are mandatory before approval submission and that the photos must show a large area of the venue.

**Why:** The user pointed to the navigation bar and reported that the checklist-only icon did not appear where expected.

Arabic remains the original branch content. English branch name, description, cuisine and city are mandatory owner-authored translations in settings. Existing legacy data may still fall back to Arabic for visitors, but saving must not clear mandatory translations.

**Why:** The user wants to enter bilingual content ahead of time, not rely on automatic translation of branch text.

**How to apply:** Keep authored branch text outside the DOM vocabulary translator and preserve language-switch reload behavior. Treat English identity changes with the same review policy as Arabic identity changes.

Menu items expose Arabic and optional English names plus price only; do not reintroduce description or ingredient inputs or visitor menu details. Packages expose bilingual names and ingredients, not description inputs; preserve historical descriptions during edits. Arabic package ingredients require at least 4 components for restaurants and 3 for cafes, separated by punctuation or newlines. Cafe placeholder is “لاتيه. ماء. كعكه”. Every owner package field (Arabic and English name and ingredients, price, image) is mandatory on create, edit and activation; pausing stays allowed, and visitor per-field fallback remains for older incomplete packages. Package name inputs stay empty inside (no meal-name placeholder, and auto-created package slots on new branches have no title), with a visible label per language. English cuisine choices correspond one-to-one with Arabic; preserve custom values.

**Why:** The user simplified menu items to name and price only, then removed description from the Add Package form and required package ingredients. They did not request deletion of historical content.

**How to apply:** Preserve historical menu details during name/price edits without displaying them. Cover creation, edits, explicit clearing, reloads and visitor display. Changing branches must not carry one branch's menu drafts into another branch's save.

Use “الباقات” / “Packages” and “إضافة باقة” / “Add Package”, without “التجمعات” or “بكيج”, including setup checklists. Billing and invoices must remain directly visible, without a collapse control; billing shortcuts may scroll to the section. Use “رقم التواصل” / “Contact Number” without WhatsApp in both forms and checklists. Menu rows must have an Arabic name and a price; never silently discard incomplete rows during a save.

**Why:** The user explicitly requested these labels, default visibility and required fields to simplify branch management and avoid missed entries.

**How to apply:** Validate before persistence and keep currency selection compact in both menus and packages. The user repeated that the currency icon remained too large: use a small standalone selector, not a full-width explanatory panel, and do not change visitor controls for this request.

Center the branch tab bar and currency selector in the menu/packages section. Keep both large, wide and readable rather than compact. Center the “Add Package” trigger itself above each group, not just the form it opens.

**Why:** The user initially clarified “يسار الصفحة حسب السهم”, but later requested that the highlighted tabs and currency selector be larger and “متوسطة الصفحة”. The later centered layout supersedes the earlier left-aligned selector placement.

The user later circled branch tabs and the currency selector and requested “تعديل في التصميم فقط. جعلها اكبر واعرض واوضح”, then asked to center them; these requests override earlier compact, left-aligned sizing without changing functionality.

**How to apply:** Keep physical left positioning in both interface languages and center the button independently of the category badge width.

New commercial-register and municipal-license attachments are PDF documents, while old image attachments remain available. Logos and venue/gallery photographs remain images. Both are approval prerequisites but are edited in their own sections, separate from legal documents. The prominent add-ad action must not become a mandatory approval checklist item or bypass its existing approval gate.

**Why:** The user requested official PDFs for both regulatory documents and a clearer advertising button, without requesting deletion of old files or changes to advertising eligibility.

**How to apply:** Keep document controls purpose-specific and review/download interfaces PDF-aware. Preserve existing references unless the owner explicitly replaces or removes them.

The visitor venue carousel should fill a fixed 16:9 frame without side letterboxing; cropping is acceptable in the carousel. Keep vendor upload previews uncropped. The user subsequently removed visitor cover enlargement; see visitor-preferences-placement.md.

**Why:** The user subsequently rejected large empty sides in the visitor gallery and explicitly requested object-cover with full-image lightbox viewing.

**How to apply:** Distinguish the visitor carousel from upload previews. Do not restore a cover lightbox based on the older gallery request.

Editable menu prices must display Western digits 0–9 in the Arabic interface as well.

**Why:** The user supplied a screenshot rejecting Arabic-Indic price digits. Native numeric inputs can localize their display even when the stored string uses Western digits and the direction is LTR.

**How to apply:** For strictly Western-digit price entry, use a text input with a decimal keyboard hint and normalize Arabic-Indic/Persian digits, including pasted values. Preserve numeric validation and existing saved amounts.

Do not reintroduce Location Type (independent / inside a hotel) as a branch input, visitor badge, filter or API field. Venue kind (restaurant / cafe) remains a separate supported field.

**Why:** The user explicitly requested complete removal of Location Type from the product.

**How to apply:** Keep forms, public displays and contracts free of this classification. The legacy database column was deliberately left inert, rather than destructively dropped while an older published server may still need it; remove physical remnants only after confirming deployment compatibility.
