
// SYSTEM MONITORAMENTO V1.5
// PREMIUM MAPA 3D

(() => {
    "use strict";

    let mapa3D = null;
    let marcadores = [];
    let geracao = 0;
    let primeiraCarga = true;

    const iniciarMapaOriginal = iniciarMapa;
    const destruirMapaOriginal = destruirMapa;

    const estilo = document.createElement("style");

    estilo.textContent = `
        .system-map3d {
            position: relative;
            width: 100%;
            height: 480px;
            border-radius: 14px;
            overflow: hidden;
            background: #0b1220;
        }

        .system-map3d-canvas {
            width: 100%;
            height: 100%;
        }

        .system-map3d-tools {
            position: absolute;
            top: 12px;
            left: 12px;
            z-index: 5;
            display: flex;
            gap: 6px;
            flex-wrap: wrap;
            max-width: 80%;
        }

        .system-map3d-tools button {
            background: #172033;
            color: white;
            border: 1px solid #334155;
            border-radius: 8px;
            padding: 10px;
            cursor: pointer;
        }

        .system-map3d-tools button:hover {
            background: #2563eb;
        }

        .system-marker {
            width: 16px;
            height: 16px;
            border: 2px solid white;
            border-radius: 50%;
            cursor: pointer;
            box-shadow: 0 0 15px var(--marker-color);
            background: var(--marker-color);
        }

        .system-marker.online {
            animation: systemPulse 2s infinite;
        }

        @keyframes systemPulse {
            0% {
                box-shadow: 0 0 0 0 var(--marker-color);
            }
            70% {
                box-shadow: 0 0 0 12px transparent;
            }
            100% {
                box-shadow: 0 0 0 0 transparent;
            }
        }

        .system-popup {
            background: #0f172a;
            color: #f8fafc;
            padding: 14px;
            min-width: 180px;
            border-radius: 10px;
            font-size: 13px;
        }

        .system-popup h3 {
            color: #38bdf8;
            margin: 0 0 10px;
        }

        .system-popup p {
            margin: 6px 0;
        }

        .system-map3d .maplibregl-popup-content {
            background: #0f172a;
            padding: 0;
            border-radius: 10px;
        }

        .system-map3d .maplibregl-popup-close-button {
            color: white;
            font-size: 20px;
        }

        .system-map3d-status {
            position: absolute;
            bottom: 30px;
            left: 12px;
            z-index: 5;
            padding: 10px;
            background: #0f172a;
            color: #e2e8f0;
            border: 1px solid #334155;
            border-radius: 8px;
            font-size: 12px;
            max-width: 80%;
        }
    `;

    document.head.appendChild(estilo);

    function corEquipamento(e) {

        if (statusEquipamento(e) !== "online") {
            return "#ef4444";
        }

        if (e.tipo === "netbook") {
            return "#38bdf8";
        }

        if (e.categoria_tablet === "antigo") {
            return "#eab308";
        }

        return "#22c55e";
    }

    function criarPopup(e, local) {

        const popup = document.createElement("div");

        popup.className = "system-popup";

        const titulo = document.createElement("h3");

        titulo.textContent = e.nome;

        popup.appendChild(titulo);

        const dados = [
            ["Patrimônio", e.patrimonio],
            ["Tipo", e.tipo],
            ["Status", statusEquipamento(e)],
            ["Bateria", e.bateria == null
                ? "Não informada"
                : e.bateria + "%"],
            ["Precisão", local.precisao == null
                ? "Não informada"
                : Math.round(local.precisao) + " m"],
            ["Localização registrada",
                new Date(local.registrado_em)
                    .toLocaleString("pt-BR")]
        ];

        dados.forEach(([nome, valor]) => {

            const p = document.createElement("p");

            p.textContent = nome + ": " + valor;

            popup.appendChild(p);
        });

        return popup;
    }

    function limparMarcadores() {

        marcadores.forEach(m => m.remove());

        marcadores = [];
    }

    function destruir3D() {

        geracao++;

        limparMarcadores();

        if (mapa3D) {
            mapa3D.remove();
            mapa3D = null;
        }

        primeiraCarga = true;
    }

    async function atualizarPontos() {

        if (!mapa3D) return;

        const atual = geracao;
        const mapaAtual = mapa3D;

        const lista = [...equipamentos];

        const resultados = await Promise.allSettled(
            lista.map(async e => {

                const { data, error } = await db
                    .from("localizacoes")
                    .select(
                        "latitude,longitude,precisao,registrado_em"
                    )
                    .eq("equipamento_id", e.id)
                    .order("registrado_em", {
                        ascending: false
                    })
                    .limit(1)
                    .maybeSingle();

                if (error) throw error;

                return {
                    equipamento: e,
                    local: data
                };
            })
        );

        if (
            atual !== geracao ||
            mapa3D !== mapaAtual
        ) return;

        limparMarcadores();

        const limites = new maplibregl.LngLatBounds();

        let total = 0;
        let online = 0;
        let offline = 0;
        let falhas = 0;

        resultados.forEach(resultado => {

            if (resultado.status !== "fulfilled") {
                falhas++;
                return;
            }

            const { equipamento: e, local } =
                resultado.value;

            if (!local) return;

            if (
                local.latitude == null ||
                local.longitude == null
            ) return;

            const lat = Number(local.latitude);
            const lng = Number(local.longitude);

            if (
                !Number.isFinite(lat) ||
                !Number.isFinite(lng) ||
                Math.abs(lat) > 90 ||
                Math.abs(lng) > 180
            ) return;

            const ativo =
                statusEquipamento(e) === "online";

            const ponto = document.createElement("div");

            ponto.className = "system-marker";

            ponto.title = e.nome;

            ponto.style.setProperty(
                "--marker-color",
                corEquipamento(e)
            );

            if (ativo) {
                ponto.classList.add("online");
                online++;
            } else {
                offline++;
            }

            const popup = new maplibregl.Popup({
                offset: 18
            }).setDOMContent(
                criarPopup(e, local)
            );

            const marcador = new maplibregl.Marker({
                element: ponto
            })
                .setLngLat([lng, lat])
                .setPopup(popup)
                .addTo(mapa3D);

            marcadores.push(marcador);

            limites.extend([lng, lat]);

            total++;
        });

        const status = document.getElementById(
            "system-map3d-status"
        );

        if (status) {

            status.textContent =
                "No mapa: " + total +
                " | Online: " + online +
                " | Offline: " + offline +
                (falhas ? " | Falhas: " + falhas : "");
        }

        if (total > 0 && primeiraCarga) {

            primeiraCarga = false;

            mapa3D.fitBounds(limites, {
                padding: 65,
                maxZoom: 17,
                duration: 1000
            });
        }
    }

    function adicionarEdificios() {

        if (!mapa3D) return;

        const estiloMapa = mapa3D.getStyle();

        const camada = estiloMapa.layers.find(
            l => l["source-layer"] === "building"
                && l.type === "fill"
        );

        if (!camada) return;

        if (mapa3D.getLayer("system-buildings")) return;

        try {

            mapa3D.addLayer({
                id: "system-buildings",
                type: "fill-extrusion",
                source: camada.source,
                "source-layer": "building",
                minzoom: 14,
                paint: {
                    "fill-extrusion-color": "#64748b",

                    "fill-extrusion-height": [
                        "coalesce",
                        ["to-number", ["get", "render_height"]],
                        ["to-number", ["get", "height"]],
                        0
                    ],

                    "fill-extrusion-base": [
                        "coalesce",
                        ["to-number", ["get", "render_min_height"]],
                        0
                    ],

                    "fill-extrusion-opacity": 0.85
                }
            });

        } catch (erro) {

            console.warn(
                "Edificios 3D indisponiveis:",
                erro.message
            );
        }
    }

    iniciarMapa = async function() {

        if (mapa3D) {

            await atualizarPontos();

            return;
        }

        const container = document.getElementById("map");

        if (!container || !window.maplibregl) {

            return iniciarMapaOriginal();
        }

        container.innerHTML = `
            <div class="system-map3d">

                <div id="system-map3d-canvas"
                     class="system-map3d-canvas">
                </div>

                <div class="system-map3d-tools">

                    <button id="system-map-2d">
                        2D
                    </button>

                    <button id="system-map-3d">
                        3D
                    </button>

                    <button id="system-map-center">
                        Centralizar
                    </button>

                    <button id="system-map-classic">
                        Clássico
                    </button>

                </div>

                <div id="system-map3d-status"
                     class="system-map3d-status">

                    Carregando equipamentos...

                </div>

            </div>
        `;

        container.style.height = "480px";

        try {

            mapa3D = new maplibregl.Map({

                container: "system-map3d-canvas",

                style:
                    "https://tiles.openfreemap.org/styles/dark",

                center: [-46.6333, -23.5505],

                zoom: 12,

                pitch: 60,

                bearing: -20,

                maxPitch: 75
            });

        } catch (erro) {

            destruir3D();

            container.replaceChildren();

            return iniciarMapaOriginal();
        }

        const atual = geracao;

        mapa3D.addControl(
            new maplibregl.NavigationControl(),
            "top-right"
        );

        mapa3D.addControl(
            new maplibregl.FullscreenControl(),
            "bottom-right"
        );

        mapa3D.on("load", async () => {

            if (atual !== geracao) return;

            adicionarEdificios();

            await atualizarPontos();
        });

        mapa3D.on("error", () => {

            const status = document.getElementById(
                "system-map3d-status"
            );

            if (status) {

                status.textContent =
                    "Falha no mapa. Tente o modo Clássico.";
            }
        });

        document.getElementById(
            "system-map-2d"
        ).onclick = () => {

            mapa3D.easeTo({
                pitch: 0,
                bearing: 0,
                duration: 800
            });
        };

        document.getElementById(
            "system-map-3d"
        ).onclick = () => {

            mapa3D.easeTo({
                pitch: 60,
                bearing: -20,
                duration: 800
            });
        };

        document.getElementById(
            "system-map-center"
        ).onclick = async () => {

            primeiraCarga = true;

            await atualizarPontos();
        };

        document.getElementById(
            "system-map-classic"
        ).onclick = () => {

            destruir3D();

            container.replaceChildren();

            iniciarMapaOriginal();
        };
    };

    destruirMapa = function() {

        destruir3D();

        destruirMapaOriginal();
    };

    console.log("SYSTEM MAPA PREMIUM 3D V1.5");

})();

// FIM DO MODULO MAPA 3D
