export const CENTRAL_SERVER_CAPACITY_BYTES = 50 * 1024 * 1024 * 1024; // 50 GB repository quota

/** Must match the backend DEMO_PASSWORD when quick sign-in is used. */
export const DEMO_PASSWORD =
  (import.meta.env.VITE_DEMO_PASSWORD as string | undefined) || 'paperless123';
