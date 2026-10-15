---
name: RTL modal visual verification
description: Geometry-only browser assertions are insufficient for overflowing RTL administration pages.
---

Do not treat in-viewport dialog and button rectangles as proof that an RTL mobile modal is visually usable. Check the actual screenshot as well as geometry.

**Why:** On a 390px viewport, the agreement editor repeatedly measured fully inside the viewport while screenshots showed only a narrow right-hand strip. The HTML document remained wider than the viewport even after a body portal and scroll locking. The root cause was not established; do not claim those changes resolved the issue.

**How to apply:** For this class of defect, inspect horizontal overflow and the actual painted output. Preserve a clear distinction between successfully tested desktop approval behavior and unconfirmed mobile rendering. Avoid repeating the same portal/scroll-lock attempts without new diagnostic evidence.
