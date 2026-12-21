const RELEASE="1.4.4-5bf5923c002a", FILES={"/assets/index-HPPmPdsI.css":"b71a0140eea74ecd183cb385ed9623479acb1b70f23336b17d010d092d3e47fe","/assets/index-wHx_IzCv.js":"ccefdf931e2996eda27a81f01d7326d3102b32ea6bc57716c501daa109943442","/assets/puzzles-DpYWOove.js":"b644ab1b07e35106fe6226fce9fc2612d2c307fbc7ee3b5c2fc2da7b18a0021e","/assets/worker-BP4sFob9.js":"52f088efd6e2aef792c785b676cf49273f499ced16cb6ce526abfd0de5993c32","/engine/Copying.txt":"8ceb4b9ee5adedde47b31e975c1d90c73ad27b6b165a1dcd80c7c545eb65b903","/engine/stockfish-19-lite-single.js":"2ecba87750dc4dbd47085c1975610980f0cedba87ebab2e47a91f43ba5c3404c","/engine/stockfish-19-lite-single.wasm":"ee4f115bdb2d32cadf96cada104a05b5ec257d7ad6f57582190b49bc71f096de","/icon-180.png":"3b92d4ba56fbc671bd3d95cc4cde361c2f4720f78163f6d6599bdb83190b3826","/icon-192.png":"5d34bfb1d99ee69ba81a06aa4e2b43ecac4eaf9e2754ecffa82876bae6d46dce","/icon-512.png":"ea8f4443839e5a5f916906617f49f1154f74be75930a056d212499a1c6f5b008","/icon.svg":"be4b1ad7d737b8a6d3179a418903b6f6f79ac12d7fa2eff88fe992a92774c3ae","/index.html":"4fee86ba98c0c0eff1ce4ad01473d4f48bf7897cf1ba3b02209909e522341b0d","/manifest.webmanifest":"36288947c7c843bfc5c4dfc3f73c8cbb3529c9216c93372fc2dcf20d9ee0d60a"};
// RELEASE and FILES are injected from the final Vite output.
const scope = new URL(self.registration.scope);
// Keep original root releases compatible and isolate project caches from each other.
const prefix = scope.pathname === "/" ? "chess-note-assets-" :
  "chess-note-scoped:" + encodeURIComponent(scope.pathname) + ":assets:";
const assetUrl = (path) => new URL(path.slice(1), scope);
const nameForRelease = prefix + RELEASE;
const paths = Object.keys(FILES);
async function valid(path, response) {
  if (!response || response.status !== 200 || response.redirected) return false;
  const mime = response.headers.get("content-type")?.split(";")[0].trim();
  if (path.endsWith(".wasm") && mime !== "application/wasm") return false;
  if (
    path.endsWith(".js") &&
    !["text/javascript", "application/javascript"].includes(mime)
  )
    return false;
  if (path.endsWith(".css") && mime !== "text/css") return false;
  if (path.endsWith(".html") && mime !== "text/html") return false;
  const bytes = await response.clone().arrayBuffer();
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return (
    Array.from(digest, (b) => b.toString(16).padStart(2, "0")).join("") ===
    FILES[path]
  );
}

async function download(path) {
  const response = await fetch(assetUrl(path), {
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(30000),
  });
  if (!(await valid(path, response)))
    throw Error("Unexpected release: " + path);
  return response;
}
const match = (cache, path) => cache.match(assetUrl(path), { ignoreVary: true });
let checking;
function audit() {
  // Share simultaneous checks, but never trust a previous readiness flag.
  return (checking ??= (async () => {
    const cache = await caches.open(nameForRelease);
    for (const path of paths) {
      if (await valid(path, await match(cache, path))) continue;
      await cache.delete(assetUrl(path), { ignoreVary: true });
      await cache.put(assetUrl(path), await download(path));
      if (!(await valid(path, await match(cache, path))))
        throw Error("Incomplete cache");
    }
  })().finally(() => {
    checking = undefined;
  }));
}
self.addEventListener("install", (event) => {
  event.waitUntil(
    audit().catch(async (error) => {
      await caches.delete(nameForRelease);
      throw error;
    }),
  );
});
// No skipWaiting. A running game keeps its original complete release.
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys())
        if (key.startsWith(prefix) && key !== nameForRelease)
          await caches.delete(key);
      await self.clients.claim();
    })(),
  );
});
self.addEventListener("message", (event) => {
  if (event.data !== "audit" || !event.ports[0]) return;
  const reply = (ready) =>
    event.ports[0].postMessage({ release: RELEASE, ready });
  event.waitUntil(
    audit().then(
      () => reply(true),
      () => reply(false),
    ),
  );
});
async function warnClients() {
  for (const page of await self.clients.matchAll())
    page.postMessage("cache-miss");
}
async function serve(path) {
  const cache = await caches.open(nameForRelease).catch(() => null);
  const response = cache && (await match(cache, path).catch(() => null));
  if (response) return response;
  await warnClients();
  // Never substitute a different version even if the origin has moved on.
  const fresh = await download(path);
  if (cache) await cache.put(assetUrl(path), fresh.clone()).catch(() => {});
  return fresh;
}
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== scope.origin ||
      !url.pathname.startsWith(scope.pathname)) return;
  const relative = url.pathname.slice(scope.pathname.length);
  const path = relative ? "/" + relative : "/index.html";
  if (Object.hasOwn(FILES, path))
    event.respondWith(
      serve(path).catch(
        () =>
          new Response(
            "オフラインのファイルが不足しています。接続を確認し、Chess Note の画面をすべて閉じて開き直してください。",
            {
              status: 503,
              headers: {
                "Content-Type": "text/plain;charset=utf-8",
                "Cache-Control": "no-store",
              },
            },
          ),
      ),
    );
});
