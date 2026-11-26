type PublicPackageFields = {
  isActive: boolean;
  title: string;
  titleEn?: string | null;
  imageUrl: string;
  price: number;
};

/** Keep incomplete legacy slots editable by owners, but never publish them as offers. */
export function isPopulatedPublicPackage(pkg: PublicPackageFields): boolean {
  return pkg.isActive
    && Boolean(pkg.title.trim() || pkg.titleEn?.trim())
    && Boolean(pkg.imageUrl.trim())
    && Number.isFinite(pkg.price) && pkg.price > 0;
}
