---
name: Vendor branch management
description: Full-page branch entry and owner-authored bilingual branch data requirements.
---

Adding a branch must use a standalone page, not a popup. Branch data editing must expose basics, contact/location, attachments and venue images together, without a blocking setup wizard when a logo is missing. Keep draft completeness and administrative approval checks; incomplete drafts may still be edited.

**Why:** The user requested a comfortable full-page workflow and explicitly rejected the add-branch modal and scattered branch-data entry.

**How to apply:** Route all new-branch entry points to the same page and open the created branch's data page immediately. Keep separate menu/package business tools without scattering the branch profile across them. Use “رقم التواصل” for vendor phone labels.

Draft creation may remain incomplete, but saving the branch profile requires a logo. Any subsequent subscription activation requires a logo and both commercial-register and municipal-license PDFs; legacy image documents remain readable but do not satisfy activation requirements.

**Why:** The user explicitly made the logo mandatory on profile save and all three attachments mandatory before activation.

**How to apply:** Keep the full editing page accessible without a logo, explain save failures, and enforce activation requirements on the server across owner and administrative activation paths, not only on the button.

Arabic remains the original branch content. English name, description and cuisine/specialty are optional, owner-authored translations. Visitors see the selected language, falling back to Arabic when an English value is absent. Clearing a translation must not erase Arabic.

**Why:** The user wants to enter bilingual content ahead of time, not rely on automatic translation of branch text.

**How to apply:** Keep authored branch text outside the DOM vocabulary translator and preserve language-switch reload behavior. Treat English identity changes with the same review policy as Arabic identity changes.

Menu items expose Arabic and optional English names plus price only; do not reintroduce description or ingredient inputs or visitor menu details. Packages expose bilingual names and ingredients, not description inputs; preserve historical descriptions during edits. Arabic package ingredients are mandatory. English is optional, and fallback is per field rather than per item. English cuisine choices should correspond one-to-one with the Arabic choices; retain existing custom values instead of silently erasing them.

**Why:** The user simplified menu items to name and price only, then removed description from the Add Package form and required package ingredients. They did not request deletion of historical content.

**How to apply:** Preserve historical menu details during name/price edits without displaying them. Cover creation, edits, explicit clearing, reloads and visitor display. Changing branches must not carry one branch's menu drafts into another branch's save.

Use “الباقات” / “Packages” and “إضافة باقة” / “Add Package”, without “التجمعات” or “بكيج”, including setup checklists. Billing and invoices must remain directly visible, without a collapse control; billing shortcuts may scroll to the section. Use “رقم التواصل” / “Contact Number” without WhatsApp in both forms and checklists. Menu rows must have an Arabic name and a price; never silently discard incomplete rows during a save.

**Why:** The user explicitly requested these labels, default visibility and required fields to simplify branch management and avoid missed entries.

**How to apply:** Validate before persistence and keep currency selection compact in both menus and packages. The user repeated that the currency icon remained too large: use a small standalone selector, not a full-width explanatory panel, and do not change visitor controls for this request.

Place the compact currency selector on the physical left of the menu/packages section. Center the “Add Package” trigger itself above each group, not just the form it opens.

**Why:** The user clarified “يسار الصفحة حسب السهم” after an earlier request for the right side and explicitly pointed out that the add button was not centered.

**How to apply:** Keep physical left positioning in both interface languages and center the button independently of the category badge width.

New commercial-register and municipal-license attachments are PDF documents, while old image attachments remain available. Logos and venue/gallery photographs remain images. The prominent add-ad action must not become a mandatory approval checklist item or bypass its existing approval gate.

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
