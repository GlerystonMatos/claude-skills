const path = require('path');
const nm = path.join(process.cwd(), 'node_modules') + path.sep;
module.exports = function (config) {
    const [largura, altura] = (process.env.JANELA || '1311,760').split(',');
    config.set({
        frameworks: ['jasmine', '@angular-devkit/build-angular'],
        plugins: [require(nm + 'karma-jasmine'), require(nm + 'karma-chrome-launcher'), require(nm + '@angular-devkit/build-angular/plugins/karma')],
        customLaunchers: { ChromeMedida: { base: 'ChromeHeadless', flags: ['--window-size=' + largura + ',' + altura] } },
        browsers: ['ChromeMedida'],
        client: { clearContext: false, captureConsole: true, jasmine: { random: false } },
        browserConsoleLogOptions: { level: 'log', terminal: true },
        files: [
            { pattern: nm + 'primeflex/primeflex.css', included: true, watched: false },
            { pattern: nm + 'primeicons/primeicons.css', included: true, watched: false }
        ],
        singleRun: true
    });
};
