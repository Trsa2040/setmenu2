import { useEffect, useState } from "react";
import { getListCountriesQueryKey, useListCountries } from "@workspace/api-client-react";
import { countryFilterState } from "@/lib/country-visibility";

export function useVisitorCountryFilter() {
  const [selectedCountryId, setCountryId] = useState<number>();
  const [selectedCityId, setCityId] = useState<number>();
  const [open, setCountryOpen] = useState(false);
  const { data: countries } = useListCountries({
    request: { cache: "no-store" },
    query: { queryKey: getListCountriesQueryKey(), staleTime: 0, refetchOnMount: "always", refetchOnWindowFocus: true, refetchOnReconnect: "always", refetchInterval: 30_000 },
  });
  const state = countryFilterState(countries, selectedCountryId, selectedCityId);

  useEffect(() => {
    if (state.invalidCountry) {
      setCountryId(undefined);
      setCityId(undefined);
    }
    if (!state.showCountries || state.invalidCountry) setCountryOpen(false);
  }, [state.invalidCountry, state.showCountries]);

  return {
    ...state,
    setCountryId,
    setCityId,
    countryOpen: open && state.showCountries && !state.invalidCountry,
    setCountryOpen,
  };
}
