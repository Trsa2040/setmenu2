type CountryVisibility = { id: number; isActive: boolean };

/** Do not let an unavailable country leave an invisible country/city filter behind. */
export function countryFilterState<T extends CountryVisibility>(
  countries: T[] | undefined,
  countryId: number | undefined,
  cityId: number | undefined,
) {
  const visibleCountries = (countries ?? []).filter((country) => country.isActive);
  const invalidCountry = countries !== undefined && countryId !== undefined
    && !visibleCountries.some((country) => country.id === countryId);
  return {
    visibleCountries,
    showCountries: visibleCountries.length > 0,
    countryId: invalidCountry ? undefined : countryId,
    cityId: invalidCountry ? undefined : cityId,
    invalidCountry,
  };
}
