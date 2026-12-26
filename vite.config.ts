/**
 * @file vite.config.ts
 * @description Enterprise Vite configuration with build-time static pre-rendering (SSG),
 * Tailwind v4, PWA support, Gzip/Brotli asset compression, and React 18/19 scheduler unblock fix.
 *
 * @why
 * Vite builds client-side SPAs by default, which renders an empty `<div id="root"></div>` to
 * search engine crawlers before JavaScript evaluates. This configuration embeds `vitePrerenderPlugin`
 * to execute `src/prerender.tsx` during `vite build`, baking pre-rendered HTML and the canonical
 * `@graph` JSON-LD schema into flat static files for every route.
 *
 * @what
 * - Applies critical `MessagePort.prototype.onmessage` event-loop unblock patch for React scheduler.
 * - Injects `vitePrerenderPlugin` configured with `src/prerender.tsx` and renderTarget `#root`.
 * - Configures path alias `@` -> `./src`.
 * - Configures code-splitting and vendor manualChunks to isolate heavy packages (maps, carousels, flipbook).
 * - Integrates PWA service worker caching and Gzip/Brotli compression.
 *
 * @responsibility
 * Orchestrating the client build and SSG pre-rendering pipeline in a single deterministic command.
 *
 * @dependencies
 * - vite: Core build tool & bundler
 * - @vitejs/plugin-react: React JSX fast refresh & compilation
 * - @tailwindcss/vite: Tailwind CSS v4 Vite integration
 * - vite-prerender-plugin: Static pre-rendering (SSG) engine
 * - vite-plugin-pwa: Progressive Web App manifest and Workbox service worker
 * - vite-plugin-compression: Gzip & Brotli pre-compression for production hosting
 */

import fs from "fs";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "path";
import { fileURLToPath } from "url";
import viteCompression from "vite-plugin-compression";
import { VitePWA } from "vite-plugin-pwa";
import { vitePrerenderPlugin } from "vite-prerender-plugin";

// ============================================================================
// CRITICAL EVENT-LOOP UNBLOCK FIX: React 18/19 browser scheduler keeps a Node
// MessagePort alive, preventing the Vite build process from exiting after SSG.
// ============================================================================
if (typeof MessagePort !== "undefined") {
  const originalOnMessageDesc = Object.getOwnPropertyDescriptor(
    MessagePort.prototype,
    "onmessage",
  );
  if (originalOnMessageDesc && originalOnMessageDesc.set) {
    Object.defineProperty(MessagePort.prototype, "onmessage", {
      set(handler) {
        originalOnMessageDesc.set!.call(this, handler);
        if (typeof (this as any).unref === "function") {
          (this as any).unref();
        }
      },
      get() {
        return originalOnMessageDesc.get?.call(this);
      },
      configurable: true,
      enumerable: true,
    });
  }
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const compressionFilter = /\.(js|mjs|json|css|svg|webmanifest)$/i;

function deferEntryPlugin(): Plugin {
  return {
    name: "defer-entry-bootstrap",
    apply: "build",
    transformIndexHtml: {
      order: "post",
      handler(html) {
        const match = html.match(
          /<script type="module"[^>]*src="([^"]+)"[^>]*><\/script>/,
        );
        if (!match) return html;

        const entry = JSON.stringify(match[1]);
        const loader = `<script>(function(){var loaded=false;function load(){if(loaded)return;loaded=true;var s=document.createElement("script");s.type="module";s.src=${entry};document.body.appendChild(s);}["pointerdown","touchstart","keydown","scroll","mouseover"].forEach(function(e){window.addEventListener(e,load,{once:true,passive:true});});var start=function(){if("requestIdleCallback" in window){window.requestIdleCallback(load,{timeout:4500});}else{setTimeout(load,3000);}};if(document.readyState==="complete"){start();}else{window.addEventListener("load",start,{once:true});}})();</script>`;

        return html
          .replace(match[0], loader)
          .replace(/<link rel="modulepreload"[^>]*>\s*/g, "");
      },
    },
  };
}

function thankYouConversionPlugin(): Plugin {
  return {
    name: "thank-you-conversion-plugin",
    apply: "build",
    closeBundle: {
      sequential: true,
      order: "post",
      handler() {
        const thankYouHtmlPath = path.resolve(__dirname, "dist/thank-you/index.html");
        if (!fs.existsSync(thankYouHtmlPath)) return;
        let html = fs.readFileSync(thankYouHtmlPath, "utf-8");
        const conversionSnippet = `\n  <!-- Event snippet for Submit lead form-Thankyou conversion page -->\n  <script>\n    gtag('event', 'conversion', {\n        'send_to': 'AW-16531559648/w7WqCOGE_7YdEOCp7so9',\n        'value': 1.0,\n        'currency': 'INR'\n    });\n  </script>`;
        if (!html.includes("AW-16531559648/w7WqCOGE_7YdEOCp7so9")) {
          const googleTagEndRegex = /(window\.addEventListener\(events\[i\],\s*startAnalytics[^;]*\);[\s\S]*?<\/script>)/i;
          if (googleTagEndRegex.test(html)) {
            html = html.replace(googleTagEndRegex, `$1\n${conversionSnippet}`);
          } else {
            html = html.replace("</head>", `${conversionSnippet}\n</head>`);
          }
          fs.writeFileSync(thankYouHtmlPath, html, "utf-8");
        }
      },
    },
  };
}

