
const CACHE_NAME = "system-tracker-v1.7";

const ARQUIVOS = [
    "/dispositivo.html",
    "/manifest.json"
];

self.addEventListener("install", event => {

    event.waitUntil(
        caches.open(CACHE_NAME)
            .then(cache => cache.addAll(ARQUIVOS))
            .then(() => self.skipWaiting())
    );

});

self.addEventListener("activate", event => {

    event.waitUntil(
        caches.keys().then(keys =>
            Promise.all(
                keys
                    .filter(key =>
                        key.startsWith("system-tracker-") &&
                        key !== CACHE_NAME
                    )
                    .map(key => caches.delete(key))
            )
        ).then(() => self.clients.claim())
    );

});

self.addEventListener("fetch", event => {

    const url = new URL(event.request.url);

    if (event.request.method !== "GET") return;

    if (url.origin !== self.location.origin) return;

    if (!ARQUIVOS.includes(url.pathname)) return;

    event.respondWith(

        fetch(event.request)

            .then(response => {

                if (response.ok) {

                    const copia = response.clone();

                    caches.open(CACHE_NAME)
                        .then(cache =>
                            cache.put(event.request, copia)
                        );

                }

                return response;

            })

            .catch(async () => {

                const salvo = await caches.match(
                    event.request,
                    { ignoreSearch: true }
                );

                return salvo || new Response(
                    "Sem conexão com a internet",
                    { status: 503 }
                );

            })

    );

});
