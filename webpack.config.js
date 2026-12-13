const path = require('path');
const HtmlWebpackPlugin = require('html-webpack-plugin');
const MiniCssExtractPlugin = require('mini-css-extract-plugin');
const CopyWebpackPlugin = require('copy-webpack-plugin');
const webpack = require('webpack');
const packageJson = require('./package.json');

// Removes the Google Analytics snippet (between the analytics markers) from the desktop build.
class StripWebAnalyticsPlugin {
  apply(compiler) {
    compiler.hooks.compilation.tap('StripWebAnalyticsPlugin', (compilation) => {
      HtmlWebpackPlugin.getHooks(compilation).afterTemplateExecution.tap('StripWebAnalyticsPlugin', (data) => {
        data.html = data.html.replace(/<!-- analytics:start -->[\s\S]*?<!-- analytics:end -->/, '');
        return data;
      });
    });
  }
}

// Production site whose api/ functions the installed desktop app uses.
const DESKTOP_API_BASE = 'https://www.f1dbeditor.com';

module.exports = (env = {}, argv = {}) => {
  const mode = argv.mode || process.env.NODE_ENV || 'development';
  const isDevelopment = mode === 'development';
  // Desktop (Tauri) build: same app, plus native save-folder access, without web analytics.
  const isDesktop = Boolean(env.desktop) || process.env.DBEDITOR_TARGET === 'desktop';

  return {
    mode,
    devtool: isDevelopment ? 'source-map' : false,
    performance: {
      hints: false,
    },

    entry: './src/index.js',

    output: {
      path: path.resolve(__dirname, 'dist'),
      filename: 'bundle.js',
      clean: !isDevelopment,
    },

    plugins: [
      new HtmlWebpackPlugin({
        template: './src/index.html',
        filename: 'index.html'
      }),
      isDesktop && new StripWebAnalyticsPlugin(),
      new MiniCssExtractPlugin({
        filename: 'styles.css',
      }),
      new CopyWebpackPlugin({
        patterns: [
          {
            from: 'assets/images',
            to: 'assets/images'
          },
          {
            from: 'src/data',
            to: 'data'
          },
          {
            // sql.js resolves to its "browser" build in the bundle, which loads this file
            from: 'node_modules/sql.js/dist/sql-wasm-browser.wasm',
            to: 'sql-wasm-browser.wasm'
          },
          {
            from: 'node_modules/flag-icons/flags/4x3',
            to: 'assets/flags'
          }
        ]
      }),
      new webpack.DefinePlugin({
        APP_VERSION: JSON.stringify(packageJson.version),
        IS_DESKTOP: JSON.stringify(isDesktop),
        // Where the desktop app finds the api/ functions. Empty = same origin (web build, and
        // `npm run desktop:dev:api`, which serves the app through `vercel dev`).
        API_BASE_URL: JSON.stringify(
          !isDesktop ? '' : (process.env.DBEDITOR_API_BASE ?? (isDevelopment ? '' : DESKTOP_API_BASE))
        ),
        BUILD_ID: JSON.stringify(
          process.env.BUILD_ID ||
          process.env.VERCEL_DEPLOYMENT_ID ||
          'local'
        ),
        'process.env.NODE_ENV': JSON.stringify(mode),
        'process.env.PATREON_CLIENT_ID': JSON.stringify(process.env.PATREON_CLIENT_ID),
        'process.env.PATREON_REDIRECT_URI': JSON.stringify(process.env.PATREON_REDIRECT_URI),
      })
    ].filter(Boolean),

    resolve: {
      extensions: ['.js'],
      fallback: {
        buffer: require.resolve('buffer/'),
        "vm": false,
        "stream": false,
        "fs": false,
        "path": false,
        "crypto": false,
      },
    },

    module: {
      rules: [
        {
          test: /\.js$/,
          exclude: /node_modules/,
          use: {
            loader: 'babel-loader',
          },
        },
        {
          test: /\.css$/i,
          use: [MiniCssExtractPlugin.loader, 'css-loader'],
        },
        {
          test: /\.(png|jpe?g|gif|svg)$/i,
          type: 'asset/resource',
          generator: {
            filename: 'assets/images/[name][ext]',
          },
        },
      ],
    },
  };
};
