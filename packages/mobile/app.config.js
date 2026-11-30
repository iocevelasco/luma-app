/**
 * Extiende `app.json` con lo que depende del entorno de build.
 *
 * Google: en Android el módulo se enlaza solo y no necesita config plugin
 * (la app se identifica por paquete + SHA-1 en Google Cloud). En iOS el SDK
 * vuelve a la app por el esquema del cliente OAuth de iOS: sin
 * `GOOGLE_IOS_URL_SCHEME` el plugin no se agrega, porque sin opciones asume
 * Firebase y el build falla.
 */
module.exports = ({ config }) => {
  const iosUrlScheme = process.env.GOOGLE_IOS_URL_SCHEME?.trim();
  if (!iosUrlScheme) return config;
  return {
    ...config,
    plugins: [
      ...(config.plugins ?? []),
      ['@react-native-google-signin/google-signin', { iosUrlScheme }],
    ],
  };
};
