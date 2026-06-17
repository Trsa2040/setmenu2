---
name: Admin table JSX fragments
description: How to render optional sub-rows in a table map without JSX errors.
---

## Rule
When a `.map()` returns multiple sibling `<TableRow>` elements (main row + conditional sub-row), wrap them in `<React.Fragment key={id}>` — NOT `<>`. Using `<>` inside a map with a conditional inner JSX element causes Babel to throw "Expected corresponding JSX closing tag" because the conditional `{cond && <TableRow>...}` makes the parser lose track of the empty fragment closing tag.

**Why:** Babel's JSX parser can't always reconcile `</>` closing with `<React.Fragment>` opening when there's complex conditional JSX between them.

**How to apply:** Import React and use `<React.Fragment key={...}>...</React.Fragment>` in any map that may return 2+ sibling elements.
