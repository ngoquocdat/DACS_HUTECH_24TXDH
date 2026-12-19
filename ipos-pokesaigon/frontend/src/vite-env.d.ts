/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL?: string;
  readonly VITE_LOCAL_AUTH_BYPASS?: string;
  readonly VITE_COGNITO_CLIENT_ID?: string;
  readonly VITE_COGNITO_DOMAIN?: string;
  readonly VITE_COGNITO_CUSTOMER_CLIENT_ID?: string;
  readonly VITE_COGNITO_CUSTOMER_DOMAIN?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
