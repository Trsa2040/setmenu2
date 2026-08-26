export const isManagedPrivateObjectPath = (value: string): boolean =>
  /^\/api\/storage\/objects\/uploads\/[0-9a-f-]{36}$/i.test(value);

export const isAllowedImageUrl = (value: string): boolean =>
  value.startsWith("https://") || isManagedPrivateObjectPath(value);