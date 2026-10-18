---
name: Vendor branch management
description: Full-page branch entry and owner-authored bilingual branch data requirements.
---

Adding a branch must use a standalone page, not a popup. Branch data editing must expose basics, contact/location, attachments and venue images together, without a blocking setup wizard when a logo is missing. Keep draft completeness and administrative approval checks; incomplete drafts may still be edited.

**Why:** The user requested a comfortable full-page workflow and explicitly rejected the add-branch modal and scattered branch-data entry.

**How to apply:** Route all new-branch entry points to the same page and open the created branch's data page immediately. Keep separate menu/package business tools without scattering the branch profile across them. Use “رقم التواصل” for vendor phone labels.

Arabic remains the original branch content. English name, description and cuisine/specialty are optional, owner-authored translations. Visitors see the selected language, falling back to Arabic when an English value is absent. Clearing a translation must not erase Arabic.

**Why:** The user wants to enter bilingual content ahead of time, not rely on automatic translation of branch text.

**How to apply:** Keep authored branch text outside the DOM vocabulary translator and preserve language-switch reload behavior. Treat English identity changes with the same review policy as Arabic identity changes.

Menu items expose Arabic and optional English names plus price only; do not reintroduce description or ingredient inputs or visitor menu details. Packages retain bilingual names, descriptions and ingredients. English is optional, and fallback is per field rather than per item. English cuisine choices should correspond one-to-one with the Arabic choices; retain existing custom values instead of silently erasing them.

**Why:** After requesting bilingual menu/package content, the user explicitly simplified menu items to name and price only, without requesting removal of package fields or deletion of historical data.

**How to apply:** Preserve historical menu details during name/price edits without displaying them. Cover creation, edits, explicit clearing, reloads and visitor display. Changing branches must not carry one branch's menu drafts into another branch's save.

New commercial-register and municipal-license attachments are PDF documents, while old image attachments remain available. Logos and venue/gallery photographs remain images. The prominent add-ad action must not become a mandatory approval checklist item or bypass its existing approval gate.

**Why:** The user requested official PDFs for both regulatory documents and a clearer advertising button, without requesting deletion of old files or changes to advertising eligibility.

**How to apply:** Keep document controls purpose-specific and review/download interfaces PDF-aware. Preserve existing references unless the owner explicitly replaces or removes them.

Venue and package images must retain their original proportions and complete contents. Show recommended dimensions and a 5 MB upload limit, but do not enforce recommendations by permanently cropping uploads. Clicking an existing image opens fullscreen preview; replacing a package image remains a separate action.

**Why:** The user reported distorted or overly zoomed photos and explicitly requested proportional display, upload guidance and fullscreen inspection on both web and mobile.

**How to apply:** Keep preview and replacement distinct, preserve uncropped image content during resizing, and apply proportional fitting consistently across management and visitor displays.
