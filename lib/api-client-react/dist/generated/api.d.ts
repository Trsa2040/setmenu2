import type { QueryKey, UseMutationOptions, UseMutationResult, UseQueryOptions, UseQueryResult } from "@tanstack/react-query";
import type { Ad, AdInvoiceWithDetails, AdWithRestaurant, AdminAccount, AdminAuditLogEntry, AdminCreateRestaurantBody, AdminLoginRequest, AdminOverview, AdminOwnerAccountDetail, AdminOwnerAccountSummary, AdminRestaurantFull, AdminRestaurantStatus, AdminSessionInfo, AdminUpdateRestaurantProfileBody, Agreement, AnalyticsSummary, ApiError, ArchivedRestaurantItem, BranchMessage, BranchSummary, ChangeAdminPasswordRequest, ChangeOwnerPasswordRequest, City, ClearRestaurantReapproval200, CompanySettings, Country, CreateAdInvoiceRequest, CreateAdRequest, CreateAdminAgreementRequest, CreateAdminOwnerAccountRequest, CreateAdminStaffRequest, CreateBranchRequest, CreateCityRequest, CreateCountryRequest, CreateMealPackageRequest, CreateOwnerAdRequest, CreateRestaurantRequest, CreateSubscriptionInvoiceRequest, DeleteAd200, DeleteAdminCity200, DeleteCity200, DeleteOwnerAd200, DeleteOwnerBranch200, DeleteRestaurantParams, ExportAdminInvoicesParams, ExportAdminRestaurantsParams, GetAdminAnalytics200, GetAdminAnalyticsParams, GetAdminAuditLogParams, GetAdminMonthlyStatistics200, GetAdminMonthlyStatisticsParams, GetAdminOverviewParams, GetArchivedRestaurantsParams, GetBranchDailyAnalytics200Item, GetBranchDailyAnalyticsParams, GetOwnerBranchAnalyticsParams, GetOwnerOverview200, HealthStatus, ListAdInvoicesParams, ListAdminAdsParams, ListAdminAgreementsParams, ListAdminCitiesParams, ListAdminInboxParams, ListAdminMessagesParams, ListAdminOwnerAccountsParams, ListAdminRestaurantsParams, ListAdminStaffParams, ListAdminVisitorReportsParams, ListAdsParams, ListMenuItemsParams, ListOwnerAdsParams, ListOwnerBranchAdsParams, ListOwnerBranchMenuItemsParams, ListOwnerInvoicesParams, ListOwnerMessagesParams, ListRestaurantCities200Item, ListRestaurantsParams, ListSubscriptionInvoicesParams, MarkAllInboxRead200, MarkAllMessagesRead200, MarkAllMessagesReadParams, MealPackage, MenuItem, OkResponse, OwnerAdItem, OwnerBranchAnalytics, OwnerBranchDetail, OwnerEmailVerificationInput, OwnerEmailVerificationResendInput, OwnerEmailVerificationStatus, OwnerInvoiceItem, OwnerProfile, OwnerRegistrationPendingResponse, OwnerToAdminMessage, RateRestaurantRequest, RatingResult, RecordEventRequest, RecordRestaurantEvent200, RegisterOwnerAccountRequest, RegistrationAgreement, ReplaceImagesRequest, ReplaceMenuItemsRequest, ResetOwnerPasswordRequest, RestaurantCard, RestaurantDetail, SendMessageRequest, SubscriptionInvoiceWithDetails, UpdateAdInvoiceRequest, UpdateAdRequest, UpdateAdminAgreementRequest, UpdateAdminCompanySettingsRequest, UpdateAdminOwnerAccountRequest, UpdateAdminStaffRequest, UpdateApprovalRequest, UpdateCityRequest, UpdateCountryRequest, UpdateMealPackageRequest, UpdateOwnBranchSubscriptionRequest, UpdateOwnerAdBody, UpdateOwnerBranchProfileRequest, UpdateOwnerProfileRequest, UpdateRestaurantAdminNotes200, UpdateRestaurantAdminNotesBody, UpdateRestaurantProfileRequest, UpdateSubscriptionInvoiceRequest, UpdateSubscriptionRequest, UploadValidatedImage201, VisitorCurrencyOptionsResponse, VisitorFavoriteResponse, VisitorFavoritesResponse, VisitorOtpRequest, VisitorOtpResponse, VisitorOtpVerifyRequest, VisitorReport, VisitorReportInput, VisitorReportUpdate, VisitorSession } from "./api.schemas";
import { customFetch } from "../custom-fetch";
import type { ErrorType, BodyType } from "../custom-fetch";
type AwaitedInput<T> = PromiseLike<T> | T;
type Awaited<O> = O extends AwaitedInput<infer T> ? T : never;
type SecondParameter<T extends (...args: never) => unknown> = Parameters<T>[1];
/**
 * @summary Health check
 */
export declare const getHealthCheckUrl: () => string;
export declare const healthCheck: (options?: RequestInit) => Promise<HealthStatus>;
export declare const getHealthCheckQueryKey: () => readonly ["/api/healthz"];
export declare const getHealthCheckQueryOptions: <TData = Awaited<ReturnType<typeof healthCheck>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof healthCheck>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof healthCheck>>, TError, TData> & {
    queryKey: QueryKey;
};
export type HealthCheckQueryResult = NonNullable<Awaited<ReturnType<typeof healthCheck>>>;
export type HealthCheckQueryError = ErrorType<unknown>;
/**
 * @summary Health check
 */
export declare function useHealthCheck<TData = Awaited<ReturnType<typeof healthCheck>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof healthCheck>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
/**
 * @summary List all cities (admin, includes inactive) with optional pagination and search
 */
