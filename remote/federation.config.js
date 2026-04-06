const { withNativeFederation, shareAll } = require('@angular-architects/native-federation/config');

module.exports = withNativeFederation({
  name: 'remote',

  exposes: {
    './SmartAuditDemo': './src/app/smart-audit-demo/smart-audit-demo.component.ts',
  },

  shared: {
    ...shareAll(
      { singleton: true, strictVersion: false, requiredVersion: 'auto' },
      {
        overrides: {
          // Wildcard exports (./components/*) need resolveGlob or browser import maps omit
          // @smart-audit/ui-core/components/*.js → Unable to resolve specifier.
          '@smart-audit/ui-core': {
            singleton: true,
            strictVersion: false,
            requiredVersion: 'auto',
            includeSecondaries: { resolveGlob: true },
          },
        },
      },
    ),
  },

  skip: [
    'rxjs/ajax',
    'rxjs/fetch',
    'rxjs/testing',
    'rxjs/webSocket',
    // Add further packages you don't need at runtime
  ],

  // Please read our FAQ about sharing libs:
  // https://shorturl.at/jmzH0
});
