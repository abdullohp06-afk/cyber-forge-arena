import {defineConfig} from 'vite';

// Relative asset paths: the same build runs inside the Capacitor WebView and from a Yandex Games sub-folder.
// `vite build --mode yandex` also loads the Yandex Games SDK, which the platform serves at /sdk.js.
export default defineConfig(({mode}) => ({
  base: './',
  // `--mode server`: the self-hosted build with accounts (.env.server sets VITE_CLOUD=on), served by server/server.mjs.
  build: mode === 'yandex' ? {outDir: 'dist-yandex'} : mode === 'server' ? {outDir: 'dist-server'} : {},
  plugins: mode === 'yandex' ? [{
    name: 'yandex-games-sdk',
    // Telegram's bridge is useless on Yandex and a blocking third-party script in <head>; telegram.js already checks window.Telegram.
    // html.yg switches on the Yandex-only rules in style.css (no page scroll, no text selection, no Telegram buttons).
    transformIndexHtml: html => html.replace(/\s*<script src="https:\/\/telegram\.org\/js\/telegram-web-app\.js"><\/script>/, '')
      .replace(/<html([^>]*)>/, '<html$1 class="yg">')
      .replace('</head>', '  <script src="/sdk.js"></script>\n</head>'),
  }] : mode === 'server' ? [{
    // Split hosting: the static Website edits cyberforge-config.js to point at the Node API (see server/HOSTING-ru.md).
    name: 'cyberforge-api-config',
    transformIndexHtml: html => html.replace('<script type="module"', '<script src="./cyberforge-config.js"></script>\n  <script type="module"'),
    generateBundle() {
      this.emitFile({type: 'asset', fileName: 'cyberforge-config.js',
        source: "// Node API origin for split hosting, e.g. 'https://api.example.com'. Empty: game and API share one origin.\nwindow.CYBERFORGE_API_BASE = '';\n"});
    },
  }] : [],
}));
