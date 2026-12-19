const RELEASE="1.0.0-b7f5bc17ca03", FILES={"/assets/index-qC0a53Xw.css":"55fe93824fe3c1a631fba7448c410264194d49c17d0ac3126a536f7bd848c573","/assets/index-zosBRHYe.js":"33915d1e537da185b35dc5c5040f7501bb9b2d07a947c067f5c27a865516f6a0","/assets/puzzles-DpYWOove.js":"b644ab1b07e35106fe6226fce9fc2612d2c307fbc7ee3b5c2fc2da7b18a0021e","/assets/worker-BP4sFob9.js":"52f088efd6e2aef792c785b676cf49273f499ced16cb6ce526abfd0de5993c32","/engine/Copying.txt":"0b383d5a63da644f628d99c33976ea6487ed89aaa59f0b3257992deac1171e6b","/engine/stockfish-19-lite-single.js":"2ecba87750dc4dbd47085c1975610980f0cedba87ebab2e47a91f43ba5c3404c","/engine/stockfish-19-lite-single.wasm":"ee4f115bdb2d32cadf96cada104a05b5ec257d7ad6f57582190b49bc71f096de","/icon-180.png":"00cf99f7d6c0c8631bf6efe66c849c08f0a2c2c0e511dc0bc7885ecb5c807ddf","/icon-192.png":"65a7b54c6c6f11782f05f4f0c5b3b4281f42e1cf5466ba0a29f56206b0b20f38","/icon-512.png":"a615d325c0a1dda502c7b05e1f5fef006015401d07a1492ce8c6217949fcc1d4","/icon.svg":"52ab25130246c7f3da7be5f4c50795b14bed1e0faebdd8f813a2e7e94813e6be","/index.html":"0e2f59ef1bdf380723e9eaf213cf48d0e1f23e51843c5af854b121c17f178da2","/manifest.webmanifest":"cd2b4387fe6397839fd231351c3e7d5a08a0f583a4a031815e1f3a850ed9e7be"};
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