export default defineConfig({
  root: process.cwd(),

  base: "/",
  plugins: [
    deferEntryPlugin(),
    thankYouConversionPlugin(),
    tailwindcss(),
    react(),
    vitePrerenderPlugin({
      prerenderScript: path.resolve(__dirname, "src/prerender.tsx"),
      renderTarget: "#root",
      additionalPrerenderRoutes: ["/404.html"],
    }),
    VitePWA({
      registerType: "autoUpdate",
      injectRegister: false,
      includeAssets: [
        "favicon.ico",
        "apple-touch-icon.png",
        "android-chrome-192x192.png",
      ],
      manifest: {
        name: "AIA Website",
        short_name: "AIA",
        description: "AIA Website with offline capabilities",
        start_url: "/",
        display: "standalone",
        background_color: "#ffffff",
        theme_color: "#ffffff",
        icons: [
          {
            src: "android-chrome-192x192.png",
            sizes: "192x192",
            type: "image/png",
          },
          {
            src: "android-chrome-512x512.png",
            sizes: "512x512",
            type: "image/png",
          },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,ico,png,svg,webp}"],
        runtimeCaching: [
          {
            urlPattern:
              /^https:\/\/aia\.in\.net\/webapi\/public\/assets\/images\/web_images\/banner_images\/.*\.webp$/,
            handler: "CacheFirst",
            options: {
              cacheName: "remote-banner-images",
              expiration: {
                maxEntries: 50,
                maxAgeSeconds: 60 * 60 * 24 * 30, // 30 Days
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
          {
            urlPattern: /^https:\/\/aia\.in\.net\/webapi\/public\/api\/.*/,
            handler: "StaleWhileRevalidate",
            options: {
              cacheName: "api-cache",
              expiration: {
                maxEntries: 100,
                maxAgeSeconds: 60 * 60 * 24, // 24 Hours
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
          {
            urlPattern: /\.(?:png|jpg|jpeg|svg|gif|webp)$/,
            handler: "CacheFirst",
            options: {
              cacheName: "local-images",
              expiration: {
                maxEntries: 60,
                maxAgeSeconds: 60 * 60 * 24 * 30, // 30 Days
              },
            },
          },
        ],
      },
    }),

    viteCompression({
      algorithm: "gzip",
      ext: ".gz",
      filter: compressionFilter,
    }),

    viteCompression({
      algorithm: "brotliCompress",
      ext: ".br",
      filter: compressionFilter,
    }),
  ],

  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
    },
  },

  build: {
    outDir: "dist",
    emptyOutDir: true,
    target: "baseline-widely-available",
    chunkSizeWarningLimit: 500,
    minify: "terser",
    terserOptions: {
      compress: {
        drop_console: true,
        drop_debugger: true,
        pure_funcs: ["console.log", "console.warn", "console.error"],
      },
      mangle: true,
      format: {
        comments: false,
      },
    },
    cssCodeSplit: true,
    sourcemap: false,
    modulePreload: { polyfill: false },

    rolldownOptions: {
      output: {
        codeSplitting: {
          // `includeDependenciesRecursively` defaults to true, which made the Swiper group
          // capture React as a dependency. React then lived in `carousel-vendor`, forcing
          // the entry to import Swiper and preload ~40KB of unused JS on first load.
          includeDependenciesRecursively: false,
          groups: [
            {
              name: "react-vendor",
              test: /node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/,
              priority: 30,
            },
            {
              name: "data-vendor",
              test: /node_modules[\\/](axios|@tanstack)[\\/]/,
              priority: 20,
            },
            {
              name: "map-vendor",
              test: /node_modules[\\/](leaflet|react-leaflet)[\\/]/,
              priority: 20,
            },
            {
              name: "carousel-vendor",
              test: /node_modules[\\/](swiper|embla-carousel)/,
              priority: 10,
            },
            {
              name: "flipbook-vendor",
              test: /node_modules[\\/](react-pageflip|page-flip)[\\/]/,
              priority: 10,
            },
          ],
        },
      },
    },
  },
});