export declare const getListAdminCitiesUrl: (params?: ListAdminCitiesParams) => string;
export declare const listAdminCities: (params?: ListAdminCitiesParams, options?: RequestInit) => Promise<City[]>;
export declare const getListAdminCitiesQueryKey: (params?: ListAdminCitiesParams) => readonly ["/api/admin/cities", ...ListAdminCitiesParams[]];
export declare const getListAdminCitiesQueryOptions: <TData = Awaited<ReturnType<typeof listAdminCities>>, TError = ErrorType<unknown>>(params?: ListAdminCitiesParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listAdminCities>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listAdminCities>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListAdminCitiesQueryResult = NonNullable<Awaited<ReturnType<typeof listAdminCities>>>;
export type ListAdminCitiesQueryError = ErrorType<unknown>;
/**
 * @summary List all cities (admin, includes inactive) with optional pagination and search
 */
export declare function useListAdminCities<TData = Awaited<ReturnType<typeof listAdminCities>>, TError = ErrorType<unknown>>(params?: ListAdminCitiesParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listAdminCities>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
/**
 * @summary Create a city (super_admin only)
 */
export declare const getCreateAdminCityUrl: () => string;
export declare const createAdminCity: (createCityRequest: CreateCityRequest, options?: RequestInit) => Promise<City>;
export declare const getCreateAdminCityMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createAdminCity>>, TError, {
        data: BodyType<CreateCityRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof createAdminCity>>, TError, {
    data: BodyType<CreateCityRequest>;
}, TContext>;
export type CreateAdminCityMutationResult = NonNullable<Awaited<ReturnType<typeof createAdminCity>>>;
export type CreateAdminCityMutationBody = BodyType<CreateCityRequest>;
export type CreateAdminCityMutationError = ErrorType<unknown>;
/**
 * @summary Create a city (super_admin only)
 */
export declare const useCreateAdminCity: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createAdminCity>>, TError, {
        data: BodyType<CreateCityRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof createAdminCity>>, TError, {
    data: BodyType<CreateCityRequest>;
}, TContext>;
/**
 * @summary Update a city (super_admin only)
 */
export declare const getUpdateAdminCityUrl: (cityId: number) => string;
export declare const updateAdminCity: (cityId: number, updateCityRequest: UpdateCityRequest, options?: RequestInit) => Promise<City>;
export declare const getUpdateAdminCityMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateAdminCity>>, TError, {
        cityId: number;
        data: BodyType<UpdateCityRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof updateAdminCity>>, TError, {
    cityId: number;
    data: BodyType<UpdateCityRequest>;
}, TContext>;
export type UpdateAdminCityMutationResult = NonNullable<Awaited<ReturnType<typeof updateAdminCity>>>;
export type UpdateAdminCityMutationBody = BodyType<UpdateCityRequest>;
export type UpdateAdminCityMutationError = ErrorType<unknown>;
/**
 * @summary Update a city (super_admin only)
 */
export declare const useUpdateAdminCity: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateAdminCity>>, TError, {
        cityId: number;
        data: BodyType<UpdateCityRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof updateAdminCity>>, TError, {
    cityId: number;
    data: BodyType<UpdateCityRequest>;
}, TContext>;
/**
 * @summary Delete a city (super_admin only)
 */
export declare const getDeleteAdminCityUrl: (cityId: number) => string;
export declare const deleteAdminCity: (cityId: number, options?: RequestInit) => Promise<DeleteAdminCity200>;
export declare const getDeleteAdminCityMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof deleteAdminCity>>, TError, {
        cityId: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof deleteAdminCity>>, TError, {
    cityId: number;
}, TContext>;
export type DeleteAdminCityMutationResult = NonNullable<Awaited<ReturnType<typeof deleteAdminCity>>>;
export type DeleteAdminCityMutationError = ErrorType<unknown>;
/**
 * @summary Delete a city (super_admin only)
 */
export declare const useDeleteAdminCity: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof deleteAdminCity>>, TError, {
        cityId: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof deleteAdminCity>>, TError, {
    cityId: number;
}, TContext>;
/**
 * @summary List countries
 */
export declare const getListCountriesUrl: () => string;
export declare const listCountries: (options?: RequestInit) => Promise<Country[]>;
export declare const getListCountriesQueryKey: () => readonly ["/api/countries"];
export declare const getListCountriesQueryOptions: <TData = Awaited<ReturnType<typeof listCountries>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listCountries>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listCountries>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListCountriesQueryResult = NonNullable<Awaited<ReturnType<typeof listCountries>>>;
export type ListCountriesQueryError = ErrorType<unknown>;
/**
 * @summary List countries
 */
export declare function useListCountries<TData = Awaited<ReturnType<typeof listCountries>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listCountries>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
/**
 * @summary Create a country (super_admin only)
 */
export declare const getCreateCountryUrl: () => string;
export declare const createCountry: (createCountryRequest: CreateCountryRequest, options?: RequestInit) => Promise<Country>;
export declare const getCreateCountryMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createCountry>>, TError, {
        data: BodyType<CreateCountryRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof createCountry>>, TError, {
    data: BodyType<CreateCountryRequest>;
}, TContext>;
export type CreateCountryMutationResult = NonNullable<Awaited<ReturnType<typeof createCountry>>>;
export type CreateCountryMutationBody = BodyType<CreateCountryRequest>;
export type CreateCountryMutationError = ErrorType<unknown>;
/**
 * @summary Create a country (super_admin only)
 */
export declare const useCreateCountry: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createCountry>>, TError, {
        data: BodyType<CreateCountryRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof createCountry>>, TError, {
    data: BodyType<CreateCountryRequest>;
}, TContext>;
/**
 * @summary Update a country (super_admin only)
 */
export declare const getUpdateCountryUrl: (countryId: number) => string;
export declare const updateCountry: (countryId: number, updateCountryRequest: UpdateCountryRequest, options?: RequestInit) => Promise<Country>;
export declare const getUpdateCountryMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateCountry>>, TError, {
        countryId: number;
        data: BodyType<UpdateCountryRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof updateCountry>>, TError, {
    countryId: number;
    data: BodyType<UpdateCountryRequest>;
}, TContext>;
export type UpdateCountryMutationResult = NonNullable<Awaited<ReturnType<typeof updateCountry>>>;
export type UpdateCountryMutationBody = BodyType<UpdateCountryRequest>;
export type UpdateCountryMutationError = ErrorType<unknown>;
/**
 * @summary Update a country (super_admin only)
 */
export declare const useUpdateCountry: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateCountry>>, TError, {
        countryId: number;
        data: BodyType<UpdateCountryRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof updateCountry>>, TError, {
    countryId: number;
    data: BodyType<UpdateCountryRequest>;
}, TContext>;
/**
 * @summary Delete a country (super_admin only)
 */
export declare const getDeleteCountryUrl: (countryId: number) => string;
export declare const deleteCountry: (countryId: number, options?: RequestInit) => Promise<OkResponse>;
export declare const getDeleteCountryMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof deleteCountry>>, TError, {
        countryId: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof deleteCountry>>, TError, {
    countryId: number;
}, TContext>;
export type DeleteCountryMutationResult = NonNullable<Awaited<ReturnType<typeof deleteCountry>>>;
export type DeleteCountryMutationError = ErrorType<unknown>;
/**
 * @summary Delete a country (super_admin only)
 */
export declare const useDeleteCountry: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof deleteCountry>>, TError, {
        countryId: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof deleteCountry>>, TError, {
    countryId: number;
}, TContext>;
/**
 * @summary List active cities
 */
export declare const getListCitiesUrl: () => string;
export declare const listCities: (options?: RequestInit) => Promise<City[]>;
export declare const getListCitiesQueryKey: () => readonly ["/api/cities"];
export declare const getListCitiesQueryOptions: <TData = Awaited<ReturnType<typeof listCities>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listCities>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listCities>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListCitiesQueryResult = NonNullable<Awaited<ReturnType<typeof listCities>>>;
export type ListCitiesQueryError = ErrorType<unknown>;
/**
 * @summary List active cities
 */
export declare function useListCities<TData = Awaited<ReturnType<typeof listCities>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listCities>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
/**
 * @summary List visitor currencies and detect the connection country
 */
export declare const getGetVisitorCurrencyOptionsUrl: () => string;
export declare const getVisitorCurrencyOptions: (options?: RequestInit) => Promise<VisitorCurrencyOptionsResponse>;
export declare const getGetVisitorCurrencyOptionsQueryKey: () => readonly ["/api/visitor/currency-options"];
export declare const getGetVisitorCurrencyOptionsQueryOptions: <TData = Awaited<ReturnType<typeof getVisitorCurrencyOptions>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getVisitorCurrencyOptions>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getVisitorCurrencyOptions>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetVisitorCurrencyOptionsQueryResult = NonNullable<Awaited<ReturnType<typeof getVisitorCurrencyOptions>>>;
export type GetVisitorCurrencyOptionsQueryError = ErrorType<unknown>;
/**
 * @summary List visitor currencies and detect the connection country
 */
export declare function useGetVisitorCurrencyOptions<TData = Awaited<ReturnType<typeof getVisitorCurrencyOptions>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getVisitorCurrencyOptions>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
/**
 * @summary Create a city
 */
export declare const getCreateCityUrl: () => string;
export declare const createCity: (createCityRequest: CreateCityRequest, options?: RequestInit) => Promise<City>;
export declare const getCreateCityMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createCity>>, TError, {
        data: BodyType<CreateCityRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof createCity>>, TError, {
    data: BodyType<CreateCityRequest>;
}, TContext>;
export type CreateCityMutationResult = NonNullable<Awaited<ReturnType<typeof createCity>>>;
export type CreateCityMutationBody = BodyType<CreateCityRequest>;
export type CreateCityMutationError = ErrorType<unknown>;
/**
 * @summary Create a city
 */
export declare const useCreateCity: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createCity>>, TError, {
        data: BodyType<CreateCityRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof createCity>>, TError, {
    data: BodyType<CreateCityRequest>;
}, TContext>;
/**
 * @summary Update a city (super_admin only)
 */
export declare const getUpdateCityUrl: (cityId: number) => string;
export declare const updateCity: (cityId: number, updateCityRequest: UpdateCityRequest, options?: RequestInit) => Promise<City>;
export declare const getUpdateCityMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateCity>>, TError, {
        cityId: number;
        data: BodyType<UpdateCityRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof updateCity>>, TError, {
    cityId: number;
    data: BodyType<UpdateCityRequest>;
}, TContext>;
export type UpdateCityMutationResult = NonNullable<Awaited<ReturnType<typeof updateCity>>>;
export type UpdateCityMutationBody = BodyType<UpdateCityRequest>;
export type UpdateCityMutationError = ErrorType<unknown>;
/**
 * @summary Update a city (super_admin only)
 */
export declare const useUpdateCity: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateCity>>, TError, {
        cityId: number;
        data: BodyType<UpdateCityRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof updateCity>>, TError, {
    cityId: number;
    data: BodyType<UpdateCityRequest>;
}, TContext>;
/**
 * @summary Delete a city (super_admin only)
 */
export declare const getDeleteCityUrl: (cityId: number) => string;
export declare const deleteCity: (cityId: number, options?: RequestInit) => Promise<DeleteCity200>;
export declare const getDeleteCityMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof deleteCity>>, TError, {
        cityId: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof deleteCity>>, TError, {
    cityId: number;
}, TContext>;
export type DeleteCityMutationResult = NonNullable<Awaited<ReturnType<typeof deleteCity>>>;
export type DeleteCityMutationError = ErrorType<unknown>;
/**
 * @summary Delete a city (super_admin only)
 */
export declare const useDeleteCity: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof deleteCity>>, TError, {
        cityId: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof deleteCity>>, TError, {
    cityId: number;
}, TContext>;
/**
 * @summary List cities that have at least one active/approved restaurant
 */
export declare const getListRestaurantCitiesUrl: () => string;
export declare const listRestaurantCities: (options?: RequestInit) => Promise<ListRestaurantCities200Item[]>;
export declare const getListRestaurantCitiesQueryKey: () => readonly ["/api/restaurants/cities"];
export declare const getListRestaurantCitiesQueryOptions: <TData = Awaited<ReturnType<typeof listRestaurantCities>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listRestaurantCities>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listRestaurantCities>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListRestaurantCitiesQueryResult = NonNullable<Awaited<ReturnType<typeof listRestaurantCities>>>;
export type ListRestaurantCitiesQueryError = ErrorType<unknown>;
/**
 * @summary List cities that have at least one active/approved restaurant
 */
export declare function useListRestaurantCities<TData = Awaited<ReturnType<typeof listRestaurantCities>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listRestaurantCities>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
/**
 * @summary Register a new restaurant or cafe
 */
export declare const getCreateRestaurantUrl: () => string;
export declare const createRestaurant: (createRestaurantRequest: CreateRestaurantRequest, options?: RequestInit) => Promise<RestaurantDetail>;
export declare const getCreateRestaurantMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createRestaurant>>, TError, {
        data: BodyType<CreateRestaurantRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof createRestaurant>>, TError, {
    data: BodyType<CreateRestaurantRequest>;
}, TContext>;
export type CreateRestaurantMutationResult = NonNullable<Awaited<ReturnType<typeof createRestaurant>>>;
export type CreateRestaurantMutationBody = BodyType<CreateRestaurantRequest>;
export type CreateRestaurantMutationError = ErrorType<unknown>;
/**
 * @summary Register a new restaurant or cafe
 */
export declare const useCreateRestaurant: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createRestaurant>>, TError, {
        data: BodyType<CreateRestaurantRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof createRestaurant>>, TError, {
    data: BodyType<CreateRestaurantRequest>;
}, TContext>;
/**
 * @summary List public restaurants
 */
export declare const getListRestaurantsUrl: (params?: ListRestaurantsParams) => string;
export declare const listRestaurants: (params?: ListRestaurantsParams, options?: RequestInit) => Promise<RestaurantCard[]>;
export declare const getListRestaurantsQueryKey: (params?: ListRestaurantsParams) => readonly ["/api/restaurants", ...ListRestaurantsParams[]];
export declare const getListRestaurantsQueryOptions: <TData = Awaited<ReturnType<typeof listRestaurants>>, TError = ErrorType<unknown>>(params?: ListRestaurantsParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listRestaurants>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listRestaurants>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListRestaurantsQueryResult = NonNullable<Awaited<ReturnType<typeof listRestaurants>>>;
export type ListRestaurantsQueryError = ErrorType<unknown>;
/**
 * @summary List public restaurants
 */
export declare function useListRestaurants<TData = Awaited<ReturnType<typeof listRestaurants>>, TError = ErrorType<unknown>>(params?: ListRestaurantsParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listRestaurants>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
/**
 * @summary Get restaurant detail
 */
export declare const getGetRestaurantUrl: (restaurantId: number) => string;
export declare const getRestaurant: (restaurantId: number, options?: RequestInit) => Promise<RestaurantDetail>;
export declare const getGetRestaurantQueryKey: (restaurantId: number) => readonly [`/api/restaurants/${number}`];
export declare const getGetRestaurantQueryOptions: <TData = Awaited<ReturnType<typeof getRestaurant>>, TError = ErrorType<unknown>>(restaurantId: number, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getRestaurant>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getRestaurant>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetRestaurantQueryResult = NonNullable<Awaited<ReturnType<typeof getRestaurant>>>;
export type GetRestaurantQueryError = ErrorType<unknown>;
/**
 * @summary Get restaurant detail
 */
export declare function useGetRestaurant<TData = Awaited<ReturnType<typeof getRestaurant>>, TError = ErrorType<unknown>>(restaurantId: number, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getRestaurant>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
/**
 * @summary Update owner profile fields
 */
export declare const getUpdateRestaurantProfileUrl: (restaurantId: number) => string;
export declare const updateRestaurantProfile: (restaurantId: number, updateRestaurantProfileRequest: UpdateRestaurantProfileRequest, options?: RequestInit) => Promise<RestaurantDetail>;
export declare const getUpdateRestaurantProfileMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateRestaurantProfile>>, TError, {
        restaurantId: number;
        data: BodyType<UpdateRestaurantProfileRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof updateRestaurantProfile>>, TError, {
    restaurantId: number;
    data: BodyType<UpdateRestaurantProfileRequest>;
}, TContext>;
export type UpdateRestaurantProfileMutationResult = NonNullable<Awaited<ReturnType<typeof updateRestaurantProfile>>>;
export type UpdateRestaurantProfileMutationBody = BodyType<UpdateRestaurantProfileRequest>;
export type UpdateRestaurantProfileMutationError = ErrorType<unknown>;
/**
 * @summary Update owner profile fields
 */
export declare const useUpdateRestaurantProfile: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateRestaurantProfile>>, TError, {
        restaurantId: number;
        data: BodyType<UpdateRestaurantProfileRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof updateRestaurantProfile>>, TError, {
    restaurantId: number;
    data: BodyType<UpdateRestaurantProfileRequest>;
}, TContext>;
/**
 * @summary Replace venue gallery images
 */
export declare const getReplaceRestaurantGalleryUrl: (restaurantId: number) => string;
export declare const replaceRestaurantGallery: (restaurantId: number, replaceImagesRequest: ReplaceImagesRequest, options?: RequestInit) => Promise<RestaurantDetail>;
export declare const getReplaceRestaurantGalleryMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof replaceRestaurantGallery>>, TError, {
        restaurantId: number;
        data: BodyType<ReplaceImagesRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof replaceRestaurantGallery>>, TError, {
    restaurantId: number;
    data: BodyType<ReplaceImagesRequest>;
}, TContext>;
export type ReplaceRestaurantGalleryMutationResult = NonNullable<Awaited<ReturnType<typeof replaceRestaurantGallery>>>;
export type ReplaceRestaurantGalleryMutationBody = BodyType<ReplaceImagesRequest>;
export type ReplaceRestaurantGalleryMutationError = ErrorType<unknown>;
/**
 * @summary Replace venue gallery images
 */
export declare const useReplaceRestaurantGallery: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof replaceRestaurantGallery>>, TError, {
        restaurantId: number;
        data: BodyType<ReplaceImagesRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof replaceRestaurantGallery>>, TError, {
    restaurantId: number;
    data: BodyType<ReplaceImagesRequest>;
}, TContext>;
/**
 * @summary Replace full menu images
 */
export declare const getReplaceMenuGalleryUrl: (restaurantId: number) => string;
export declare const replaceMenuGallery: (restaurantId: number, replaceImagesRequest: ReplaceImagesRequest, options?: RequestInit) => Promise<RestaurantDetail>;
export declare const getReplaceMenuGalleryMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof replaceMenuGallery>>, TError, {
        restaurantId: number;
        data: BodyType<ReplaceImagesRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof replaceMenuGallery>>, TError, {
    restaurantId: number;
    data: BodyType<ReplaceImagesRequest>;
}, TContext>;
export type ReplaceMenuGalleryMutationResult = NonNullable<Awaited<ReturnType<typeof replaceMenuGallery>>>;
export type ReplaceMenuGalleryMutationBody = BodyType<ReplaceImagesRequest>;
export type ReplaceMenuGalleryMutationError = ErrorType<unknown>;
/**
 * @summary Replace full menu images
 */
export declare const useReplaceMenuGallery: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof replaceMenuGallery>>, TError, {
        restaurantId: number;
        data: BodyType<ReplaceImagesRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof replaceMenuGallery>>, TError, {
    restaurantId: number;
    data: BodyType<ReplaceImagesRequest>;
}, TContext>;
/**
 * @summary Daily analytics for a branch (owner or admin, last 30 days default)
 */
export declare const getGetBranchDailyAnalyticsUrl: (restaurantId: number, params?: GetBranchDailyAnalyticsParams) => string;
export declare const getBranchDailyAnalytics: (restaurantId: number, params?: GetBranchDailyAnalyticsParams, options?: RequestInit) => Promise<GetBranchDailyAnalytics200Item[]>;
export declare const getGetBranchDailyAnalyticsQueryKey: (restaurantId: number, params?: GetBranchDailyAnalyticsParams) => readonly [`/api/restaurants/${number}/daily-analytics`, ...GetBranchDailyAnalyticsParams[]];
export declare const getGetBranchDailyAnalyticsQueryOptions: <TData = Awaited<ReturnType<typeof getBranchDailyAnalytics>>, TError = ErrorType<void>>(restaurantId: number, params?: GetBranchDailyAnalyticsParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getBranchDailyAnalytics>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getBranchDailyAnalytics>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetBranchDailyAnalyticsQueryResult = NonNullable<Awaited<ReturnType<typeof getBranchDailyAnalytics>>>;
export type GetBranchDailyAnalyticsQueryError = ErrorType<void>;
/**
 * @summary Daily analytics for a branch (owner or admin, last 30 days default)
 */
export declare function useGetBranchDailyAnalytics<TData = Awaited<ReturnType<typeof getBranchDailyAnalytics>>, TError = ErrorType<void>>(restaurantId: number, params?: GetBranchDailyAnalyticsParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getBranchDailyAnalytics>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
/**
 * @summary Get menu items for a restaurant (public for active restaurants; owner-accessible for own branches)
 */
export declare const getListMenuItemsUrl: (restaurantId: number, params?: ListMenuItemsParams) => string;
export declare const listMenuItems: (restaurantId: number, params?: ListMenuItemsParams, options?: RequestInit) => Promise<MenuItem[]>;
export declare const getListMenuItemsQueryKey: (restaurantId: number, params?: ListMenuItemsParams) => readonly [`/api/restaurants/${number}/menu-items`, ...ListMenuItemsParams[]];
export declare const getListMenuItemsQueryOptions: <TData = Awaited<ReturnType<typeof listMenuItems>>, TError = ErrorType<void>>(restaurantId: number, params?: ListMenuItemsParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listMenuItems>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listMenuItems>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListMenuItemsQueryResult = NonNullable<Awaited<ReturnType<typeof listMenuItems>>>;
export type ListMenuItemsQueryError = ErrorType<void>;
/**
 * @summary Get menu items for a restaurant (public for active restaurants; owner-accessible for own branches)
 */
export declare function useListMenuItems<TData = Awaited<ReturnType<typeof listMenuItems>>, TError = ErrorType<void>>(restaurantId: number, params?: ListMenuItemsParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listMenuItems>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
/**
 * @summary Replace all menu items for a restaurant
 */
export declare const getReplaceMenuItemsUrl: (restaurantId: number) => string;
export declare const replaceMenuItems: (restaurantId: number, replaceMenuItemsRequest: ReplaceMenuItemsRequest, options?: RequestInit) => Promise<RestaurantDetail>;
export declare const getReplaceMenuItemsMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof replaceMenuItems>>, TError, {
        restaurantId: number;
        data: BodyType<ReplaceMenuItemsRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof replaceMenuItems>>, TError, {
    restaurantId: number;
    data: BodyType<ReplaceMenuItemsRequest>;
}, TContext>;
export type ReplaceMenuItemsMutationResult = NonNullable<Awaited<ReturnType<typeof replaceMenuItems>>>;
export type ReplaceMenuItemsMutationBody = BodyType<ReplaceMenuItemsRequest>;
export type ReplaceMenuItemsMutationError = ErrorType<unknown>;
/**
 * @summary Replace all menu items for a restaurant
 */
export declare const useReplaceMenuItems: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof replaceMenuItems>>, TError, {
        restaurantId: number;
        data: BodyType<ReplaceMenuItemsRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof replaceMenuItems>>, TError, {
    restaurantId: number;
    data: BodyType<ReplaceMenuItemsRequest>;
}, TContext>;
/**
 * @summary Add a new package to a restaurant
 */
export declare const getCreateMealPackageUrl: (restaurantId: number) => string;
export declare const createMealPackage: (restaurantId: number, createMealPackageRequest: CreateMealPackageRequest, options?: RequestInit) => Promise<MealPackage>;
export declare const getCreateMealPackageMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createMealPackage>>, TError, {
        restaurantId: number;
        data: BodyType<CreateMealPackageRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof createMealPackage>>, TError, {
    restaurantId: number;
    data: BodyType<CreateMealPackageRequest>;
}, TContext>;
export type CreateMealPackageMutationResult = NonNullable<Awaited<ReturnType<typeof createMealPackage>>>;
export type CreateMealPackageMutationBody = BodyType<CreateMealPackageRequest>;
export type CreateMealPackageMutationError = ErrorType<unknown>;
/**
 * @summary Add a new package to a restaurant
 */
export declare const useCreateMealPackage: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createMealPackage>>, TError, {
        restaurantId: number;
        data: BodyType<CreateMealPackageRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof createMealPackage>>, TError, {
    restaurantId: number;
    data: BodyType<CreateMealPackageRequest>;
}, TContext>;
/**
 * @summary Update a set menu package
 */
export declare const getUpdateMealPackageUrl: (restaurantId: number, packageId: number) => string;
export declare const updateMealPackage: (restaurantId: number, packageId: number, updateMealPackageRequest: UpdateMealPackageRequest, options?: RequestInit) => Promise<MealPackage>;
export declare const getUpdateMealPackageMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateMealPackage>>, TError, {
        restaurantId: number;
        packageId: number;
        data: BodyType<UpdateMealPackageRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof updateMealPackage>>, TError, {
    restaurantId: number;
    packageId: number;
    data: BodyType<UpdateMealPackageRequest>;
}, TContext>;
export type UpdateMealPackageMutationResult = NonNullable<Awaited<ReturnType<typeof updateMealPackage>>>;
export type UpdateMealPackageMutationBody = BodyType<UpdateMealPackageRequest>;
export type UpdateMealPackageMutationError = ErrorType<unknown>;
/**
 * @summary Update a set menu package
 */
export declare const useUpdateMealPackage: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateMealPackage>>, TError, {
        restaurantId: number;
        packageId: number;
        data: BodyType<UpdateMealPackageRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof updateMealPackage>>, TError, {
    restaurantId: number;
    packageId: number;
    data: BodyType<UpdateMealPackageRequest>;
}, TContext>;
/**
 * @summary Delete a package from a restaurant
 */
export declare const getDeleteMealPackageUrl: (restaurantId: number, packageId: number) => string;
export declare const deleteMealPackage: (restaurantId: number, packageId: number, options?: RequestInit) => Promise<void>;
export declare const getDeleteMealPackageMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof deleteMealPackage>>, TError, {
        restaurantId: number;
        packageId: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof deleteMealPackage>>, TError, {
    restaurantId: number;
    packageId: number;
}, TContext>;
export type DeleteMealPackageMutationResult = NonNullable<Awaited<ReturnType<typeof deleteMealPackage>>>;
export type DeleteMealPackageMutationError = ErrorType<unknown>;
/**
 * @summary Delete a package from a restaurant
 */
export declare const useDeleteMealPackage: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof deleteMealPackage>>, TError, {
        restaurantId: number;
        packageId: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof deleteMealPackage>>, TError, {
    restaurantId: number;
    packageId: number;
}, TContext>;
/**
 * @summary Record call, location, or share tap
 */
export declare const getRecordRestaurantEventUrl: (restaurantId: number) => string;
export declare const recordRestaurantEvent: (restaurantId: number, recordEventRequest: RecordEventRequest, options?: RequestInit) => Promise<RecordRestaurantEvent200 | AnalyticsSummary>;
export declare const getRecordRestaurantEventMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof recordRestaurantEvent>>, TError, {
        restaurantId: number;
        data: BodyType<RecordEventRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof recordRestaurantEvent>>, TError, {
    restaurantId: number;
    data: BodyType<RecordEventRequest>;
}, TContext>;
export type RecordRestaurantEventMutationResult = NonNullable<Awaited<ReturnType<typeof recordRestaurantEvent>>>;
export type RecordRestaurantEventMutationBody = BodyType<RecordEventRequest>;
export type RecordRestaurantEventMutationError = ErrorType<unknown>;
/**
 * @summary Record call, location, or share tap
 */
export declare const useRecordRestaurantEvent: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof recordRestaurantEvent>>, TError, {
        restaurantId: number;
        data: BodyType<RecordEventRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof recordRestaurantEvent>>, TError, {
    restaurantId: number;
    data: BodyType<RecordEventRequest>;
}, TContext>;
/**
 * @summary Get aggregate rating for a restaurant
 */
export declare const getGetRestaurantRatingsUrl: (restaurantId: number) => string;
export declare const getRestaurantRatings: (restaurantId: number, options?: RequestInit) => Promise<RatingResult>;
export declare const getGetRestaurantRatingsQueryKey: (restaurantId: number) => readonly [`/api/restaurants/${number}/ratings`];
export declare const getGetRestaurantRatingsQueryOptions: <TData = Awaited<ReturnType<typeof getRestaurantRatings>>, TError = ErrorType<unknown>>(restaurantId: number, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getRestaurantRatings>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getRestaurantRatings>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetRestaurantRatingsQueryResult = NonNullable<Awaited<ReturnType<typeof getRestaurantRatings>>>;
export type GetRestaurantRatingsQueryError = ErrorType<unknown>;
/**
 * @summary Get aggregate rating for a restaurant
 */
export declare function useGetRestaurantRatings<TData = Awaited<ReturnType<typeof getRestaurantRatings>>, TError = ErrorType<unknown>>(restaurantId: number, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getRestaurantRatings>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
/**
 * @summary Submit a star rating for a restaurant
 */
export declare const getRateRestaurantUrl: (restaurantId: number) => string;
export declare const rateRestaurant: (restaurantId: number, rateRestaurantRequest: RateRestaurantRequest, options?: RequestInit) => Promise<RatingResult>;
export declare const getRateRestaurantMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof rateRestaurant>>, TError, {
        restaurantId: number;
        data: BodyType<RateRestaurantRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof rateRestaurant>>, TError, {
    restaurantId: number;
    data: BodyType<RateRestaurantRequest>;
}, TContext>;
export type RateRestaurantMutationResult = NonNullable<Awaited<ReturnType<typeof rateRestaurant>>>;
export type RateRestaurantMutationBody = BodyType<RateRestaurantRequest>;
export type RateRestaurantMutationError = ErrorType<unknown>;
/**
 * @summary Submit a star rating for a restaurant
 */
export declare const useRateRestaurant: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof rateRestaurant>>, TError, {
        restaurantId: number;
        data: BodyType<RateRestaurantRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof rateRestaurant>>, TError, {
    restaurantId: number;
    data: BodyType<RateRestaurantRequest>;
}, TContext>;
/**
 * @summary Owner self-service account deletion (only allowed when no approved+active branches)
 */
export declare const getDeleteOwnerAccountUrl: () => string;
export declare const deleteOwnerAccount: (options?: RequestInit) => Promise<OkResponse>;
export declare const getDeleteOwnerAccountMutationOptions: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof deleteOwnerAccount>>, TError, void, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof deleteOwnerAccount>>, TError, void, TContext>;
export type DeleteOwnerAccountMutationResult = NonNullable<Awaited<ReturnType<typeof deleteOwnerAccount>>>;
export type DeleteOwnerAccountMutationError = ErrorType<void>;
/**
 * @summary Owner self-service account deletion (only allowed when no approved+active branches)
 */
export declare const useDeleteOwnerAccount: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof deleteOwnerAccount>>, TError, void, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof deleteOwnerAccount>>, TError, void, TContext>;
/**
 * @summary Change the currently logged-in owner's password
 */
export declare const getChangeOwnerPasswordUrl: () => string;
export declare const changeOwnerPassword: (changeOwnerPasswordRequest: ChangeOwnerPasswordRequest, options?: RequestInit) => Promise<OkResponse>;
export declare const getChangeOwnerPasswordMutationOptions: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof changeOwnerPassword>>, TError, {
        data: BodyType<ChangeOwnerPasswordRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof changeOwnerPassword>>, TError, {
    data: BodyType<ChangeOwnerPasswordRequest>;
}, TContext>;
export type ChangeOwnerPasswordMutationResult = NonNullable<Awaited<ReturnType<typeof changeOwnerPassword>>>;
export type ChangeOwnerPasswordMutationBody = BodyType<ChangeOwnerPasswordRequest>;
export type ChangeOwnerPasswordMutationError = ErrorType<void>;
/**
 * @summary Change the currently logged-in owner's password
 */
export declare const useChangeOwnerPassword: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof changeOwnerPassword>>, TError, {
        data: BodyType<ChangeOwnerPasswordRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof changeOwnerPassword>>, TError, {
    data: BodyType<ChangeOwnerPasswordRequest>;
}, TContext>;
/**
 * @summary Get the current owner's master account profile
 */
export declare const getGetOwnerProfileUrl: () => string;
export declare const getOwnerProfile: (options?: RequestInit) => Promise<OwnerProfile>;
export declare const getGetOwnerProfileQueryKey: () => readonly ["/api/owner/profile"];
export declare const getGetOwnerProfileQueryOptions: <TData = Awaited<ReturnType<typeof getOwnerProfile>>, TError = ErrorType<void>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getOwnerProfile>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getOwnerProfile>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetOwnerProfileQueryResult = NonNullable<Awaited<ReturnType<typeof getOwnerProfile>>>;
export type GetOwnerProfileQueryError = ErrorType<void>;
/**
 * @summary Get the current owner's master account profile
 */
export declare function useGetOwnerProfile<TData = Awaited<ReturnType<typeof getOwnerProfile>>, TError = ErrorType<void>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getOwnerProfile>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
/**
 * @summary Update the current owner's master account profile
 */
export declare const getUpdateOwnerProfileUrl: () => string;
export declare const updateOwnerProfile: (updateOwnerProfileRequest: UpdateOwnerProfileRequest, options?: RequestInit) => Promise<OwnerProfile>;
export declare const getUpdateOwnerProfileMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateOwnerProfile>>, TError, {
        data: BodyType<UpdateOwnerProfileRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof updateOwnerProfile>>, TError, {
    data: BodyType<UpdateOwnerProfileRequest>;
}, TContext>;
export type UpdateOwnerProfileMutationResult = NonNullable<Awaited<ReturnType<typeof updateOwnerProfile>>>;
export type UpdateOwnerProfileMutationBody = BodyType<UpdateOwnerProfileRequest>;
export type UpdateOwnerProfileMutationError = ErrorType<unknown>;
/**
 * @summary Update the current owner's master account profile
 */
export declare const useUpdateOwnerProfile: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateOwnerProfile>>, TError, {
        data: BodyType<UpdateOwnerProfileRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof updateOwnerProfile>>, TError, {
    data: BodyType<UpdateOwnerProfileRequest>;
}, TContext>;
/**
 * @summary Register a new master owner account (Corporate Account Flow)
 */
export declare const getRegisterOwnerAccountUrl: () => string;
export declare const registerOwnerAccount: (registerOwnerAccountRequest: RegisterOwnerAccountRequest, options?: RequestInit) => Promise<OwnerRegistrationPendingResponse>;
export declare const getRegisterOwnerAccountMutationOptions: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof registerOwnerAccount>>, TError, {
        data: BodyType<RegisterOwnerAccountRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof registerOwnerAccount>>, TError, {
    data: BodyType<RegisterOwnerAccountRequest>;
}, TContext>;
export type RegisterOwnerAccountMutationResult = NonNullable<Awaited<ReturnType<typeof registerOwnerAccount>>>;
export type RegisterOwnerAccountMutationBody = BodyType<RegisterOwnerAccountRequest>;
export type RegisterOwnerAccountMutationError = ErrorType<void>;
/**
 * @summary Register a new master owner account (Corporate Account Flow)
 */
export declare const useRegisterOwnerAccount: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof registerOwnerAccount>>, TError, {
        data: BodyType<RegisterOwnerAccountRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof registerOwnerAccount>>, TError, {
    data: BodyType<RegisterOwnerAccountRequest>;
}, TContext>;
/**
 * @summary Confirm an owner account email address with a one-time verification token
 */
export declare const getVerifyOwnerEmailUrl: () => string;
export declare const verifyOwnerEmail: (ownerEmailVerificationInput: OwnerEmailVerificationInput, options?: RequestInit) => Promise<OwnerEmailVerificationStatus>;
export declare const getVerifyOwnerEmailMutationOptions: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof verifyOwnerEmail>>, TError, {
        data: BodyType<OwnerEmailVerificationInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof verifyOwnerEmail>>, TError, {
    data: BodyType<OwnerEmailVerificationInput>;
}, TContext>;
export type VerifyOwnerEmailMutationResult = NonNullable<Awaited<ReturnType<typeof verifyOwnerEmail>>>;
export type VerifyOwnerEmailMutationBody = BodyType<OwnerEmailVerificationInput>;
export type VerifyOwnerEmailMutationError = ErrorType<void>;
/**
 * @summary Confirm an owner account email address with a one-time verification token
 */
export declare const useVerifyOwnerEmail: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof verifyOwnerEmail>>, TError, {
        data: BodyType<OwnerEmailVerificationInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof verifyOwnerEmail>>, TError, {
    data: BodyType<OwnerEmailVerificationInput>;
}, TContext>;
/**
 * @summary Send a new verification link after checking owner credentials
 */
export declare const getResendOwnerEmailVerificationUrl: () => string;
export declare const resendOwnerEmailVerification: (ownerEmailVerificationResendInput: OwnerEmailVerificationResendInput, options?: RequestInit) => Promise<OwnerEmailVerificationStatus>;
export declare const getResendOwnerEmailVerificationMutationOptions: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof resendOwnerEmailVerification>>, TError, {
        data: BodyType<OwnerEmailVerificationResendInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof resendOwnerEmailVerification>>, TError, {
    data: BodyType<OwnerEmailVerificationResendInput>;
}, TContext>;
export type ResendOwnerEmailVerificationMutationResult = NonNullable<Awaited<ReturnType<typeof resendOwnerEmailVerification>>>;
export type ResendOwnerEmailVerificationMutationBody = BodyType<OwnerEmailVerificationResendInput>;
export type ResendOwnerEmailVerificationMutationError = ErrorType<void>;
/**
 * @summary Send a new verification link after checking owner credentials
 */
export declare const useResendOwnerEmailVerification: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof resendOwnerEmailVerification>>, TError, {
        data: BodyType<OwnerEmailVerificationResendInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof resendOwnerEmailVerification>>, TError, {
    data: BodyType<OwnerEmailVerificationResendInput>;
}, TContext>;
/**
 * @summary Get the current agreement required for owner registration
 */
export declare const getGetOwnerRegistrationAgreementUrl: () => string;
export declare const getOwnerRegistrationAgreement: (options?: RequestInit) => Promise<RegistrationAgreement>;
export declare const getGetOwnerRegistrationAgreementQueryKey: () => readonly ["/api/owner/registration-agreement"];
export declare const getGetOwnerRegistrationAgreementQueryOptions: <TData = Awaited<ReturnType<typeof getOwnerRegistrationAgreement>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getOwnerRegistrationAgreement>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getOwnerRegistrationAgreement>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetOwnerRegistrationAgreementQueryResult = NonNullable<Awaited<ReturnType<typeof getOwnerRegistrationAgreement>>>;
export type GetOwnerRegistrationAgreementQueryError = ErrorType<unknown>;
/**
 * @summary Get the current agreement required for owner registration
 */
export declare function useGetOwnerRegistrationAgreement<TData = Awaited<ReturnType<typeof getOwnerRegistrationAgreement>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getOwnerRegistrationAgreement>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
/**
 * @summary List all branches for the current owner
 */
export declare const getListOwnerBranchesUrl: () => string;
export declare const listOwnerBranches: (options?: RequestInit) => Promise<BranchSummary[]>;
export declare const getListOwnerBranchesQueryKey: () => readonly ["/api/owner/branches"];
export declare const getListOwnerBranchesQueryOptions: <TData = Awaited<ReturnType<typeof listOwnerBranches>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listOwnerBranches>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listOwnerBranches>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListOwnerBranchesQueryResult = NonNullable<Awaited<ReturnType<typeof listOwnerBranches>>>;
export type ListOwnerBranchesQueryError = ErrorType<unknown>;
/**
 * @summary List all branches for the current owner
 */
export declare function useListOwnerBranches<TData = Awaited<ReturnType<typeof listOwnerBranches>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listOwnerBranches>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
/**
 * @summary Add a new branch as a draft
 */
export declare const getCreateOwnerBranchUrl: () => string;
export declare const createOwnerBranch: (createBranchRequest: CreateBranchRequest, options?: RequestInit) => Promise<BranchSummary>;
export declare const getCreateOwnerBranchMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createOwnerBranch>>, TError, {
        data: BodyType<CreateBranchRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof createOwnerBranch>>, TError, {
    data: BodyType<CreateBranchRequest>;
}, TContext>;
export type CreateOwnerBranchMutationResult = NonNullable<Awaited<ReturnType<typeof createOwnerBranch>>>;
export type CreateOwnerBranchMutationBody = BodyType<CreateBranchRequest>;
export type CreateOwnerBranchMutationError = ErrorType<unknown>;
/**
 * @summary Add a new branch as a draft
 */
export declare const useCreateOwnerBranch: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createOwnerBranch>>, TError, {
        data: BodyType<CreateBranchRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof createOwnerBranch>>, TError, {
    data: BodyType<CreateBranchRequest>;
}, TContext>;
/**
 * @summary List menu items for a specific owner branch
 */
export declare const getListOwnerBranchMenuItemsUrl: (branchId: number, params?: ListOwnerBranchMenuItemsParams) => string;
export declare const listOwnerBranchMenuItems: (branchId: number, params?: ListOwnerBranchMenuItemsParams, options?: RequestInit) => Promise<MenuItem[]>;
export declare const getListOwnerBranchMenuItemsQueryKey: (branchId: number, params?: ListOwnerBranchMenuItemsParams) => readonly [`/api/owner/branches/${number}/menu-items`, ...ListOwnerBranchMenuItemsParams[]];
export declare const getListOwnerBranchMenuItemsQueryOptions: <TData = Awaited<ReturnType<typeof listOwnerBranchMenuItems>>, TError = ErrorType<void>>(branchId: number, params?: ListOwnerBranchMenuItemsParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listOwnerBranchMenuItems>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listOwnerBranchMenuItems>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListOwnerBranchMenuItemsQueryResult = NonNullable<Awaited<ReturnType<typeof listOwnerBranchMenuItems>>>;
export type ListOwnerBranchMenuItemsQueryError = ErrorType<void>;
/**
 * @summary List menu items for a specific owner branch
 */
export declare function useListOwnerBranchMenuItems<TData = Awaited<ReturnType<typeof listOwnerBranchMenuItems>>, TError = ErrorType<void>>(branchId: number, params?: ListOwnerBranchMenuItemsParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listOwnerBranchMenuItems>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
/**
 * @summary Get full branch detail for the owner (includes sensitive fields)
 */
export declare const getGetOwnerBranchUrl: (branchId: number) => string;
export declare const getOwnerBranch: (branchId: number, options?: RequestInit) => Promise<OwnerBranchDetail>;
export declare const getGetOwnerBranchQueryKey: (branchId: number) => readonly [`/api/owner/branches/${number}`];
export declare const getGetOwnerBranchQueryOptions: <TData = Awaited<ReturnType<typeof getOwnerBranch>>, TError = ErrorType<void>>(branchId: number, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getOwnerBranch>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getOwnerBranch>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetOwnerBranchQueryResult = NonNullable<Awaited<ReturnType<typeof getOwnerBranch>>>;
export type GetOwnerBranchQueryError = ErrorType<void>;
/**
 * @summary Get full branch detail for the owner (includes sensitive fields)
 */
export declare function useGetOwnerBranch<TData = Awaited<ReturnType<typeof getOwnerBranch>>, TError = ErrorType<void>>(branchId: number, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getOwnerBranch>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
/**
 * @summary Soft-delete a pending branch (only before admin approval)
 */
export declare const getDeleteOwnerBranchUrl: (branchId: number) => string;
export declare const deleteOwnerBranch: (branchId: number, options?: RequestInit) => Promise<DeleteOwnerBranch200>;
export declare const getDeleteOwnerBranchMutationOptions: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof deleteOwnerBranch>>, TError, {
        branchId: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof deleteOwnerBranch>>, TError, {
    branchId: number;
}, TContext>;
export type DeleteOwnerBranchMutationResult = NonNullable<Awaited<ReturnType<typeof deleteOwnerBranch>>>;
export type DeleteOwnerBranchMutationError = ErrorType<void>;
/**
 * @summary Soft-delete a pending branch (only before admin approval)
 */
export declare const useDeleteOwnerBranch: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof deleteOwnerBranch>>, TError, {
        branchId: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof deleteOwnerBranch>>, TError, {
    branchId: number;
}, TContext>;
/**
 * @summary Update the profile fields of an owned branch
 */
export declare const getUpdateOwnerBranchProfileUrl: (branchId: number) => string;
export declare const updateOwnerBranchProfile: (branchId: number, updateOwnerBranchProfileRequest: UpdateOwnerBranchProfileRequest, options?: RequestInit) => Promise<BranchSummary>;
export declare const getUpdateOwnerBranchProfileMutationOptions: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateOwnerBranchProfile>>, TError, {
        branchId: number;
        data: BodyType<UpdateOwnerBranchProfileRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof updateOwnerBranchProfile>>, TError, {
    branchId: number;
    data: BodyType<UpdateOwnerBranchProfileRequest>;
}, TContext>;
export type UpdateOwnerBranchProfileMutationResult = NonNullable<Awaited<ReturnType<typeof updateOwnerBranchProfile>>>;
export type UpdateOwnerBranchProfileMutationBody = BodyType<UpdateOwnerBranchProfileRequest>;
export type UpdateOwnerBranchProfileMutationError = ErrorType<void>;
/**
 * @summary Update the profile fields of an owned branch
 */
export declare const useUpdateOwnerBranchProfile: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateOwnerBranchProfile>>, TError, {
        branchId: number;
        data: BodyType<UpdateOwnerBranchProfileRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof updateOwnerBranchProfile>>, TError, {
    branchId: number;
    data: BodyType<UpdateOwnerBranchProfileRequest>;
}, TContext>;
/**
 * @summary Get lifetime + daily analytics for an owned branch
 */
export declare const getGetOwnerBranchAnalyticsUrl: (branchId: number, params?: GetOwnerBranchAnalyticsParams) => string;
export declare const getOwnerBranchAnalytics: (branchId: number, params?: GetOwnerBranchAnalyticsParams, options?: RequestInit) => Promise<OwnerBranchAnalytics>;
export declare const getGetOwnerBranchAnalyticsQueryKey: (branchId: number, params?: GetOwnerBranchAnalyticsParams) => readonly [`/api/owner/branches/${number}/analytics`, ...GetOwnerBranchAnalyticsParams[]];
export declare const getGetOwnerBranchAnalyticsQueryOptions: <TData = Awaited<ReturnType<typeof getOwnerBranchAnalytics>>, TError = ErrorType<void>>(branchId: number, params?: GetOwnerBranchAnalyticsParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getOwnerBranchAnalytics>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getOwnerBranchAnalytics>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetOwnerBranchAnalyticsQueryResult = NonNullable<Awaited<ReturnType<typeof getOwnerBranchAnalytics>>>;
export type GetOwnerBranchAnalyticsQueryError = ErrorType<void>;
/**
 * @summary Get lifetime + daily analytics for an owned branch
 */
export declare function useGetOwnerBranchAnalytics<TData = Awaited<ReturnType<typeof getOwnerBranchAnalytics>>, TError = ErrorType<void>>(branchId: number, params?: GetOwnerBranchAnalyticsParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getOwnerBranchAnalytics>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
/**
 * @summary Submit a draft branch for admin approval
 */
export declare const getRequestBranchApprovalUrl: (branchId: number) => string;
export declare const requestBranchApproval: (branchId: number, options?: RequestInit) => Promise<BranchSummary>;
export declare const getRequestBranchApprovalMutationOptions: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof requestBranchApproval>>, TError, {
        branchId: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof requestBranchApproval>>, TError, {
    branchId: number;
}, TContext>;
export type RequestBranchApprovalMutationResult = NonNullable<Awaited<ReturnType<typeof requestBranchApproval>>>;
export type RequestBranchApprovalMutationError = ErrorType<void>;
/**
 * @summary Submit a draft branch for admin approval
 */
export declare const useRequestBranchApproval: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof requestBranchApproval>>, TError, {
        branchId: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof requestBranchApproval>>, TError, {
    branchId: number;
}, TContext>;
/**
 * @summary Owner extends or stops their own branch subscription
 */
export declare const getUpdateOwnBranchSubscriptionUrl: (branchId: number) => string;
export declare const updateOwnBranchSubscription: (branchId: number, updateOwnBranchSubscriptionRequest: UpdateOwnBranchSubscriptionRequest, options?: RequestInit) => Promise<BranchSummary>;
export declare const getUpdateOwnBranchSubscriptionMutationOptions: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateOwnBranchSubscription>>, TError, {
        branchId: number;
        data: BodyType<UpdateOwnBranchSubscriptionRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof updateOwnBranchSubscription>>, TError, {
    branchId: number;
    data: BodyType<UpdateOwnBranchSubscriptionRequest>;
}, TContext>;
export type UpdateOwnBranchSubscriptionMutationResult = NonNullable<Awaited<ReturnType<typeof updateOwnBranchSubscription>>>;
export type UpdateOwnBranchSubscriptionMutationBody = BodyType<UpdateOwnBranchSubscriptionRequest>;
export type UpdateOwnBranchSubscriptionMutationError = ErrorType<void>;
/**
 * @summary Owner extends or stops their own branch subscription
 */
export declare const useUpdateOwnBranchSubscription: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateOwnBranchSubscription>>, TError, {
        branchId: number;
        data: BodyType<UpdateOwnBranchSubscriptionRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof updateOwnBranchSubscription>>, TError, {
    branchId: number;
    data: BodyType<UpdateOwnBranchSubscriptionRequest>;
}, TContext>;
/**
 * @summary List all ads submitted by the logged-in owner across all branches
 */
export declare const getListOwnerAdsUrl: (params?: ListOwnerAdsParams) => string;
export declare const listOwnerAds: (params?: ListOwnerAdsParams, options?: RequestInit) => Promise<OwnerAdItem[]>;
export declare const getListOwnerAdsQueryKey: (params?: ListOwnerAdsParams) => readonly ["/api/owner/ads", ...ListOwnerAdsParams[]];
export declare const getListOwnerAdsQueryOptions: <TData = Awaited<ReturnType<typeof listOwnerAds>>, TError = ErrorType<unknown>>(params?: ListOwnerAdsParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listOwnerAds>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listOwnerAds>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListOwnerAdsQueryResult = NonNullable<Awaited<ReturnType<typeof listOwnerAds>>>;
export type ListOwnerAdsQueryError = ErrorType<unknown>;
/**
 * @summary List all ads submitted by the logged-in owner across all branches
 */
export declare function useListOwnerAds<TData = Awaited<ReturnType<typeof listOwnerAds>>, TError = ErrorType<unknown>>(params?: ListOwnerAdsParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listOwnerAds>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
/**
 * @summary List ads for a specific owner branch (status filter, pagination)
 */
export declare const getListOwnerBranchAdsUrl: (branchId: number, params?: ListOwnerBranchAdsParams) => string;
export declare const listOwnerBranchAds: (branchId: number, params?: ListOwnerBranchAdsParams, options?: RequestInit) => Promise<Ad[]>;
export declare const getListOwnerBranchAdsQueryKey: (branchId: number, params?: ListOwnerBranchAdsParams) => readonly [`/api/owner/branches/${number}/ads`, ...ListOwnerBranchAdsParams[]];
export declare const getListOwnerBranchAdsQueryOptions: <TData = Awaited<ReturnType<typeof listOwnerBranchAds>>, TError = ErrorType<void>>(branchId: number, params?: ListOwnerBranchAdsParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listOwnerBranchAds>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listOwnerBranchAds>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListOwnerBranchAdsQueryResult = NonNullable<Awaited<ReturnType<typeof listOwnerBranchAds>>>;
export type ListOwnerBranchAdsQueryError = ErrorType<void>;
/**
 * @summary List ads for a specific owner branch (status filter, pagination)
 */
export declare function useListOwnerBranchAds<TData = Awaited<ReturnType<typeof listOwnerBranchAds>>, TError = ErrorType<void>>(branchId: number, params?: ListOwnerBranchAdsParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listOwnerBranchAds>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
/**
 * @summary Owner submits a new ad request for their own branch
 */
export declare const getCreateOwnerAdUrl: (branchId: number) => string;
export declare const createOwnerAd: (branchId: number, createOwnerAdRequest: CreateOwnerAdRequest, options?: RequestInit) => Promise<Ad>;
export declare const getCreateOwnerAdMutationOptions: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createOwnerAd>>, TError, {
        branchId: number;
        data: BodyType<CreateOwnerAdRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof createOwnerAd>>, TError, {
    branchId: number;
    data: BodyType<CreateOwnerAdRequest>;
}, TContext>;
export type CreateOwnerAdMutationResult = NonNullable<Awaited<ReturnType<typeof createOwnerAd>>>;
export type CreateOwnerAdMutationBody = BodyType<CreateOwnerAdRequest>;
export type CreateOwnerAdMutationError = ErrorType<void>;
/**
 * @summary Owner submits a new ad request for their own branch
 */
export declare const useCreateOwnerAd: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createOwnerAd>>, TError, {
        branchId: number;
        data: BodyType<CreateOwnerAdRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof createOwnerAd>>, TError, {
    branchId: number;
    data: BodyType<CreateOwnerAdRequest>;
}, TContext>;
/**
 * @summary Owner edits title, description, imageUrl, dates, or isActive of a non-ended ad
 */
export declare const getUpdateOwnerAdUrl: (adId: number) => string;
export declare const updateOwnerAd: (adId: number, updateOwnerAdBody: UpdateOwnerAdBody, options?: RequestInit) => Promise<OwnerAdItem>;
export declare const getUpdateOwnerAdMutationOptions: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateOwnerAd>>, TError, {
        adId: number;
        data: BodyType<UpdateOwnerAdBody>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof updateOwnerAd>>, TError, {
    adId: number;
    data: BodyType<UpdateOwnerAdBody>;
}, TContext>;
export type UpdateOwnerAdMutationResult = NonNullable<Awaited<ReturnType<typeof updateOwnerAd>>>;
export type UpdateOwnerAdMutationBody = BodyType<UpdateOwnerAdBody>;
export type UpdateOwnerAdMutationError = ErrorType<void>;
/**
 * @summary Owner edits title, description, imageUrl, dates, or isActive of a non-ended ad
 */
export declare const useUpdateOwnerAd: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateOwnerAd>>, TError, {
        adId: number;
        data: BodyType<UpdateOwnerAdBody>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof updateOwnerAd>>, TError, {
    adId: number;
    data: BodyType<UpdateOwnerAdBody>;
}, TContext>;
/**
 * @summary Owner deletes a future-dated or paused ad (not running or ended)
 */
export declare const getDeleteOwnerAdUrl: (adId: number) => string;
export declare const deleteOwnerAd: (adId: number, options?: RequestInit) => Promise<DeleteOwnerAd200>;
export declare const getDeleteOwnerAdMutationOptions: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof deleteOwnerAd>>, TError, {
        adId: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof deleteOwnerAd>>, TError, {
    adId: number;
}, TContext>;
export type DeleteOwnerAdMutationResult = NonNullable<Awaited<ReturnType<typeof deleteOwnerAd>>>;
export type DeleteOwnerAdMutationError = ErrorType<void>;
/**
 * @summary Owner deletes a future-dated or paused ad (not running or ended)
 */
export declare const useDeleteOwnerAd: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof deleteOwnerAd>>, TError, {
        adId: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof deleteOwnerAd>>, TError, {
    adId: number;
}, TContext>;
/**
 * @summary List active ads filtered by city, kind, and restaurant
 */
export declare const getListAdsUrl: (params?: ListAdsParams) => string;
export declare const listAds: (params?: ListAdsParams, options?: RequestInit) => Promise<Ad[]>;
export declare const getListAdsQueryKey: (params?: ListAdsParams) => readonly ["/api/ads", ...ListAdsParams[]];
export declare const getListAdsQueryOptions: <TData = Awaited<ReturnType<typeof listAds>>, TError = ErrorType<unknown>>(params?: ListAdsParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listAds>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listAds>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListAdsQueryResult = NonNullable<Awaited<ReturnType<typeof listAds>>>;
export type ListAdsQueryError = ErrorType<unknown>;
/**
 * @summary List active ads filtered by city, kind, and restaurant
 */
export declare function useListAds<TData = Awaited<ReturnType<typeof listAds>>, TError = ErrorType<unknown>>(params?: ListAdsParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listAds>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
/**
 * @summary List all ads (admin)
 */
export declare const getListAdminAdsUrl: (params?: ListAdminAdsParams) => string;
export declare const listAdminAds: (params?: ListAdminAdsParams, options?: RequestInit) => Promise<AdWithRestaurant[]>;
export declare const getListAdminAdsQueryKey: (params?: ListAdminAdsParams) => readonly ["/api/admin/ads", ...ListAdminAdsParams[]];
export declare const getListAdminAdsQueryOptions: <TData = Awaited<ReturnType<typeof listAdminAds>>, TError = ErrorType<unknown>>(params?: ListAdminAdsParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listAdminAds>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listAdminAds>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListAdminAdsQueryResult = NonNullable<Awaited<ReturnType<typeof listAdminAds>>>;
export type ListAdminAdsQueryError = ErrorType<unknown>;
/**
 * @summary List all ads (admin)
 */
export declare function useListAdminAds<TData = Awaited<ReturnType<typeof listAdminAds>>, TError = ErrorType<unknown>>(params?: ListAdminAdsParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listAdminAds>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
/**
 * @summary Create a new ad
 */
export declare const getCreateAdUrl: () => string;
export declare const createAd: (createAdRequest: CreateAdRequest, options?: RequestInit) => Promise<Ad>;
export declare const getCreateAdMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createAd>>, TError, {
        data: BodyType<CreateAdRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof createAd>>, TError, {
    data: BodyType<CreateAdRequest>;
}, TContext>;
export type CreateAdMutationResult = NonNullable<Awaited<ReturnType<typeof createAd>>>;
export type CreateAdMutationBody = BodyType<CreateAdRequest>;
export type CreateAdMutationError = ErrorType<unknown>;
/**
 * @summary Create a new ad
 */
export declare const useCreateAd: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createAd>>, TError, {
        data: BodyType<CreateAdRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof createAd>>, TError, {
    data: BodyType<CreateAdRequest>;
}, TContext>;
/**
 * @summary Update an ad status or fields
 */
export declare const getUpdateAdUrl: (adId: number) => string;
export declare const updateAd: (adId: number, updateAdRequest: UpdateAdRequest, options?: RequestInit) => Promise<Ad>;
export declare const getUpdateAdMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateAd>>, TError, {
        adId: number;
        data: BodyType<UpdateAdRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof updateAd>>, TError, {
    adId: number;
    data: BodyType<UpdateAdRequest>;
}, TContext>;
export type UpdateAdMutationResult = NonNullable<Awaited<ReturnType<typeof updateAd>>>;
export type UpdateAdMutationBody = BodyType<UpdateAdRequest>;
export type UpdateAdMutationError = ErrorType<unknown>;
/**
 * @summary Update an ad status or fields
 */
export declare const useUpdateAd: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateAd>>, TError, {
        adId: number;
        data: BodyType<UpdateAdRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof updateAd>>, TError, {
    adId: number;
    data: BodyType<UpdateAdRequest>;
}, TContext>;
/**
 * @summary Delete an ad
 */
export declare const getDeleteAdUrl: (adId: number) => string;
export declare const deleteAd: (adId: number, options?: RequestInit) => Promise<DeleteAd200>;
export declare const getDeleteAdMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof deleteAd>>, TError, {
        adId: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof deleteAd>>, TError, {
    adId: number;
}, TContext>;
export type DeleteAdMutationResult = NonNullable<Awaited<ReturnType<typeof deleteAd>>>;
export type DeleteAdMutationError = ErrorType<unknown>;
/**
 * @summary Delete an ad
 */
export declare const useDeleteAd: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof deleteAd>>, TError, {
        adId: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof deleteAd>>, TError, {
    adId: number;
}, TContext>;
/**
 * @summary List all ad invoices
 */
export declare const getListAdInvoicesUrl: (params?: ListAdInvoicesParams) => string;
export declare const listAdInvoices: (params?: ListAdInvoicesParams, options?: RequestInit) => Promise<AdInvoiceWithDetails[]>;
export declare const getListAdInvoicesQueryKey: (params?: ListAdInvoicesParams) => readonly ["/api/admin/ad-invoices", ...ListAdInvoicesParams[]];
export declare const getListAdInvoicesQueryOptions: <TData = Awaited<ReturnType<typeof listAdInvoices>>, TError = ErrorType<unknown>>(params?: ListAdInvoicesParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listAdInvoices>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listAdInvoices>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListAdInvoicesQueryResult = NonNullable<Awaited<ReturnType<typeof listAdInvoices>>>;
export type ListAdInvoicesQueryError = ErrorType<unknown>;
/**
 * @summary List all ad invoices
 */
export declare function useListAdInvoices<TData = Awaited<ReturnType<typeof listAdInvoices>>, TError = ErrorType<unknown>>(params?: ListAdInvoicesParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listAdInvoices>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
/**
 * @summary Create an ad invoice
 */
export declare const getCreateAdInvoiceUrl: () => string;
export declare const createAdInvoice: (createAdInvoiceRequest: CreateAdInvoiceRequest, options?: RequestInit) => Promise<AdInvoiceWithDetails>;
export declare const getCreateAdInvoiceMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createAdInvoice>>, TError, {
        data: BodyType<CreateAdInvoiceRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof createAdInvoice>>, TError, {
    data: BodyType<CreateAdInvoiceRequest>;
}, TContext>;
export type CreateAdInvoiceMutationResult = NonNullable<Awaited<ReturnType<typeof createAdInvoice>>>;
export type CreateAdInvoiceMutationBody = BodyType<CreateAdInvoiceRequest>;
export type CreateAdInvoiceMutationError = ErrorType<unknown>;
/**
 * @summary Create an ad invoice
 */
export declare const useCreateAdInvoice: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createAdInvoice>>, TError, {
        data: BodyType<CreateAdInvoiceRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof createAdInvoice>>, TError, {
    data: BodyType<CreateAdInvoiceRequest>;
}, TContext>;
/**
 * @summary Export all active restaurants as CSV (super_admin only)
 */
export declare const getExportAdminRestaurantsUrl: (params?: ExportAdminRestaurantsParams) => string;
export declare const exportAdminRestaurants: (params?: ExportAdminRestaurantsParams, options?: RequestInit) => Promise<string>;
export declare const getExportAdminRestaurantsQueryKey: (params?: ExportAdminRestaurantsParams) => readonly ["/api/admin/export/restaurants", ...ExportAdminRestaurantsParams[]];
export declare const getExportAdminRestaurantsQueryOptions: <TData = Awaited<ReturnType<typeof exportAdminRestaurants>>, TError = ErrorType<unknown>>(params?: ExportAdminRestaurantsParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof exportAdminRestaurants>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof exportAdminRestaurants>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ExportAdminRestaurantsQueryResult = NonNullable<Awaited<ReturnType<typeof exportAdminRestaurants>>>;
export type ExportAdminRestaurantsQueryError = ErrorType<unknown>;
/**
 * @summary Export all active restaurants as CSV (super_admin only)
 */
export declare function useExportAdminRestaurants<TData = Awaited<ReturnType<typeof exportAdminRestaurants>>, TError = ErrorType<unknown>>(params?: ExportAdminRestaurantsParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof exportAdminRestaurants>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
/**
 * @summary Export subscription and ad invoices as a merged CSV (super_admin / finance_manager only)
 */
export declare const getExportAdminInvoicesUrl: (params?: ExportAdminInvoicesParams) => string;
export declare const exportAdminInvoices: (params?: ExportAdminInvoicesParams, options?: RequestInit) => Promise<string>;
export declare const getExportAdminInvoicesQueryKey: (params?: ExportAdminInvoicesParams) => readonly ["/api/admin/export/invoices", ...ExportAdminInvoicesParams[]];
export declare const getExportAdminInvoicesQueryOptions: <TData = Awaited<ReturnType<typeof exportAdminInvoices>>, TError = ErrorType<unknown>>(params?: ExportAdminInvoicesParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof exportAdminInvoices>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof exportAdminInvoices>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ExportAdminInvoicesQueryResult = NonNullable<Awaited<ReturnType<typeof exportAdminInvoices>>>;
export type ExportAdminInvoicesQueryError = ErrorType<unknown>;
/**
 * @summary Export subscription and ad invoices as a merged CSV (super_admin / finance_manager only)
 */
export declare function useExportAdminInvoices<TData = Awaited<ReturnType<typeof exportAdminInvoices>>, TError = ErrorType<unknown>>(params?: ExportAdminInvoicesParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof exportAdminInvoices>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
/**
 * @summary Update invoice status (paid/cancelled)
 */
export declare const getUpdateAdInvoiceUrl: (invoiceId: number) => string;
export declare const updateAdInvoice: (invoiceId: number, updateAdInvoiceRequest: UpdateAdInvoiceRequest, options?: RequestInit) => Promise<AdInvoiceWithDetails>;
export declare const getUpdateAdInvoiceMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateAdInvoice>>, TError, {
        invoiceId: number;
        data: BodyType<UpdateAdInvoiceRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof updateAdInvoice>>, TError, {
    invoiceId: number;
    data: BodyType<UpdateAdInvoiceRequest>;
}, TContext>;
export type UpdateAdInvoiceMutationResult = NonNullable<Awaited<ReturnType<typeof updateAdInvoice>>>;
export type UpdateAdInvoiceMutationBody = BodyType<UpdateAdInvoiceRequest>;
export type UpdateAdInvoiceMutationError = ErrorType<unknown>;
/**
 * @summary Update invoice status (paid/cancelled)
 */
export declare const useUpdateAdInvoice: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateAdInvoice>>, TError, {
        invoiceId: number;
        data: BodyType<UpdateAdInvoiceRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof updateAdInvoice>>, TError, {
    invoiceId: number;
    data: BodyType<UpdateAdInvoiceRequest>;
}, TContext>;
/**
 * @summary Delete an ad invoice (super_admin / ads_specialist only)
 */
export declare const getDeleteAdInvoiceUrl: (invoiceId: number) => string;
export declare const deleteAdInvoice: (invoiceId: number, options?: RequestInit) => Promise<OkResponse>;
export declare const getDeleteAdInvoiceMutationOptions: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof deleteAdInvoice>>, TError, {
        invoiceId: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof deleteAdInvoice>>, TError, {
    invoiceId: number;
}, TContext>;
export type DeleteAdInvoiceMutationResult = NonNullable<Awaited<ReturnType<typeof deleteAdInvoice>>>;
export type DeleteAdInvoiceMutationError = ErrorType<void>;
/**
 * @summary Delete an ad invoice (super_admin / ads_specialist only)
 */
export declare const useDeleteAdInvoice: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof deleteAdInvoice>>, TError, {
        invoiceId: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof deleteAdInvoice>>, TError, {
    invoiceId: number;
}, TContext>;
/**
 * @summary Monthly signups and revenue — rolling 12 months by default, or a specific calendar year
 */
export declare const getGetAdminMonthlyStatisticsUrl: (params?: GetAdminMonthlyStatisticsParams) => string;
export declare const getAdminMonthlyStatistics: (params?: GetAdminMonthlyStatisticsParams, options?: RequestInit) => Promise<GetAdminMonthlyStatistics200>;
export declare const getGetAdminMonthlyStatisticsQueryKey: (params?: GetAdminMonthlyStatisticsParams) => readonly ["/api/admin/statistics/monthly", ...GetAdminMonthlyStatisticsParams[]];
export declare const getGetAdminMonthlyStatisticsQueryOptions: <TData = Awaited<ReturnType<typeof getAdminMonthlyStatistics>>, TError = ErrorType<unknown>>(params?: GetAdminMonthlyStatisticsParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getAdminMonthlyStatistics>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getAdminMonthlyStatistics>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetAdminMonthlyStatisticsQueryResult = NonNullable<Awaited<ReturnType<typeof getAdminMonthlyStatistics>>>;
export type GetAdminMonthlyStatisticsQueryError = ErrorType<unknown>;
/**
 * @summary Monthly signups and revenue — rolling 12 months by default, or a specific calendar year
 */
export declare function useGetAdminMonthlyStatistics<TData = Awaited<ReturnType<typeof getAdminMonthlyStatistics>>, TError = ErrorType<unknown>>(params?: GetAdminMonthlyStatisticsParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getAdminMonthlyStatistics>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
/**
 * @summary List all restaurant subscription invoices
 */
export declare const getListSubscriptionInvoicesUrl: (params?: ListSubscriptionInvoicesParams) => string;
export declare const listSubscriptionInvoices: (params?: ListSubscriptionInvoicesParams, options?: RequestInit) => Promise<SubscriptionInvoiceWithDetails[]>;
export declare const getListSubscriptionInvoicesQueryKey: (params?: ListSubscriptionInvoicesParams) => readonly ["/api/admin/subscription-invoices", ...ListSubscriptionInvoicesParams[]];
export declare const getListSubscriptionInvoicesQueryOptions: <TData = Awaited<ReturnType<typeof listSubscriptionInvoices>>, TError = ErrorType<unknown>>(params?: ListSubscriptionInvoicesParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listSubscriptionInvoices>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listSubscriptionInvoices>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListSubscriptionInvoicesQueryResult = NonNullable<Awaited<ReturnType<typeof listSubscriptionInvoices>>>;
export type ListSubscriptionInvoicesQueryError = ErrorType<unknown>;
/**
 * @summary List all restaurant subscription invoices
 */
export declare function useListSubscriptionInvoices<TData = Awaited<ReturnType<typeof listSubscriptionInvoices>>, TError = ErrorType<unknown>>(params?: ListSubscriptionInvoicesParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listSubscriptionInvoices>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
/**
 * @summary Create a subscription invoice for a restaurant
 */
export declare const getCreateSubscriptionInvoiceUrl: () => string;
export declare const createSubscriptionInvoice: (createSubscriptionInvoiceRequest: CreateSubscriptionInvoiceRequest, options?: RequestInit) => Promise<SubscriptionInvoiceWithDetails>;
export declare const getCreateSubscriptionInvoiceMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createSubscriptionInvoice>>, TError, {
        data: BodyType<CreateSubscriptionInvoiceRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof createSubscriptionInvoice>>, TError, {
    data: BodyType<CreateSubscriptionInvoiceRequest>;
}, TContext>;
export type CreateSubscriptionInvoiceMutationResult = NonNullable<Awaited<ReturnType<typeof createSubscriptionInvoice>>>;
export type CreateSubscriptionInvoiceMutationBody = BodyType<CreateSubscriptionInvoiceRequest>;
export type CreateSubscriptionInvoiceMutationError = ErrorType<unknown>;
/**
 * @summary Create a subscription invoice for a restaurant
 */
export declare const useCreateSubscriptionInvoice: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createSubscriptionInvoice>>, TError, {
        data: BodyType<CreateSubscriptionInvoiceRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof createSubscriptionInvoice>>, TError, {
    data: BodyType<CreateSubscriptionInvoiceRequest>;
}, TContext>;
/**
 * @summary Update subscription invoice status (paid/cancelled)
 */
export declare const getUpdateSubscriptionInvoiceUrl: (invoiceId: number) => string;
export declare const updateSubscriptionInvoice: (invoiceId: number, updateSubscriptionInvoiceRequest: UpdateSubscriptionInvoiceRequest, options?: RequestInit) => Promise<SubscriptionInvoiceWithDetails>;
export declare const getUpdateSubscriptionInvoiceMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateSubscriptionInvoice>>, TError, {
        invoiceId: number;
        data: BodyType<UpdateSubscriptionInvoiceRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof updateSubscriptionInvoice>>, TError, {
    invoiceId: number;
    data: BodyType<UpdateSubscriptionInvoiceRequest>;
}, TContext>;
export type UpdateSubscriptionInvoiceMutationResult = NonNullable<Awaited<ReturnType<typeof updateSubscriptionInvoice>>>;
export type UpdateSubscriptionInvoiceMutationBody = BodyType<UpdateSubscriptionInvoiceRequest>;
export type UpdateSubscriptionInvoiceMutationError = ErrorType<unknown>;
/**
 * @summary Update subscription invoice status (paid/cancelled)
 */
export declare const useUpdateSubscriptionInvoice: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateSubscriptionInvoice>>, TError, {
        invoiceId: number;
        data: BodyType<UpdateSubscriptionInvoiceRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof updateSubscriptionInvoice>>, TError, {
    invoiceId: number;
    data: BodyType<UpdateSubscriptionInvoiceRequest>;
}, TContext>;
/**
 * @summary Delete a subscription invoice (super_admin / finance_manager only)
 */
export declare const getDeleteSubscriptionInvoiceUrl: (invoiceId: number) => string;
export declare const deleteSubscriptionInvoice: (invoiceId: number, options?: RequestInit) => Promise<void>;
export declare const getDeleteSubscriptionInvoiceMutationOptions: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof deleteSubscriptionInvoice>>, TError, {
        invoiceId: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof deleteSubscriptionInvoice>>, TError, {
    invoiceId: number;
}, TContext>;
export type DeleteSubscriptionInvoiceMutationResult = NonNullable<Awaited<ReturnType<typeof deleteSubscriptionInvoice>>>;
export type DeleteSubscriptionInvoiceMutationError = ErrorType<void>;
/**
 * @summary Delete a subscription invoice (super_admin / finance_manager only)
 */
export declare const useDeleteSubscriptionInvoice: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof deleteSubscriptionInvoice>>, TError, {
        invoiceId: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof deleteSubscriptionInvoice>>, TError, {
    invoiceId: number;
}, TContext>;
/**
 * @summary Manually create an owner account (super_admin only)
 */
export declare const getCreateAdminOwnerAccountUrl: () => string;
export declare const createAdminOwnerAccount: (createAdminOwnerAccountRequest: CreateAdminOwnerAccountRequest, options?: RequestInit) => Promise<AdminOwnerAccountSummary>;
export declare const getCreateAdminOwnerAccountMutationOptions: <TError = ErrorType<ApiError>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createAdminOwnerAccount>>, TError, {
        data: BodyType<CreateAdminOwnerAccountRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof createAdminOwnerAccount>>, TError, {
    data: BodyType<CreateAdminOwnerAccountRequest>;
}, TContext>;
export type CreateAdminOwnerAccountMutationResult = NonNullable<Awaited<ReturnType<typeof createAdminOwnerAccount>>>;
export type CreateAdminOwnerAccountMutationBody = BodyType<CreateAdminOwnerAccountRequest>;
export type CreateAdminOwnerAccountMutationError = ErrorType<ApiError>;
/**
 * @summary Manually create an owner account (super_admin only)
 */
export declare const useCreateAdminOwnerAccount: <TError = ErrorType<ApiError>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createAdminOwnerAccount>>, TError, {
        data: BodyType<CreateAdminOwnerAccountRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof createAdminOwnerAccount>>, TError, {
    data: BodyType<CreateAdminOwnerAccountRequest>;
}, TContext>;
/**
 * @summary List all owner accounts (admin only)
 */
export declare const getListAdminOwnerAccountsUrl: (params?: ListAdminOwnerAccountsParams) => string;
export declare const listAdminOwnerAccounts: (params?: ListAdminOwnerAccountsParams, options?: RequestInit) => Promise<AdminOwnerAccountSummary[]>;
export declare const getListAdminOwnerAccountsQueryKey: (params?: ListAdminOwnerAccountsParams) => readonly ["/api/admin/owner-accounts", ...ListAdminOwnerAccountsParams[]];
export declare const getListAdminOwnerAccountsQueryOptions: <TData = Awaited<ReturnType<typeof listAdminOwnerAccounts>>, TError = ErrorType<unknown>>(params?: ListAdminOwnerAccountsParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listAdminOwnerAccounts>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listAdminOwnerAccounts>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListAdminOwnerAccountsQueryResult = NonNullable<Awaited<ReturnType<typeof listAdminOwnerAccounts>>>;
export type ListAdminOwnerAccountsQueryError = ErrorType<unknown>;
/**
 * @summary List all owner accounts (admin only)
 */
export declare function useListAdminOwnerAccounts<TData = Awaited<ReturnType<typeof listAdminOwnerAccounts>>, TError = ErrorType<unknown>>(params?: ListAdminOwnerAccountsParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listAdminOwnerAccounts>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
/**
 * @summary Get a single owner account with their restaurants (admin only)
 */
export declare const getGetAdminOwnerAccountUrl: (ownerId: number) => string;
export declare const getAdminOwnerAccount: (ownerId: number, options?: RequestInit) => Promise<AdminOwnerAccountDetail>;
export declare const getGetAdminOwnerAccountQueryKey: (ownerId: number) => readonly [`/api/admin/owner-accounts/${number}`];
export declare const getGetAdminOwnerAccountQueryOptions: <TData = Awaited<ReturnType<typeof getAdminOwnerAccount>>, TError = ErrorType<void>>(ownerId: number, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getAdminOwnerAccount>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getAdminOwnerAccount>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetAdminOwnerAccountQueryResult = NonNullable<Awaited<ReturnType<typeof getAdminOwnerAccount>>>;
export type GetAdminOwnerAccountQueryError = ErrorType<void>;
/**
 * @summary Get a single owner account with their restaurants (admin only)
 */
export declare function useGetAdminOwnerAccount<TData = Awaited<ReturnType<typeof getAdminOwnerAccount>>, TError = ErrorType<void>>(ownerId: number, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getAdminOwnerAccount>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
/**
 * @summary Edit owner account details (super_admin only)
 */
export declare const getUpdateOwnerAccountUrl: (ownerId: number) => string;
export declare const updateOwnerAccount: (ownerId: number, updateAdminOwnerAccountRequest: UpdateAdminOwnerAccountRequest, options?: RequestInit) => Promise<AdminOwnerAccountSummary>;
export declare const getUpdateOwnerAccountMutationOptions: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateOwnerAccount>>, TError, {
        ownerId: number;
        data: BodyType<UpdateAdminOwnerAccountRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof updateOwnerAccount>>, TError, {
    ownerId: number;
    data: BodyType<UpdateAdminOwnerAccountRequest>;
}, TContext>;
export type UpdateOwnerAccountMutationResult = NonNullable<Awaited<ReturnType<typeof updateOwnerAccount>>>;
export type UpdateOwnerAccountMutationBody = BodyType<UpdateAdminOwnerAccountRequest>;
export type UpdateOwnerAccountMutationError = ErrorType<void>;
/**
 * @summary Edit owner account details (super_admin only)
 */
export declare const useUpdateOwnerAccount: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateOwnerAccount>>, TError, {
        ownerId: number;
        data: BodyType<UpdateAdminOwnerAccountRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof updateOwnerAccount>>, TError, {
    ownerId: number;
    data: BodyType<UpdateAdminOwnerAccountRequest>;
}, TContext>;
/**
 * @summary Delete owner account (super_admin only — owner must have no linked branches)
 */
export declare const getDeleteAdminOwnerAccountUrl: (ownerId: number) => string;
export declare const deleteAdminOwnerAccount: (ownerId: number, options?: RequestInit) => Promise<OkResponse>;
export declare const getDeleteAdminOwnerAccountMutationOptions: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof deleteAdminOwnerAccount>>, TError, {
        ownerId: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof deleteAdminOwnerAccount>>, TError, {
    ownerId: number;
}, TContext>;
export type DeleteAdminOwnerAccountMutationResult = NonNullable<Awaited<ReturnType<typeof deleteAdminOwnerAccount>>>;
export type DeleteAdminOwnerAccountMutationError = ErrorType<void>;
/**
 * @summary Delete owner account (super_admin only — owner must have no linked branches)
 */
export declare const useDeleteAdminOwnerAccount: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof deleteAdminOwnerAccount>>, TError, {
        ownerId: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof deleteAdminOwnerAccount>>, TError, {
    ownerId: number;
}, TContext>;
/**
 * @summary Suspend or activate an owner account (super_admin only)
 */
export declare const getToggleOwnerStatusUrl: (ownerId: number) => string;
export declare const toggleOwnerStatus: (ownerId: number, options?: RequestInit) => Promise<AdminOwnerAccountSummary>;
export declare const getToggleOwnerStatusMutationOptions: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof toggleOwnerStatus>>, TError, {
        ownerId: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof toggleOwnerStatus>>, TError, {
    ownerId: number;
}, TContext>;
export type ToggleOwnerStatusMutationResult = NonNullable<Awaited<ReturnType<typeof toggleOwnerStatus>>>;
export type ToggleOwnerStatusMutationError = ErrorType<void>;
/**
 * @summary Suspend or activate an owner account (super_admin only)
 */
export declare const useToggleOwnerStatus: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof toggleOwnerStatus>>, TError, {
        ownerId: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof toggleOwnerStatus>>, TError, {
    ownerId: number;
}, TContext>;
/**
 * @summary Reset an owner's password (super_admin only)
 */
export declare const getResetOwnerPasswordUrl: (ownerId: number) => string;
export declare const resetOwnerPassword: (ownerId: number, resetOwnerPasswordRequest: ResetOwnerPasswordRequest, options?: RequestInit) => Promise<OkResponse>;
export declare const getResetOwnerPasswordMutationOptions: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof resetOwnerPassword>>, TError, {
        ownerId: number;
        data: BodyType<ResetOwnerPasswordRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof resetOwnerPassword>>, TError, {
    ownerId: number;
    data: BodyType<ResetOwnerPasswordRequest>;
}, TContext>;
export type ResetOwnerPasswordMutationResult = NonNullable<Awaited<ReturnType<typeof resetOwnerPassword>>>;
export type ResetOwnerPasswordMutationBody = BodyType<ResetOwnerPasswordRequest>;
export type ResetOwnerPasswordMutationError = ErrorType<void>;
/**
 * @summary Reset an owner's password (super_admin only)
 */
export declare const useResetOwnerPassword: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof resetOwnerPassword>>, TError, {
        ownerId: number;
        data: BodyType<ResetOwnerPasswordRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof resetOwnerPassword>>, TError, {
    ownerId: number;
    data: BodyType<ResetOwnerPasswordRequest>;
}, TContext>;
/**
 * @summary Platform-wide daily analytics (click events) for last N days
 */
export declare const getGetAdminAnalyticsUrl: (params?: GetAdminAnalyticsParams) => string;
export declare const getAdminAnalytics: (params?: GetAdminAnalyticsParams, options?: RequestInit) => Promise<GetAdminAnalytics200>;
export declare const getGetAdminAnalyticsQueryKey: (params?: GetAdminAnalyticsParams) => readonly ["/api/admin/analytics", ...GetAdminAnalyticsParams[]];
export declare const getGetAdminAnalyticsQueryOptions: <TData = Awaited<ReturnType<typeof getAdminAnalytics>>, TError = ErrorType<unknown>>(params?: GetAdminAnalyticsParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getAdminAnalytics>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getAdminAnalytics>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetAdminAnalyticsQueryResult = NonNullable<Awaited<ReturnType<typeof getAdminAnalytics>>>;
export type GetAdminAnalyticsQueryError = ErrorType<unknown>;
/**
 * @summary Platform-wide daily analytics (click events) for last N days
 */
export declare function useGetAdminAnalytics<TData = Awaited<ReturnType<typeof getAdminAnalytics>>, TError = ErrorType<unknown>>(params?: GetAdminAnalyticsParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getAdminAnalytics>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
/**
 * @summary Admin overview metrics and restaurant statuses
 */
export declare const getGetAdminOverviewUrl: (params?: GetAdminOverviewParams) => string;
export declare const getAdminOverview: (params?: GetAdminOverviewParams, options?: RequestInit) => Promise<AdminOverview>;
export declare const getGetAdminOverviewQueryKey: (params?: GetAdminOverviewParams) => readonly ["/api/admin/overview", ...GetAdminOverviewParams[]];
export declare const getGetAdminOverviewQueryOptions: <TData = Awaited<ReturnType<typeof getAdminOverview>>, TError = ErrorType<unknown>>(params?: GetAdminOverviewParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getAdminOverview>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getAdminOverview>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetAdminOverviewQueryResult = NonNullable<Awaited<ReturnType<typeof getAdminOverview>>>;
export type GetAdminOverviewQueryError = ErrorType<unknown>;
/**
 * @summary Admin overview metrics and restaurant statuses
 */
export declare function useGetAdminOverview<TData = Awaited<ReturnType<typeof getAdminOverview>>, TError = ErrorType<unknown>>(params?: GetAdminOverviewParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getAdminOverview>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
/**
 * @summary Paginated list of all restaurants for admin
 */
export declare const getListAdminRestaurantsUrl: (params?: ListAdminRestaurantsParams) => string;
export declare const listAdminRestaurants: (params?: ListAdminRestaurantsParams, options?: RequestInit) => Promise<AdminRestaurantStatus[]>;
export declare const getListAdminRestaurantsQueryKey: (params?: ListAdminRestaurantsParams) => readonly ["/api/admin/restaurants", ...ListAdminRestaurantsParams[]];
export declare const getListAdminRestaurantsQueryOptions: <TData = Awaited<ReturnType<typeof listAdminRestaurants>>, TError = ErrorType<unknown>>(params?: ListAdminRestaurantsParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listAdminRestaurants>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listAdminRestaurants>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListAdminRestaurantsQueryResult = NonNullable<Awaited<ReturnType<typeof listAdminRestaurants>>>;
export type ListAdminRestaurantsQueryError = ErrorType<unknown>;
/**
 * @summary Paginated list of all restaurants for admin
 */
export declare function useListAdminRestaurants<TData = Awaited<ReturnType<typeof listAdminRestaurants>>, TError = ErrorType<unknown>>(params?: ListAdminRestaurantsParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listAdminRestaurants>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
/**
 * @summary Admin create a restaurant directly (super_admin only)
 */
export declare const getAdminCreateRestaurantUrl: () => string;
export declare const adminCreateRestaurant: (adminCreateRestaurantBody: AdminCreateRestaurantBody, options?: RequestInit) => Promise<AdminRestaurantFull>;
export declare const getAdminCreateRestaurantMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof adminCreateRestaurant>>, TError, {
        data: BodyType<AdminCreateRestaurantBody>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof adminCreateRestaurant>>, TError, {
    data: BodyType<AdminCreateRestaurantBody>;
}, TContext>;
export type AdminCreateRestaurantMutationResult = NonNullable<Awaited<ReturnType<typeof adminCreateRestaurant>>>;
export type AdminCreateRestaurantMutationBody = BodyType<AdminCreateRestaurantBody>;
export type AdminCreateRestaurantMutationError = ErrorType<unknown>;
/**
 * @summary Admin create a restaurant directly (super_admin only)
 */
export declare const useAdminCreateRestaurant: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof adminCreateRestaurant>>, TError, {
        data: BodyType<AdminCreateRestaurantBody>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof adminCreateRestaurant>>, TError, {
    data: BodyType<AdminCreateRestaurantBody>;
}, TContext>;
/**
 * @summary Soft-delete (archive) a restaurant
 */
export declare const getDeleteRestaurantUrl: (restaurantId: number, params?: DeleteRestaurantParams) => string;
export declare const deleteRestaurant: (restaurantId: number, params?: DeleteRestaurantParams, options?: RequestInit) => Promise<void>;
export declare const getDeleteRestaurantMutationOptions: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof deleteRestaurant>>, TError, {
        restaurantId: number;
        params?: DeleteRestaurantParams;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof deleteRestaurant>>, TError, {
    restaurantId: number;
    params?: DeleteRestaurantParams;
}, TContext>;
export type DeleteRestaurantMutationResult = NonNullable<Awaited<ReturnType<typeof deleteRestaurant>>>;
export type DeleteRestaurantMutationError = ErrorType<void>;
/**
 * @summary Soft-delete (archive) a restaurant
 */
export declare const useDeleteRestaurant: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof deleteRestaurant>>, TError, {
        restaurantId: number;
        params?: DeleteRestaurantParams;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof deleteRestaurant>>, TError, {
    restaurantId: number;
    params?: DeleteRestaurantParams;
}, TContext>;
/**
 * @summary Admin update of a restaurant's profile fields (super_admin only)
 */
export declare const getAdminUpdateRestaurantProfileUrl: (restaurantId: number) => string;
export declare const adminUpdateRestaurantProfile: (restaurantId: number, adminUpdateRestaurantProfileBody: AdminUpdateRestaurantProfileBody, options?: RequestInit) => Promise<AdminRestaurantFull>;
export declare const getAdminUpdateRestaurantProfileMutationOptions: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof adminUpdateRestaurantProfile>>, TError, {
        restaurantId: number;
        data: BodyType<AdminUpdateRestaurantProfileBody>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof adminUpdateRestaurantProfile>>, TError, {
    restaurantId: number;
    data: BodyType<AdminUpdateRestaurantProfileBody>;
}, TContext>;
export type AdminUpdateRestaurantProfileMutationResult = NonNullable<Awaited<ReturnType<typeof adminUpdateRestaurantProfile>>>;
export type AdminUpdateRestaurantProfileMutationBody = BodyType<AdminUpdateRestaurantProfileBody>;
export type AdminUpdateRestaurantProfileMutationError = ErrorType<void>;
/**
 * @summary Admin update of a restaurant's profile fields (super_admin only)
 */
export declare const useAdminUpdateRestaurantProfile: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof adminUpdateRestaurantProfile>>, TError, {
        restaurantId: number;
        data: BodyType<AdminUpdateRestaurantProfileBody>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof adminUpdateRestaurantProfile>>, TError, {
    restaurantId: number;
    data: BodyType<AdminUpdateRestaurantProfileBody>;
}, TContext>;
/**
 * @summary List all archived (soft-deleted) restaurants with optional filters
 */
export declare const getGetArchivedRestaurantsUrl: (params?: GetArchivedRestaurantsParams) => string;
export declare const getArchivedRestaurants: (params?: GetArchivedRestaurantsParams, options?: RequestInit) => Promise<ArchivedRestaurantItem[]>;
export declare const getGetArchivedRestaurantsQueryKey: (params?: GetArchivedRestaurantsParams) => readonly ["/api/admin/restaurants/archived", ...GetArchivedRestaurantsParams[]];
export declare const getGetArchivedRestaurantsQueryOptions: <TData = Awaited<ReturnType<typeof getArchivedRestaurants>>, TError = ErrorType<unknown>>(params?: GetArchivedRestaurantsParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getArchivedRestaurants>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getArchivedRestaurants>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetArchivedRestaurantsQueryResult = NonNullable<Awaited<ReturnType<typeof getArchivedRestaurants>>>;
export type GetArchivedRestaurantsQueryError = ErrorType<unknown>;
/**
 * @summary List all archived (soft-deleted) restaurants with optional filters
 */
export declare function useGetArchivedRestaurants<TData = Awaited<ReturnType<typeof getArchivedRestaurants>>, TError = ErrorType<unknown>>(params?: GetArchivedRestaurantsParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getArchivedRestaurants>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
/**
 * @summary Restore a soft-deleted (archived) restaurant
 */
export declare const getRestoreRestaurantUrl: (restaurantId: number) => string;
export declare const restoreRestaurant: (restaurantId: number, options?: RequestInit) => Promise<void>;
export declare const getRestoreRestaurantMutationOptions: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof restoreRestaurant>>, TError, {
        restaurantId: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof restoreRestaurant>>, TError, {
    restaurantId: number;
}, TContext>;
export type RestoreRestaurantMutationResult = NonNullable<Awaited<ReturnType<typeof restoreRestaurant>>>;
export type RestoreRestaurantMutationError = ErrorType<void>;
/**
 * @summary Restore a soft-deleted (archived) restaurant
 */
export declare const useRestoreRestaurant: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof restoreRestaurant>>, TError, {
        restaurantId: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof restoreRestaurant>>, TError, {
    restaurantId: number;
}, TContext>;
/**
 * @summary Permanently delete an archived restaurant (hard delete)
 */
export declare const getPermanentDeleteRestaurantUrl: (restaurantId: number) => string;
export declare const permanentDeleteRestaurant: (restaurantId: number, options?: RequestInit) => Promise<void>;
export declare const getPermanentDeleteRestaurantMutationOptions: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof permanentDeleteRestaurant>>, TError, {
        restaurantId: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof permanentDeleteRestaurant>>, TError, {
    restaurantId: number;
}, TContext>;
export type PermanentDeleteRestaurantMutationResult = NonNullable<Awaited<ReturnType<typeof permanentDeleteRestaurant>>>;
export type PermanentDeleteRestaurantMutationError = ErrorType<void>;
/**
 * @summary Permanently delete an archived restaurant (hard delete)
 */
export declare const usePermanentDeleteRestaurant: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof permanentDeleteRestaurant>>, TError, {
        restaurantId: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof permanentDeleteRestaurant>>, TError, {
    restaurantId: number;
}, TContext>;
/**
 * @summary Full restaurant detail for admin (all fields)
 */
export declare const getGetAdminRestaurantFullUrl: (restaurantId: number) => string;
export declare const getAdminRestaurantFull: (restaurantId: number, options?: RequestInit) => Promise<AdminRestaurantFull>;
export declare const getGetAdminRestaurantFullQueryKey: (restaurantId: number) => readonly [`/api/admin/restaurants/${number}/full`];
export declare const getGetAdminRestaurantFullQueryOptions: <TData = Awaited<ReturnType<typeof getAdminRestaurantFull>>, TError = ErrorType<void>>(restaurantId: number, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getAdminRestaurantFull>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getAdminRestaurantFull>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetAdminRestaurantFullQueryResult = NonNullable<Awaited<ReturnType<typeof getAdminRestaurantFull>>>;
export type GetAdminRestaurantFullQueryError = ErrorType<void>;
/**
 * @summary Full restaurant detail for admin (all fields)
 */
export declare function useGetAdminRestaurantFull<TData = Awaited<ReturnType<typeof getAdminRestaurantFull>>, TError = ErrorType<void>>(restaurantId: number, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getAdminRestaurantFull>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
/**
 * @summary Create a meal package for a restaurant (super_admin, verifier)
 */
export declare const getAdminCreateRestaurantPackageUrl: (restaurantId: number) => string;
export declare const adminCreateRestaurantPackage: (restaurantId: number, createMealPackageRequest: CreateMealPackageRequest, options?: RequestInit) => Promise<MealPackage>;
export declare const getAdminCreateRestaurantPackageMutationOptions: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof adminCreateRestaurantPackage>>, TError, {
        restaurantId: number;
        data: BodyType<CreateMealPackageRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof adminCreateRestaurantPackage>>, TError, {
    restaurantId: number;
    data: BodyType<CreateMealPackageRequest>;
}, TContext>;
export type AdminCreateRestaurantPackageMutationResult = NonNullable<Awaited<ReturnType<typeof adminCreateRestaurantPackage>>>;
export type AdminCreateRestaurantPackageMutationBody = BodyType<CreateMealPackageRequest>;
export type AdminCreateRestaurantPackageMutationError = ErrorType<void>;
/**
 * @summary Create a meal package for a restaurant (super_admin, verifier)
 */
export declare const useAdminCreateRestaurantPackage: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof adminCreateRestaurantPackage>>, TError, {
        restaurantId: number;
        data: BodyType<CreateMealPackageRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof adminCreateRestaurantPackage>>, TError, {
    restaurantId: number;
    data: BodyType<CreateMealPackageRequest>;
}, TContext>;
/**
 * @summary Update a meal package (super_admin, verifier)
 */
export declare const getAdminUpdateRestaurantPackageUrl: (restaurantId: number, packageId: number) => string;
export declare const adminUpdateRestaurantPackage: (restaurantId: number, packageId: number, updateMealPackageRequest: UpdateMealPackageRequest, options?: RequestInit) => Promise<MealPackage>;
export declare const getAdminUpdateRestaurantPackageMutationOptions: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof adminUpdateRestaurantPackage>>, TError, {
        restaurantId: number;
        packageId: number;
        data: BodyType<UpdateMealPackageRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof adminUpdateRestaurantPackage>>, TError, {
    restaurantId: number;
    packageId: number;
    data: BodyType<UpdateMealPackageRequest>;
}, TContext>;
export type AdminUpdateRestaurantPackageMutationResult = NonNullable<Awaited<ReturnType<typeof adminUpdateRestaurantPackage>>>;
export type AdminUpdateRestaurantPackageMutationBody = BodyType<UpdateMealPackageRequest>;
export type AdminUpdateRestaurantPackageMutationError = ErrorType<void>;
/**
 * @summary Update a meal package (super_admin, verifier)
 */
export declare const useAdminUpdateRestaurantPackage: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof adminUpdateRestaurantPackage>>, TError, {
        restaurantId: number;
        packageId: number;
        data: BodyType<UpdateMealPackageRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof adminUpdateRestaurantPackage>>, TError, {
    restaurantId: number;
    packageId: number;
    data: BodyType<UpdateMealPackageRequest>;
}, TContext>;
/**
 * @summary Permanently delete a meal package (super_admin only)
 */
export declare const getAdminDeleteRestaurantPackageUrl: (restaurantId: number, packageId: number) => string;
export declare const adminDeleteRestaurantPackage: (restaurantId: number, packageId: number, options?: RequestInit) => Promise<void>;
export declare const getAdminDeleteRestaurantPackageMutationOptions: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof adminDeleteRestaurantPackage>>, TError, {
        restaurantId: number;
        packageId: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof adminDeleteRestaurantPackage>>, TError, {
    restaurantId: number;
    packageId: number;
}, TContext>;
export type AdminDeleteRestaurantPackageMutationResult = NonNullable<Awaited<ReturnType<typeof adminDeleteRestaurantPackage>>>;
export type AdminDeleteRestaurantPackageMutationError = ErrorType<void>;
/**
 * @summary Permanently delete a meal package (super_admin only)
 */
export declare const useAdminDeleteRestaurantPackage: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof adminDeleteRestaurantPackage>>, TError, {
        restaurantId: number;
        packageId: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof adminDeleteRestaurantPackage>>, TError, {
    restaurantId: number;
    packageId: number;
}, TContext>;
/**
 * @summary Reset a restaurant's rating and rating count to zero (super_admin only)
 */
export declare const getResetRestaurantRatingUrl: (restaurantId: number) => string;
export declare const resetRestaurantRating: (restaurantId: number, options?: RequestInit) => Promise<void>;
export declare const getResetRestaurantRatingMutationOptions: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof resetRestaurantRating>>, TError, {
        restaurantId: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof resetRestaurantRating>>, TError, {
    restaurantId: number;
}, TContext>;
export type ResetRestaurantRatingMutationResult = NonNullable<Awaited<ReturnType<typeof resetRestaurantRating>>>;
export type ResetRestaurantRatingMutationError = ErrorType<void>;
/**
 * @summary Reset a restaurant's rating and rating count to zero (super_admin only)
 */
export declare const useResetRestaurantRating: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof resetRestaurantRating>>, TError, {
        restaurantId: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof resetRestaurantRating>>, TError, {
    restaurantId: number;
}, TContext>;
/**
 * @summary Clear the requiresReApproval flag without changing approval status
 */
export declare const getClearRestaurantReapprovalUrl: (restaurantId: number) => string;
export declare const clearRestaurantReapproval: (restaurantId: number, options?: RequestInit) => Promise<ClearRestaurantReapproval200>;
export declare const getClearRestaurantReapprovalMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof clearRestaurantReapproval>>, TError, {
        restaurantId: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof clearRestaurantReapproval>>, TError, {
    restaurantId: number;
}, TContext>;
export type ClearRestaurantReapprovalMutationResult = NonNullable<Awaited<ReturnType<typeof clearRestaurantReapproval>>>;
export type ClearRestaurantReapprovalMutationError = ErrorType<unknown>;
/**
 * @summary Clear the requiresReApproval flag without changing approval status
 */
export declare const useClearRestaurantReapproval: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof clearRestaurantReapproval>>, TError, {
        restaurantId: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof clearRestaurantReapproval>>, TError, {
    restaurantId: number;
}, TContext>;
/**
 * @summary Approve or hide a restaurant
 */
export declare const getUpdateRestaurantApprovalUrl: (restaurantId: number) => string;
export declare const updateRestaurantApproval: (restaurantId: number, updateApprovalRequest: UpdateApprovalRequest, options?: RequestInit) => Promise<RestaurantDetail>;
export declare const getUpdateRestaurantApprovalMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateRestaurantApproval>>, TError, {
        restaurantId: number;
        data: BodyType<UpdateApprovalRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof updateRestaurantApproval>>, TError, {
    restaurantId: number;
    data: BodyType<UpdateApprovalRequest>;
}, TContext>;
export type UpdateRestaurantApprovalMutationResult = NonNullable<Awaited<ReturnType<typeof updateRestaurantApproval>>>;
export type UpdateRestaurantApprovalMutationBody = BodyType<UpdateApprovalRequest>;
export type UpdateRestaurantApprovalMutationError = ErrorType<unknown>;
/**
 * @summary Approve or hide a restaurant
 */
export declare const useUpdateRestaurantApproval: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateRestaurantApproval>>, TError, {
        restaurantId: number;
        data: BodyType<UpdateApprovalRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof updateRestaurantApproval>>, TError, {
    restaurantId: number;
    data: BodyType<UpdateApprovalRequest>;
}, TContext>;
/**
 * @summary Send a one-time verification code to a visitor phone
 */
export declare const getRequestVisitorOtpUrl: () => string;
export declare const requestVisitorOtp: (visitorOtpRequest: VisitorOtpRequest, options?: RequestInit) => Promise<VisitorOtpResponse>;
export declare const getRequestVisitorOtpMutationOptions: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof requestVisitorOtp>>, TError, {
        data: BodyType<VisitorOtpRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof requestVisitorOtp>>, TError, {
    data: BodyType<VisitorOtpRequest>;
}, TContext>;
export type RequestVisitorOtpMutationResult = NonNullable<Awaited<ReturnType<typeof requestVisitorOtp>>>;
export type RequestVisitorOtpMutationBody = BodyType<VisitorOtpRequest>;
export type RequestVisitorOtpMutationError = ErrorType<void>;
/**
 * @summary Send a one-time verification code to a visitor phone
 */
export declare const useRequestVisitorOtp: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof requestVisitorOtp>>, TError, {
        data: BodyType<VisitorOtpRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof requestVisitorOtp>>, TError, {
    data: BodyType<VisitorOtpRequest>;
}, TContext>;
/**
 * @summary Verify a visitor phone and create a visitor session
 */
export declare const getVerifyVisitorOtpUrl: () => string;
export declare const verifyVisitorOtp: (visitorOtpVerifyRequest: VisitorOtpVerifyRequest, options?: RequestInit) => Promise<VisitorSession>;
export declare const getVerifyVisitorOtpMutationOptions: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof verifyVisitorOtp>>, TError, {
        data: BodyType<VisitorOtpVerifyRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof verifyVisitorOtp>>, TError, {
    data: BodyType<VisitorOtpVerifyRequest>;
}, TContext>;
export type VerifyVisitorOtpMutationResult = NonNullable<Awaited<ReturnType<typeof verifyVisitorOtp>>>;
export type VerifyVisitorOtpMutationBody = BodyType<VisitorOtpVerifyRequest>;
export type VerifyVisitorOtpMutationError = ErrorType<void>;
/**
 * @summary Verify a visitor phone and create a visitor session
 */
export declare const useVerifyVisitorOtp: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof verifyVisitorOtp>>, TError, {
        data: BodyType<VisitorOtpVerifyRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof verifyVisitorOtp>>, TError, {
    data: BodyType<VisitorOtpVerifyRequest>;
}, TContext>;
/**
 * @summary Get the current verified visitor
 */
export declare const getGetVisitorMeUrl: () => string;
export declare const getVisitorMe: (options?: RequestInit) => Promise<VisitorSession>;
export declare const getGetVisitorMeQueryKey: () => readonly ["/api/visitor/me"];
export declare const getGetVisitorMeQueryOptions: <TData = Awaited<ReturnType<typeof getVisitorMe>>, TError = ErrorType<void>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getVisitorMe>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getVisitorMe>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetVisitorMeQueryResult = NonNullable<Awaited<ReturnType<typeof getVisitorMe>>>;
export type GetVisitorMeQueryError = ErrorType<void>;
/**
 * @summary Get the current verified visitor
 */
export declare function useGetVisitorMe<TData = Awaited<ReturnType<typeof getVisitorMe>>, TError = ErrorType<void>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getVisitorMe>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
/**
 * @summary List restaurant IDs saved by the current visitor
 */
export declare const getListVisitorFavoritesUrl: () => string;
export declare const listVisitorFavorites: (options?: RequestInit) => Promise<VisitorFavoritesResponse>;
export declare const getListVisitorFavoritesQueryKey: () => readonly ["/api/visitor/favorites"];
export declare const getListVisitorFavoritesQueryOptions: <TData = Awaited<ReturnType<typeof listVisitorFavorites>>, TError = ErrorType<void>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listVisitorFavorites>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listVisitorFavorites>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListVisitorFavoritesQueryResult = NonNullable<Awaited<ReturnType<typeof listVisitorFavorites>>>;
export type ListVisitorFavoritesQueryError = ErrorType<void>;
/**
 * @summary List restaurant IDs saved by the current visitor
 */
export declare function useListVisitorFavorites<TData = Awaited<ReturnType<typeof listVisitorFavorites>>, TError = ErrorType<void>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listVisitorFavorites>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
/**
 * @summary Save a restaurant for the current visitor
 */
export declare const getAddVisitorFavoriteUrl: (restaurantId: number) => string;
export declare const addVisitorFavorite: (restaurantId: number, options?: RequestInit) => Promise<VisitorFavoriteResponse>;
export declare const getAddVisitorFavoriteMutationOptions: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof addVisitorFavorite>>, TError, {
        restaurantId: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof addVisitorFavorite>>, TError, {
    restaurantId: number;
}, TContext>;
export type AddVisitorFavoriteMutationResult = NonNullable<Awaited<ReturnType<typeof addVisitorFavorite>>>;
export type AddVisitorFavoriteMutationError = ErrorType<void>;
/**
 * @summary Save a restaurant for the current visitor
 */
export declare const useAddVisitorFavorite: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof addVisitorFavorite>>, TError, {
        restaurantId: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof addVisitorFavorite>>, TError, {
    restaurantId: number;
}, TContext>;
/**
 * @summary Remove a restaurant from the current visitor's favorites
 */
export declare const getRemoveVisitorFavoriteUrl: (restaurantId: number) => string;
export declare const removeVisitorFavorite: (restaurantId: number, options?: RequestInit) => Promise<void>;
export declare const getRemoveVisitorFavoriteMutationOptions: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof removeVisitorFavorite>>, TError, {
        restaurantId: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof removeVisitorFavorite>>, TError, {
    restaurantId: number;
}, TContext>;
export type RemoveVisitorFavoriteMutationResult = NonNullable<Awaited<ReturnType<typeof removeVisitorFavorite>>>;
export type RemoveVisitorFavoriteMutationError = ErrorType<void>;
/**
 * @summary Remove a restaurant from the current visitor's favorites
 */
export declare const useRemoveVisitorFavorite: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof removeVisitorFavorite>>, TError, {
        restaurantId: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof removeVisitorFavorite>>, TError, {
    restaurantId: number;
}, TContext>;
/**
 * @summary Submit a complaint, suggestion, or content report
 */
export declare const getCreateVisitorReportUrl: () => string;
export declare const createVisitorReport: (visitorReportInput: VisitorReportInput, options?: RequestInit) => Promise<VisitorReport>;
export declare const getCreateVisitorReportMutationOptions: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createVisitorReport>>, TError, {
        data: BodyType<VisitorReportInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof createVisitorReport>>, TError, {
    data: BodyType<VisitorReportInput>;
}, TContext>;
export type CreateVisitorReportMutationResult = NonNullable<Awaited<ReturnType<typeof createVisitorReport>>>;
export type CreateVisitorReportMutationBody = BodyType<VisitorReportInput>;
export type CreateVisitorReportMutationError = ErrorType<void>;
/**
 * @summary Submit a complaint, suggestion, or content report
 */
export declare const useCreateVisitorReport: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createVisitorReport>>, TError, {
        data: BodyType<VisitorReportInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof createVisitorReport>>, TError, {
    data: BodyType<VisitorReportInput>;
}, TContext>;
/**
 * @summary List visitor complaints and reports
 */
export declare const getListAdminVisitorReportsUrl: (params?: ListAdminVisitorReportsParams) => string;
export declare const listAdminVisitorReports: (params?: ListAdminVisitorReportsParams, options?: RequestInit) => Promise<VisitorReport[]>;
export declare const getListAdminVisitorReportsQueryKey: (params?: ListAdminVisitorReportsParams) => readonly ["/api/admin/visitor-reports", ...ListAdminVisitorReportsParams[]];
export declare const getListAdminVisitorReportsQueryOptions: <TData = Awaited<ReturnType<typeof listAdminVisitorReports>>, TError = ErrorType<void>>(params?: ListAdminVisitorReportsParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listAdminVisitorReports>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listAdminVisitorReports>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListAdminVisitorReportsQueryResult = NonNullable<Awaited<ReturnType<typeof listAdminVisitorReports>>>;
export type ListAdminVisitorReportsQueryError = ErrorType<void>;
/**
 * @summary List visitor complaints and reports
 */
export declare function useListAdminVisitorReports<TData = Awaited<ReturnType<typeof listAdminVisitorReports>>, TError = ErrorType<void>>(params?: ListAdminVisitorReportsParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listAdminVisitorReports>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
/**
 * @summary Update the status of a visitor report
 */
export declare const getUpdateAdminVisitorReportUrl: (reportId: number) => string;
export declare const updateAdminVisitorReport: (reportId: number, visitorReportUpdate: VisitorReportUpdate, options?: RequestInit) => Promise<VisitorReport>;
export declare const getUpdateAdminVisitorReportMutationOptions: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateAdminVisitorReport>>, TError, {
        reportId: number;
        data: BodyType<VisitorReportUpdate>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof updateAdminVisitorReport>>, TError, {
    reportId: number;
    data: BodyType<VisitorReportUpdate>;
}, TContext>;
export type UpdateAdminVisitorReportMutationResult = NonNullable<Awaited<ReturnType<typeof updateAdminVisitorReport>>>;
export type UpdateAdminVisitorReportMutationBody = BodyType<VisitorReportUpdate>;
export type UpdateAdminVisitorReportMutationError = ErrorType<void>;
/**
 * @summary Update the status of a visitor report
 */
export declare const useUpdateAdminVisitorReport: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateAdminVisitorReport>>, TError, {
        reportId: number;
        data: BodyType<VisitorReportUpdate>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof updateAdminVisitorReport>>, TError, {
    reportId: number;
    data: BodyType<VisitorReportUpdate>;
}, TContext>;
/**
 * @deprecated
 * @summary Disabled legacy direct-upload endpoint
 */
export declare const getRequestUploadUrlUrl: () => string;
export declare const requestUploadUrl: (options?: RequestInit) => Promise<unknown>;
export declare const getRequestUploadUrlMutationOptions: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof requestUploadUrl>>, TError, void, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof requestUploadUrl>>, TError, void, TContext>;
export type RequestUploadUrlMutationResult = NonNullable<Awaited<ReturnType<typeof requestUploadUrl>>>;
export type RequestUploadUrlMutationError = ErrorType<void>;
/**
 * @deprecated
 * @summary Disabled legacy direct-upload endpoint
 */
export declare const useRequestUploadUrl: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof requestUploadUrl>>, TError, void, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof requestUploadUrl>>, TError, void, TContext>;
/**
 * @summary Upload a bounded, signature-validated raster image
 */
export declare const getUploadValidatedImageUrl: () => string;
export declare const uploadValidatedImage: (uploadValidatedImageBody: Blob, options?: RequestInit) => Promise<UploadValidatedImage201>;
export declare const getUploadValidatedImageMutationOptions: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof uploadValidatedImage>>, TError, {
        data: BodyType<Blob>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof uploadValidatedImage>>, TError, {
    data: BodyType<Blob>;
}, TContext>;
export type UploadValidatedImageMutationResult = NonNullable<Awaited<ReturnType<typeof uploadValidatedImage>>>;
export type UploadValidatedImageMutationBody = BodyType<Blob>;
export type UploadValidatedImageMutationError = ErrorType<void>;
/**
 * @summary Upload a bounded, signature-validated raster image
 */
export declare const useUploadValidatedImage: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof uploadValidatedImage>>, TError, {
        data: BodyType<Blob>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof uploadValidatedImage>>, TError, {
    data: BodyType<Blob>;
}, TContext>;
/**
 * @summary Serve an object entity
 */
export declare const getGetStorageObjectUrl: (objectPath: string) => string;
export declare const getStorageObject: (objectPath: string, options?: RequestInit) => Promise<Blob>;
export declare const getGetStorageObjectQueryKey: (objectPath: string) => readonly [`/api/storage/objects/${string}`];
export declare const getGetStorageObjectQueryOptions: <TData = Awaited<ReturnType<typeof getStorageObject>>, TError = ErrorType<unknown>>(objectPath: string, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getStorageObject>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getStorageObject>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetStorageObjectQueryResult = NonNullable<Awaited<ReturnType<typeof getStorageObject>>>;
export type GetStorageObjectQueryError = ErrorType<unknown>;
/**
 * @summary Serve an object entity
 */
export declare function useGetStorageObject<TData = Awaited<ReturnType<typeof getStorageObject>>, TError = ErrorType<unknown>>(objectPath: string, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getStorageObject>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
/**
 * @summary List messages for the logged-in owner's branches
 */
export declare const getListOwnerMessagesUrl: (params?: ListOwnerMessagesParams) => string;
export declare const listOwnerMessages: (params?: ListOwnerMessagesParams, options?: RequestInit) => Promise<BranchMessage[]>;
export declare const getListOwnerMessagesQueryKey: (params?: ListOwnerMessagesParams) => readonly ["/api/owner/messages", ...ListOwnerMessagesParams[]];
export declare const getListOwnerMessagesQueryOptions: <TData = Awaited<ReturnType<typeof listOwnerMessages>>, TError = ErrorType<unknown>>(params?: ListOwnerMessagesParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listOwnerMessages>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listOwnerMessages>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListOwnerMessagesQueryResult = NonNullable<Awaited<ReturnType<typeof listOwnerMessages>>>;
export type ListOwnerMessagesQueryError = ErrorType<unknown>;
/**
 * @summary List messages for the logged-in owner's branches
 */
export declare function useListOwnerMessages<TData = Awaited<ReturnType<typeof listOwnerMessages>>, TError = ErrorType<unknown>>(params?: ListOwnerMessagesParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listOwnerMessages>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
/**
 * @summary Send a message from a branch to admin
 */
export declare const getSendOwnerMessageUrl: () => string;
export declare const sendOwnerMessage: (sendMessageRequest: SendMessageRequest, options?: RequestInit) => Promise<OwnerToAdminMessage>;
export declare const getSendOwnerMessageMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof sendOwnerMessage>>, TError, {
        data: BodyType<SendMessageRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof sendOwnerMessage>>, TError, {
    data: BodyType<SendMessageRequest>;
}, TContext>;
export type SendOwnerMessageMutationResult = NonNullable<Awaited<ReturnType<typeof sendOwnerMessage>>>;
export type SendOwnerMessageMutationBody = BodyType<SendMessageRequest>;
export type SendOwnerMessageMutationError = ErrorType<unknown>;
/**
 * @summary Send a message from a branch to admin
 */
export declare const useSendOwnerMessage: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof sendOwnerMessage>>, TError, {
        data: BodyType<SendMessageRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof sendOwnerMessage>>, TError, {
    data: BodyType<SendMessageRequest>;
}, TContext>;
/**
 * @summary List messages sent by the owner to admin
 */
export declare const getListOwnerSentMessagesUrl: () => string;
export declare const listOwnerSentMessages: (options?: RequestInit) => Promise<OwnerToAdminMessage[]>;
export declare const getListOwnerSentMessagesQueryKey: () => readonly ["/api/owner/sent-messages"];
export declare const getListOwnerSentMessagesQueryOptions: <TData = Awaited<ReturnType<typeof listOwnerSentMessages>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listOwnerSentMessages>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listOwnerSentMessages>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListOwnerSentMessagesQueryResult = NonNullable<Awaited<ReturnType<typeof listOwnerSentMessages>>>;
export type ListOwnerSentMessagesQueryError = ErrorType<unknown>;
/**
 * @summary List messages sent by the owner to admin
 */
export declare function useListOwnerSentMessages<TData = Awaited<ReturnType<typeof listOwnerSentMessages>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listOwnerSentMessages>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
/**
 * @summary Owner account overview stats
 */
export declare const getGetOwnerOverviewUrl: () => string;
export declare const getOwnerOverview: (options?: RequestInit) => Promise<GetOwnerOverview200>;
export declare const getGetOwnerOverviewQueryKey: () => readonly ["/api/owner/overview"];
export declare const getGetOwnerOverviewQueryOptions: <TData = Awaited<ReturnType<typeof getOwnerOverview>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getOwnerOverview>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getOwnerOverview>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetOwnerOverviewQueryResult = NonNullable<Awaited<ReturnType<typeof getOwnerOverview>>>;
export type GetOwnerOverviewQueryError = ErrorType<unknown>;
/**
 * @summary Owner account overview stats
 */
export declare function useGetOwnerOverview<TData = Awaited<ReturnType<typeof getOwnerOverview>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getOwnerOverview>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
/**
 * @summary Mark all branch messages as read
 */
export declare const getMarkAllMessagesReadUrl: (params?: MarkAllMessagesReadParams) => string;
export declare const markAllMessagesRead: (params?: MarkAllMessagesReadParams, options?: RequestInit) => Promise<MarkAllMessagesRead200>;
export declare const getMarkAllMessagesReadMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof markAllMessagesRead>>, TError, {
        params?: MarkAllMessagesReadParams;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof markAllMessagesRead>>, TError, {
    params?: MarkAllMessagesReadParams;
}, TContext>;
export type MarkAllMessagesReadMutationResult = NonNullable<Awaited<ReturnType<typeof markAllMessagesRead>>>;
export type MarkAllMessagesReadMutationError = ErrorType<unknown>;
/**
 * @summary Mark all branch messages as read
 */
export declare const useMarkAllMessagesRead: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof markAllMessagesRead>>, TError, {
        params?: MarkAllMessagesReadParams;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof markAllMessagesRead>>, TError, {
    params?: MarkAllMessagesReadParams;
}, TContext>;
/**
 * @summary Mark a message as read
 */
export declare const getMarkMessageReadUrl: (messageId: number) => string;
export declare const markMessageRead: (messageId: number, options?: RequestInit) => Promise<BranchMessage>;
export declare const getMarkMessageReadMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof markMessageRead>>, TError, {
        messageId: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof markMessageRead>>, TError, {
    messageId: number;
}, TContext>;
export type MarkMessageReadMutationResult = NonNullable<Awaited<ReturnType<typeof markMessageRead>>>;
export type MarkMessageReadMutationError = ErrorType<unknown>;
/**
 * @summary Mark a message as read
 */
export declare const useMarkMessageRead: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof markMessageRead>>, TError, {
        messageId: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof markMessageRead>>, TError, {
    messageId: number;
}, TContext>;
/**
 * @summary List all invoices (subscription + ad) for the owner's branches
 */
export declare const getListOwnerInvoicesUrl: (params?: ListOwnerInvoicesParams) => string;
export declare const listOwnerInvoices: (params?: ListOwnerInvoicesParams, options?: RequestInit) => Promise<OwnerInvoiceItem[]>;
export declare const getListOwnerInvoicesQueryKey: (params?: ListOwnerInvoicesParams) => readonly ["/api/owner/invoices", ...ListOwnerInvoicesParams[]];
export declare const getListOwnerInvoicesQueryOptions: <TData = Awaited<ReturnType<typeof listOwnerInvoices>>, TError = ErrorType<unknown>>(params?: ListOwnerInvoicesParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listOwnerInvoices>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listOwnerInvoices>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListOwnerInvoicesQueryResult = NonNullable<Awaited<ReturnType<typeof listOwnerInvoices>>>;
export type ListOwnerInvoicesQueryError = ErrorType<unknown>;
/**
 * @summary List all invoices (subscription + ad) for the owner's branches
 */
export declare function useListOwnerInvoices<TData = Awaited<ReturnType<typeof listOwnerInvoices>>, TError = ErrorType<unknown>>(params?: ListOwnerInvoicesParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listOwnerInvoices>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
/**
 * @summary Mark all unread owner messages as read
 */
export declare const getMarkAllInboxReadUrl: () => string;
export declare const markAllInboxRead: (options?: RequestInit) => Promise<MarkAllInboxRead200>;
export declare const getMarkAllInboxReadMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof markAllInboxRead>>, TError, void, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof markAllInboxRead>>, TError, void, TContext>;
export type MarkAllInboxReadMutationResult = NonNullable<Awaited<ReturnType<typeof markAllInboxRead>>>;
export type MarkAllInboxReadMutationError = ErrorType<unknown>;
/**
 * @summary Mark all unread owner messages as read
 */
export declare const useMarkAllInboxRead: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof markAllInboxRead>>, TError, void, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof markAllInboxRead>>, TError, void, TContext>;
/**
 * @summary List messages sent by owners to admin
 */
export declare const getListAdminInboxUrl: (params?: ListAdminInboxParams) => string;
export declare const listAdminInbox: (params?: ListAdminInboxParams, options?: RequestInit) => Promise<OwnerToAdminMessage[]>;
export declare const getListAdminInboxQueryKey: (params?: ListAdminInboxParams) => readonly ["/api/admin/messages/inbox", ...ListAdminInboxParams[]];
export declare const getListAdminInboxQueryOptions: <TData = Awaited<ReturnType<typeof listAdminInbox>>, TError = ErrorType<unknown>>(params?: ListAdminInboxParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listAdminInbox>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listAdminInbox>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListAdminInboxQueryResult = NonNullable<Awaited<ReturnType<typeof listAdminInbox>>>;
export type ListAdminInboxQueryError = ErrorType<unknown>;
/**
 * @summary List messages sent by owners to admin
 */
export declare function useListAdminInbox<TData = Awaited<ReturnType<typeof listAdminInbox>>, TError = ErrorType<unknown>>(params?: ListAdminInboxParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listAdminInbox>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
/**
 * @summary Mark an owner message as read
 */
export declare const getMarkInboxMessageReadUrl: (messageId: number) => string;
export declare const markInboxMessageRead: (messageId: number, options?: RequestInit) => Promise<OwnerToAdminMessage>;
export declare const getMarkInboxMessageReadMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof markInboxMessageRead>>, TError, {
        messageId: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof markInboxMessageRead>>, TError, {
    messageId: number;
}, TContext>;
export type MarkInboxMessageReadMutationResult = NonNullable<Awaited<ReturnType<typeof markInboxMessageRead>>>;
export type MarkInboxMessageReadMutationError = ErrorType<unknown>;
/**
 * @summary Mark an owner message as read
 */
export declare const useMarkInboxMessageRead: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof markInboxMessageRead>>, TError, {
        messageId: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof markInboxMessageRead>>, TError, {
    messageId: number;
}, TContext>;
/**
 * @summary Delete a branch message
 */
export declare const getDeleteAdminMessageUrl: (messageId: number) => string;
export declare const deleteAdminMessage: (messageId: number, options?: RequestInit) => Promise<void>;
export declare const getDeleteAdminMessageMutationOptions: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof deleteAdminMessage>>, TError, {
        messageId: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof deleteAdminMessage>>, TError, {
    messageId: number;
}, TContext>;
export type DeleteAdminMessageMutationResult = NonNullable<Awaited<ReturnType<typeof deleteAdminMessage>>>;
export type DeleteAdminMessageMutationError = ErrorType<void>;
/**
 * @summary Delete a branch message
 */
export declare const useDeleteAdminMessage: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof deleteAdminMessage>>, TError, {
        messageId: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof deleteAdminMessage>>, TError, {
    messageId: number;
}, TContext>;
/**
 * @summary List all branch messages
 */
export declare const getListAdminMessagesUrl: (params?: ListAdminMessagesParams) => string;
export declare const listAdminMessages: (params?: ListAdminMessagesParams, options?: RequestInit) => Promise<BranchMessage[]>;
export declare const getListAdminMessagesQueryKey: (params?: ListAdminMessagesParams) => readonly ["/api/admin/messages", ...ListAdminMessagesParams[]];
export declare const getListAdminMessagesQueryOptions: <TData = Awaited<ReturnType<typeof listAdminMessages>>, TError = ErrorType<unknown>>(params?: ListAdminMessagesParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listAdminMessages>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listAdminMessages>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListAdminMessagesQueryResult = NonNullable<Awaited<ReturnType<typeof listAdminMessages>>>;
export type ListAdminMessagesQueryError = ErrorType<unknown>;
/**
 * @summary List all branch messages
 */
export declare function useListAdminMessages<TData = Awaited<ReturnType<typeof listAdminMessages>>, TError = ErrorType<unknown>>(params?: ListAdminMessagesParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listAdminMessages>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
/**
 * @summary Send a message to a restaurant branch
 */
export declare const getSendAdminMessageUrl: () => string;
export declare const sendAdminMessage: (sendMessageRequest: SendMessageRequest, options?: RequestInit) => Promise<BranchMessage>;
export declare const getSendAdminMessageMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof sendAdminMessage>>, TError, {
        data: BodyType<SendMessageRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof sendAdminMessage>>, TError, {
    data: BodyType<SendMessageRequest>;
}, TContext>;
export type SendAdminMessageMutationResult = NonNullable<Awaited<ReturnType<typeof sendAdminMessage>>>;
export type SendAdminMessageMutationBody = BodyType<SendMessageRequest>;
export type SendAdminMessageMutationError = ErrorType<unknown>;
/**
 * @summary Send a message to a restaurant branch
 */
export declare const useSendAdminMessage: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof sendAdminMessage>>, TError, {
        data: BodyType<SendMessageRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof sendAdminMessage>>, TError, {
    data: BodyType<SendMessageRequest>;
}, TContext>;
/**
 * @summary Update internal admin notes for a restaurant
 */
export declare const getUpdateRestaurantAdminNotesUrl: (restaurantId: number) => string;
export declare const updateRestaurantAdminNotes: (restaurantId: number, updateRestaurantAdminNotesBody: UpdateRestaurantAdminNotesBody, options?: RequestInit) => Promise<UpdateRestaurantAdminNotes200>;
export declare const getUpdateRestaurantAdminNotesMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateRestaurantAdminNotes>>, TError, {
        restaurantId: number;
        data: BodyType<UpdateRestaurantAdminNotesBody>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof updateRestaurantAdminNotes>>, TError, {
    restaurantId: number;
    data: BodyType<UpdateRestaurantAdminNotesBody>;
}, TContext>;
export type UpdateRestaurantAdminNotesMutationResult = NonNullable<Awaited<ReturnType<typeof updateRestaurantAdminNotes>>>;
export type UpdateRestaurantAdminNotesMutationBody = BodyType<UpdateRestaurantAdminNotesBody>;
export type UpdateRestaurantAdminNotesMutationError = ErrorType<unknown>;
/**
 * @summary Update internal admin notes for a restaurant
 */
export declare const useUpdateRestaurantAdminNotes: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateRestaurantAdminNotes>>, TError, {
        restaurantId: number;
        data: BodyType<UpdateRestaurantAdminNotesBody>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof updateRestaurantAdminNotes>>, TError, {
    restaurantId: number;
    data: BodyType<UpdateRestaurantAdminNotesBody>;
}, TContext>;
/**
 * @summary Update restaurant subscription
 */
export declare const getUpdateRestaurantSubscriptionUrl: (restaurantId: number) => string;
export declare const updateRestaurantSubscription: (restaurantId: number, updateSubscriptionRequest: UpdateSubscriptionRequest, options?: RequestInit) => Promise<RestaurantDetail>;
export declare const getUpdateRestaurantSubscriptionMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateRestaurantSubscription>>, TError, {
        restaurantId: number;
        data: BodyType<UpdateSubscriptionRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof updateRestaurantSubscription>>, TError, {
    restaurantId: number;
    data: BodyType<UpdateSubscriptionRequest>;
}, TContext>;
export type UpdateRestaurantSubscriptionMutationResult = NonNullable<Awaited<ReturnType<typeof updateRestaurantSubscription>>>;
export type UpdateRestaurantSubscriptionMutationBody = BodyType<UpdateSubscriptionRequest>;
export type UpdateRestaurantSubscriptionMutationError = ErrorType<unknown>;
/**
 * @summary Update restaurant subscription
 */
export declare const useUpdateRestaurantSubscription: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateRestaurantSubscription>>, TError, {
        restaurantId: number;
        data: BodyType<UpdateSubscriptionRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof updateRestaurantSubscription>>, TError, {
    restaurantId: number;
    data: BodyType<UpdateSubscriptionRequest>;
}, TContext>;
/**
 * @summary Login as admin staff member
 */
export declare const getAdminLoginUrl: () => string;
export declare const adminLogin: (adminLoginRequest: AdminLoginRequest, options?: RequestInit) => Promise<AdminSessionInfo>;
export declare const getAdminLoginMutationOptions: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof adminLogin>>, TError, {
        data: BodyType<AdminLoginRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof adminLogin>>, TError, {
    data: BodyType<AdminLoginRequest>;
}, TContext>;
export type AdminLoginMutationResult = NonNullable<Awaited<ReturnType<typeof adminLogin>>>;
export type AdminLoginMutationBody = BodyType<AdminLoginRequest>;
export type AdminLoginMutationError = ErrorType<void>;
/**
 * @summary Login as admin staff member
 */
export declare const useAdminLogin: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof adminLogin>>, TError, {
        data: BodyType<AdminLoginRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof adminLogin>>, TError, {
    data: BodyType<AdminLoginRequest>;
}, TContext>;
/**
 * @summary Logout admin session
 */
export declare const getAdminLogoutUrl: () => string;
export declare const adminLogout: (options?: RequestInit) => Promise<void>;
export declare const getAdminLogoutMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof adminLogout>>, TError, void, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof adminLogout>>, TError, void, TContext>;
export type AdminLogoutMutationResult = NonNullable<Awaited<ReturnType<typeof adminLogout>>>;
export type AdminLogoutMutationError = ErrorType<unknown>;
/**
 * @summary Logout admin session
 */
export declare const useAdminLogout: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof adminLogout>>, TError, void, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof adminLogout>>, TError, void, TContext>;
/**
 * @summary Get current admin session info
 */
export declare const getGetAdminMeUrl: () => string;
export declare const getAdminMe: (options?: RequestInit) => Promise<AdminSessionInfo>;
export declare const getGetAdminMeQueryKey: () => readonly ["/api/admin/auth/me"];
export declare const getGetAdminMeQueryOptions: <TData = Awaited<ReturnType<typeof getAdminMe>>, TError = ErrorType<void>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getAdminMe>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getAdminMe>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetAdminMeQueryResult = NonNullable<Awaited<ReturnType<typeof getAdminMe>>>;
export type GetAdminMeQueryError = ErrorType<void>;
/**
 * @summary Get current admin session info
 */
export declare function useGetAdminMe<TData = Awaited<ReturnType<typeof getAdminMe>>, TError = ErrorType<void>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getAdminMe>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
/**
 * @summary Change the currently logged-in admin's password
 */
export declare const getChangeAdminPasswordUrl: () => string;
export declare const changeAdminPassword: (changeAdminPasswordRequest: ChangeAdminPasswordRequest, options?: RequestInit) => Promise<OkResponse>;
export declare const getChangeAdminPasswordMutationOptions: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof changeAdminPassword>>, TError, {
        data: BodyType<ChangeAdminPasswordRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof changeAdminPassword>>, TError, {
    data: BodyType<ChangeAdminPasswordRequest>;
}, TContext>;
export type ChangeAdminPasswordMutationResult = NonNullable<Awaited<ReturnType<typeof changeAdminPassword>>>;
export type ChangeAdminPasswordMutationBody = BodyType<ChangeAdminPasswordRequest>;
export type ChangeAdminPasswordMutationError = ErrorType<void>;
/**
 * @summary Change the currently logged-in admin's password
 */
export declare const useChangeAdminPassword: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof changeAdminPassword>>, TError, {
        data: BodyType<ChangeAdminPasswordRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof changeAdminPassword>>, TError, {
    data: BodyType<ChangeAdminPasswordRequest>;
}, TContext>;
/**
 * @summary Get platform company settings (super admin only)
 */
export declare const getGetAdminCompanySettingsUrl: () => string;
export declare const getAdminCompanySettings: (options?: RequestInit) => Promise<CompanySettings>;
export declare const getGetAdminCompanySettingsQueryKey: () => readonly ["/api/admin/company-settings"];
export declare const getGetAdminCompanySettingsQueryOptions: <TData = Awaited<ReturnType<typeof getAdminCompanySettings>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getAdminCompanySettings>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getAdminCompanySettings>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetAdminCompanySettingsQueryResult = NonNullable<Awaited<ReturnType<typeof getAdminCompanySettings>>>;
export type GetAdminCompanySettingsQueryError = ErrorType<unknown>;
/**
 * @summary Get platform company settings (super admin only)
 */
export declare function useGetAdminCompanySettings<TData = Awaited<ReturnType<typeof getAdminCompanySettings>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getAdminCompanySettings>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
/**
 * @summary Update platform company settings (super admin only)
 */
export declare const getUpdateAdminCompanySettingsUrl: () => string;
export declare const updateAdminCompanySettings: (updateAdminCompanySettingsRequest: UpdateAdminCompanySettingsRequest, options?: RequestInit) => Promise<CompanySettings>;
export declare const getUpdateAdminCompanySettingsMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateAdminCompanySettings>>, TError, {
        data: BodyType<UpdateAdminCompanySettingsRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof updateAdminCompanySettings>>, TError, {
    data: BodyType<UpdateAdminCompanySettingsRequest>;
}, TContext>;
export type UpdateAdminCompanySettingsMutationResult = NonNullable<Awaited<ReturnType<typeof updateAdminCompanySettings>>>;
export type UpdateAdminCompanySettingsMutationBody = BodyType<UpdateAdminCompanySettingsRequest>;
export type UpdateAdminCompanySettingsMutationError = ErrorType<unknown>;
/**
 * @summary Update platform company settings (super admin only)
 */
export declare const useUpdateAdminCompanySettings: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateAdminCompanySettings>>, TError, {
        data: BodyType<UpdateAdminCompanySettingsRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof updateAdminCompanySettings>>, TError, {
    data: BodyType<UpdateAdminCompanySettingsRequest>;
}, TContext>;
/**
 * @summary List agreements (super admin only)
 */
export declare const getListAdminAgreementsUrl: (params?: ListAdminAgreementsParams) => string;
export declare const listAdminAgreements: (params?: ListAdminAgreementsParams, options?: RequestInit) => Promise<Agreement[]>;
export declare const getListAdminAgreementsQueryKey: (params?: ListAdminAgreementsParams) => readonly ["/api/admin/agreements", ...ListAdminAgreementsParams[]];
export declare const getListAdminAgreementsQueryOptions: <TData = Awaited<ReturnType<typeof listAdminAgreements>>, TError = ErrorType<unknown>>(params?: ListAdminAgreementsParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listAdminAgreements>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listAdminAgreements>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListAdminAgreementsQueryResult = NonNullable<Awaited<ReturnType<typeof listAdminAgreements>>>;
export type ListAdminAgreementsQueryError = ErrorType<unknown>;
/**
 * @summary List agreements (super admin only)
 */
export declare function useListAdminAgreements<TData = Awaited<ReturnType<typeof listAdminAgreements>>, TError = ErrorType<unknown>>(params?: ListAdminAgreementsParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listAdminAgreements>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
/**
 * @summary Create an agreement (super admin only)
 */
export declare const getCreateAdminAgreementUrl: () => string;
export declare const createAdminAgreement: (createAdminAgreementRequest: CreateAdminAgreementRequest, options?: RequestInit) => Promise<Agreement>;
export declare const getCreateAdminAgreementMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createAdminAgreement>>, TError, {
        data: BodyType<CreateAdminAgreementRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof createAdminAgreement>>, TError, {
    data: BodyType<CreateAdminAgreementRequest>;
}, TContext>;
export type CreateAdminAgreementMutationResult = NonNullable<Awaited<ReturnType<typeof createAdminAgreement>>>;
export type CreateAdminAgreementMutationBody = BodyType<CreateAdminAgreementRequest>;
export type CreateAdminAgreementMutationError = ErrorType<unknown>;
/**
 * @summary Create an agreement (super admin only)
 */
export declare const useCreateAdminAgreement: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createAdminAgreement>>, TError, {
        data: BodyType<CreateAdminAgreementRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof createAdminAgreement>>, TError, {
    data: BodyType<CreateAdminAgreementRequest>;
}, TContext>;
/**
 * @summary Update an agreement (super admin only)
 */
export declare const getUpdateAdminAgreementUrl: (agreementId: number) => string;
export declare const updateAdminAgreement: (agreementId: number, updateAdminAgreementRequest: UpdateAdminAgreementRequest, options?: RequestInit) => Promise<Agreement>;
export declare const getUpdateAdminAgreementMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateAdminAgreement>>, TError, {
        agreementId: number;
        data: BodyType<UpdateAdminAgreementRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof updateAdminAgreement>>, TError, {
    agreementId: number;
    data: BodyType<UpdateAdminAgreementRequest>;
}, TContext>;
export type UpdateAdminAgreementMutationResult = NonNullable<Awaited<ReturnType<typeof updateAdminAgreement>>>;
export type UpdateAdminAgreementMutationBody = BodyType<UpdateAdminAgreementRequest>;
export type UpdateAdminAgreementMutationError = ErrorType<unknown>;
/**
 * @summary Update an agreement (super admin only)
 */
export declare const useUpdateAdminAgreement: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateAdminAgreement>>, TError, {
        agreementId: number;
        data: BodyType<UpdateAdminAgreementRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof updateAdminAgreement>>, TError, {
    agreementId: number;
    data: BodyType<UpdateAdminAgreementRequest>;
}, TContext>;
/**
 * @summary Delete a commercial agreement or an unlinked registration acceptance (super admin only)
 */
export declare const getDeleteAdminAgreementUrl: (agreementId: number) => string;
export declare const deleteAdminAgreement: (agreementId: number, options?: RequestInit) => Promise<void>;
export declare const getDeleteAdminAgreementMutationOptions: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof deleteAdminAgreement>>, TError, {
        agreementId: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof deleteAdminAgreement>>, TError, {
    agreementId: number;
}, TContext>;
export type DeleteAdminAgreementMutationResult = NonNullable<Awaited<ReturnType<typeof deleteAdminAgreement>>>;
export type DeleteAdminAgreementMutationError = ErrorType<void>;
/**
 * @summary Delete a commercial agreement or an unlinked registration acceptance (super admin only)
 */
export declare const useDeleteAdminAgreement: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof deleteAdminAgreement>>, TError, {
        agreementId: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof deleteAdminAgreement>>, TError, {
    agreementId: number;
}, TContext>;
/**
 * @summary List all staff accounts (super_admin only)
 */
export declare const getListAdminStaffUrl: (params?: ListAdminStaffParams) => string;
export declare const listAdminStaff: (params?: ListAdminStaffParams, options?: RequestInit) => Promise<AdminAccount[]>;
export declare const getListAdminStaffQueryKey: (params?: ListAdminStaffParams) => readonly ["/api/admin/staff", ...ListAdminStaffParams[]];
export declare const getListAdminStaffQueryOptions: <TData = Awaited<ReturnType<typeof listAdminStaff>>, TError = ErrorType<unknown>>(params?: ListAdminStaffParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listAdminStaff>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof listAdminStaff>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ListAdminStaffQueryResult = NonNullable<Awaited<ReturnType<typeof listAdminStaff>>>;
export type ListAdminStaffQueryError = ErrorType<unknown>;
/**
 * @summary List all staff accounts (super_admin only)
 */
export declare function useListAdminStaff<TData = Awaited<ReturnType<typeof listAdminStaff>>, TError = ErrorType<unknown>>(params?: ListAdminStaffParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof listAdminStaff>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
/**
 * @summary Create a new staff account (super_admin only)
 */
export declare const getCreateAdminStaffUrl: () => string;
export declare const createAdminStaff: (createAdminStaffRequest: CreateAdminStaffRequest, options?: RequestInit) => Promise<AdminAccount>;
export declare const getCreateAdminStaffMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createAdminStaff>>, TError, {
        data: BodyType<CreateAdminStaffRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof createAdminStaff>>, TError, {
    data: BodyType<CreateAdminStaffRequest>;
}, TContext>;
export type CreateAdminStaffMutationResult = NonNullable<Awaited<ReturnType<typeof createAdminStaff>>>;
export type CreateAdminStaffMutationBody = BodyType<CreateAdminStaffRequest>;
export type CreateAdminStaffMutationError = ErrorType<unknown>;
/**
 * @summary Create a new staff account (super_admin only)
 */
export declare const useCreateAdminStaff: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createAdminStaff>>, TError, {
        data: BodyType<CreateAdminStaffRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof createAdminStaff>>, TError, {
    data: BodyType<CreateAdminStaffRequest>;
}, TContext>;
/**
 * @summary Get single staff account
 */
export declare const getGetStaffUrl: (staffId: number) => string;
export declare const getStaff: (staffId: number, options?: RequestInit) => Promise<AdminAccount>;
export declare const getGetStaffQueryKey: (staffId: number) => readonly [`/api/admin/staff/${number}`];
export declare const getGetStaffQueryOptions: <TData = Awaited<ReturnType<typeof getStaff>>, TError = ErrorType<void>>(staffId: number, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getStaff>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getStaff>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetStaffQueryResult = NonNullable<Awaited<ReturnType<typeof getStaff>>>;
export type GetStaffQueryError = ErrorType<void>;
/**
 * @summary Get single staff account
 */
export declare function useGetStaff<TData = Awaited<ReturnType<typeof getStaff>>, TError = ErrorType<void>>(staffId: number, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getStaff>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
/**
 * @summary Update a staff account (super_admin only)
 */
export declare const getUpdateAdminStaffUrl: (staffId: number) => string;
export declare const updateAdminStaff: (staffId: number, updateAdminStaffRequest: UpdateAdminStaffRequest, options?: RequestInit) => Promise<AdminAccount>;
export declare const getUpdateAdminStaffMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateAdminStaff>>, TError, {
        staffId: number;
        data: BodyType<UpdateAdminStaffRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof updateAdminStaff>>, TError, {
    staffId: number;
    data: BodyType<UpdateAdminStaffRequest>;
}, TContext>;
export type UpdateAdminStaffMutationResult = NonNullable<Awaited<ReturnType<typeof updateAdminStaff>>>;
export type UpdateAdminStaffMutationBody = BodyType<UpdateAdminStaffRequest>;
export type UpdateAdminStaffMutationError = ErrorType<unknown>;
/**
 * @summary Update a staff account (super_admin only)
 */
export declare const useUpdateAdminStaff: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateAdminStaff>>, TError, {
        staffId: number;
        data: BodyType<UpdateAdminStaffRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof updateAdminStaff>>, TError, {
    staffId: number;
    data: BodyType<UpdateAdminStaffRequest>;
}, TContext>;
/**
 * @summary Deactivate a staff account (super_admin only)
 */
export declare const getDeleteAdminStaffUrl: (staffId: number) => string;
export declare const deleteAdminStaff: (staffId: number, options?: RequestInit) => Promise<AdminAccount>;
export declare const getDeleteAdminStaffMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof deleteAdminStaff>>, TError, {
        staffId: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof deleteAdminStaff>>, TError, {
    staffId: number;
}, TContext>;
export type DeleteAdminStaffMutationResult = NonNullable<Awaited<ReturnType<typeof deleteAdminStaff>>>;
export type DeleteAdminStaffMutationError = ErrorType<unknown>;
/**
 * @summary Deactivate a staff account (super_admin only)
 */
export declare const useDeleteAdminStaff: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof deleteAdminStaff>>, TError, {
        staffId: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof deleteAdminStaff>>, TError, {
    staffId: number;
}, TContext>;
/**
 * @summary Get admin audit log
 */
export declare const getGetAdminAuditLogUrl: (params?: GetAdminAuditLogParams) => string;
export declare const getAdminAuditLog: (params?: GetAdminAuditLogParams, options?: RequestInit) => Promise<AdminAuditLogEntry[]>;
export declare const getGetAdminAuditLogQueryKey: (params?: GetAdminAuditLogParams) => readonly ["/api/admin/audit-log", ...GetAdminAuditLogParams[]];
export declare const getGetAdminAuditLogQueryOptions: <TData = Awaited<ReturnType<typeof getAdminAuditLog>>, TError = ErrorType<unknown>>(params?: GetAdminAuditLogParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getAdminAuditLog>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getAdminAuditLog>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetAdminAuditLogQueryResult = NonNullable<Awaited<ReturnType<typeof getAdminAuditLog>>>;
export type GetAdminAuditLogQueryError = ErrorType<unknown>;
/**
 * @summary Get admin audit log
 */
export declare function useGetAdminAuditLog<TData = Awaited<ReturnType<typeof getAdminAuditLog>>, TError = ErrorType<unknown>>(params?: GetAdminAuditLogParams, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getAdminAuditLog>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export {};
//# sourceMappingURL=api.d.ts.map