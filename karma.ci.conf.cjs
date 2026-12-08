const path = require('node:path');

module.exports = function (config) {
  config.set({
    frameworks: ['jasmine'],
    plugins: [
      require('karma-jasmine'),
      require('karma-chrome-launcher'),
      require('karma-coverage'),
    ],
    reporters: ['dots'],
    customLaunchers: {
      ChromeHeadlessNoSandbox: {
        base: 'ChromeHeadless',
        flags: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'],
      },
    },
    // L'initialisation des bundles instrumentés peut retarder les pings sur l'agent CI.
    pingTimeout: 60000,
    browserDisconnectTimeout: 20000,
    browserNoActivityTimeout: 120000,
    coverageReporter: {
      dir: path.join(__dirname, 'coverage', 'gestion_ecole_front'),
      subdir: '.',
      reporters: [{ type: 'html' }, { type: 'text-summary' }],
    },
  });
};
