/**
 * Package ingredients are free text. Components are counted by splitting on:
 * Latin comma (,), Arabic comma (،), period (.), Arabic full stop (۔),
 * semicolon (;), Arabic semicolon (؛) and line breaks. Empty parts are ignored.
 * The backend applies the same rule on create, edit and activation.
 */
export const INGREDIENT_SEPARATORS = /[,،.۔;؛\r\n]+/;

export function splitIngredients(text: string | null | undefined): string[] {
  return (text ?? "").split(INGREDIENT_SEPARATORS).map((p) => p.trim()).filter(Boolean);
}

export function minIngredientsFor(kind: string | null | undefined): number {
  return kind === "cafe" ? 3 : 4;
}

export function ingredientsPlaceholder(kind: string | null | undefined, language: string): string {
  if (kind === "cafe") return "لاتيه. ماء. كعكه";
  return language === "en" ? "Rice, chicken, salad, drink" : "أرز، دجاج، سلطة، مشروب";
}

export function ingredientsPlaceholderEn(kind: string | null | undefined): string {
  return kind === "cafe" ? "Latte. Water. Cake" : "Rice, chicken, salad, drink";
}

export function ingredientsHint(kind: string | null | undefined, language: string): string {
  const min = minIngredientsFor(kind);
  return language === "en"
    ? `At least ${min} components. Separate with a comma, Arabic comma, period, semicolon, or a new line.`
    : `${min} مكونات على الأقل. افصل بينها بفاصلة (، أو ,) أو نقطة أو فاصلة منقوطة أو سطر جديد.`;
}
