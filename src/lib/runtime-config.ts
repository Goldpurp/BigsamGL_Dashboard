const env = import.meta.env

export const runtimeConfig = {
  appEnv: env.VITE_APP_ENV || (env.PROD ? 'production' : 'local'),
  apiBaseUrl: env.VITE_API_BASE_URL || '',
  devApiTarget: env.VITE_DEV_API_TARGET || 'http://127.0.0.1:5120',
}
