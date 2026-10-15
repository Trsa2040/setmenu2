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
