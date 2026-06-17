---
name: Set Menu registration flow
description: How the restaurant/cafe registration form and API are structured.
---

The registration form is at `/management/register` (file: `artifacts/set-menu/src/pages/register.tsx`).

## Key design decisions

- Single-page scrollable form (not multi-step wizard) with 6 sections: kind selector, venue data, contact/auth, visual identity, packages, terms + submit.
- Kind selector controls which meal types appear: restaurant → breakfast/lunch/dinner; cafe → breakfast/evening.
- Image uploads use `useUpload` from `@workspace/object-storage-web`. Each upload calls `uploadFile(file)` which returns `{ objectPath }`. The display URL is `/api/storage/objects${objectPath.replace(/^\/objects/, "")}`.
- Packages are keyed by meal type; at submit they are mapped to the `packages` array with `{ mealType, title, imageUrls, price, shortDescription }`.

**Why:** Form needs imageUrls (plural) per package for gallery, but DB stores only one `imageUrl` on `mealPackagesTable`; extra images go into `restaurantImagesTable` with imageType = `${mealType}_gallery`.

## API route behaviour (POST /api/restaurants)
1. Saves email, passwordHash (plain text for now — no auth system yet), commercialRegImageUrl.
2. Inserts venue images into `restaurantImagesTable` with `imageType = "venue"`.
3. Creates one row in `mealPackagesTable` per package (first imageUrl as `imageUrl`).
4. Extra package images → `restaurantImagesTable` with `imageType = "${mealType}_gallery"`.

## Success screen
Shows Arabic message "تم استلام طلبك المكتمل وهو قيد المراجعة" after successful POST.
