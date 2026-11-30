
/* SYSTEM MONITORAMENTO V1.6 LIVE */

(() => {
    "use strict";

    let mapa = null;
    let seguindo = null;
    let geracao = 0;
    let consulta = null;
    let centralizado = false;
    let classico = false;

    const pontos = new Map();

    const iniciarOriginal = iniciarMapa;
    const destruirOriginal = destruirMapa;
    const recarregarOriginal = recarregarMapa;

    const css = document.createElement("style");

    css.textContent = `
        .live-map {
            position:relative;
            height:540px;
            width:100%;
            overflow:hidden;
            border-radius:16px;
            background:#e2e8f0;
        }

        #live-canvas {
            width:100%;
            height:100%;
        }

        .live-tools {
            position:absolute;
            top:12px;
            left:12px;
            z-index:5;
            display:flex;
            flex-wrap:wrap;
            gap:6px;
            max-width:78%;
        }

        .live-tools button {
            background:#0f172a;
            color:white;
            border:1px solid #334155;
            padding:10px;
            border-radius:8px;
            cursor:pointer;
        }

        .live-dot {
            width:18px;
            height:18px;
            border:3px solid white;
            border-radius:50%;
            background:var(--cor);
            box-shadow:0 0 15px var(--cor);
            cursor:pointer;
        }

        .live-dot.online {
            animation:pulseLive 1.8s infinite;
        }

        @keyframes pulseLive {
            0% {box-shadow:0 0 0 0 var(--cor);}
            75% {box-shadow:0 0 0 14px transparent;}
            100% {box-shadow:0 0 0 0 transparent;}
        }

        .live-label {
            position:absolute;
            bottom:26px;
            left:50%;
            transform:translateX(-50%);
            background:#0f172a;
            color:white;
            padding:6px 10px;
            border-radius:6px;
            white-space:nowrap;
            font-size:11px;
            pointer-events:none;
        }

        #live-status {
            position:absolute;
            bottom:35px;
            left:12px;
            z-index:5;
            background:#0f172a;
            color:white;
            padding:12px;
            border-radius:10px;
            font-size:12px;
            max-width:78%;
        }

        .live-popup {
            background:#0f172a;
            color:white;
            padding:15px;
            border-radius:10px;
            min-width:180px;
        }

        .live-popup h3 {
            color:#38bdf8;
            margin-top:0;
        }

        .live-popup button {
            background:#2563eb;
            color:white;
            padding:10px;
            border:0;
            border-radius:8px;
            width:100%;
            cursor:pointer;
        }

        .live-map .maplibregl-popup-content {
            padding:0;
            background:#0f172a;
            border-radius:10px;
        }

        .live-map .maplibregl-popup-close-button {
            color:white;
        }

        @media(prefers-reduced-motion:reduce) {
            .live-dot.online {
                animation:none;
            }
        }
    `;

    document.head.appendChild(css);

    function mensagem(texto) {
        const el = document.getElementById("live-status");
        if (el) el.textContent = texto;
    }

    function cor(e) {
        if (statusEquipamento(e) !== "online")
            return "#ef4444";

        if (e.tipo === "netbook")
            return "#38bdf8";

        if (e.categoria_tablet === "antigo")
            return "#eab308";

        return "#22c55e";
    }

    function criarPopup(e, local) {
        const div = document.createElement("div");
        div.className = "live-popup";

        const titulo = document.createElement("h3");
        titulo.textContent = e.nome;
        div.appendChild(titulo);

        const dados = [
            ["Patrimônio", e.patrimonio],
            ["Tipo", e.tipo],
            ["Status", statusEquipamento(e)],
            ["Bateria", e.bateria == null
                ? "--" : e.bateria + "%"],
            ["Precisão", local.precisao == null
                ? "--" : Math.round(local.precisao) + " m"],
            ["Última posição",
                new Date(local.registrado_em)
                    .toLocaleString("pt-BR")]
        ];

        dados.forEach(([nome, valor]) => {
            const p = document.createElement("p");
            p.textContent = nome + ": " + valor;
            div.appendChild(p);
        });

        const botao = document.createElement("button");
        botao.textContent = "Acompanhar aparelho";

        botao.onclick = () => {
            const ponto = pontos.get(e.id);

            if (!mapa || !ponto) return;

            seguindo = e.id;

            mapa.easeTo({
                center:ponto.destino,
                zoom:17,
                pitch:55,
                duration:800
            });

            ponto.popup.remove();
        };

        div.appendChild(botao);

        return div;
    }

    function mover(ponto, destino) {
        if (ponto.animacao)
            cancelAnimationFrame(ponto.animacao);

        const inicio = ponto.marker.getLngLat();
        const tempo = performance.now();
        const atual = geracao;

        ponto.destino = destino;

        function animar(agora) {
            if (!mapa || atual !== geracao) return;

            const p = Math.min(
                (agora - tempo) / 1200, 1
            );

            const s = p * p * (3 - 2 * p);

            ponto.marker.setLngLat([
                inicio.lng + (destino[0] - inicio.lng) * s,
                inicio.lat + (destino[1] - inicio.lat) * s
            ]);

            if (p < 1)
                ponto.animacao = requestAnimationFrame(animar);
            else
                ponto.animacao = null;
        }

        ponto.animacao = requestAnimationFrame(animar);
    }

    function atualizarPonto(e, local) {
        const destino = [
            Number(local.longitude),
            Number(local.latitude)
        ];

        let ponto = pontos.get(e.id);

        if (!ponto) {
            const el = document.createElement("div");
            el.className = "live-dot";

            const label = document.createElement("span");
            label.className = "live-label";
            el.appendChild(label);

            const popup = new maplibregl.Popup({
                offset:22
            });

            const marker = new maplibregl.Marker({
                element:el
            })
            .setLngLat(destino)
            .setPopup(popup)
            .addTo(mapa);

            ponto = {
                marker,
                popup,
                el,
                label,
                destino,
                animacao:null
            };

            pontos.set(e.id, ponto);
        }

        ponto.label.textContent = e.nome;

        ponto.el.style.setProperty("--cor", cor(e));

        ponto.el.classList.toggle(
            "online",
            statusEquipamento(e) === "online"
        );

        ponto.popup.setDOMContent(criarPopup(e, local));

        if (
            ponto.destino[0] !== destino[0] ||
            ponto.destino[1] !== destino[1]
        ) {
            mover(ponto, destino);

            if (seguindo === e.id) {
                mapa.easeTo({
                    center:destino,
                    duration:1200
                });
            }
        }
    }

    function remover(id) {
        const p = pontos.get(id);

        if (!p) return;

        if (p.animacao)
            cancelAnimationFrame(p.animacao);

        p.popup.remove();
        p.marker.remove();

        pontos.delete(id);

        if (seguindo === id)
            seguindo = null;
    }

    function centralizar() {
        if (!mapa || !pontos.size) return;

        const limites = new maplibregl.LngLatBounds();

        pontos.forEach(p => limites.extend(p.destino));

        mapa.fitBounds(limites, {
            padding:65,
            maxZoom:17,
            duration:900
        });
    }

    async function atualizar() {
        if (!mapa || consulta) return;

        const atual = geracao;
        const token = {};
        consulta = token;

        try {
            const lista = [...equipamentos];

            const ids = new Set(lista.map(e => e.id));

            for (const id of pontos.keys()) {
                if (!ids.has(id)) remover(id);
            }

            const resultados = await Promise.allSettled(
                lista.map(async e => {
                    const {data,error} = await db
                        .from("localizacoes")
                        .select("latitude,longitude,precisao,registrado_em")
                        .eq("equipamento_id",e.id)
                        .order("registrado_em",{ascending:false})
                        .limit(1)
                        .maybeSingle();

                    if (error) throw error;

                    return {e,local:data};
                })
            );

            if (!mapa || atual !== geracao) return;

            let online = 0;
            let offline = 0;
            let falhas = 0;

            resultados.forEach(r => {
                if (r.status !== "fulfilled") {
                    falhas++;
                    return;
                }

                const {e,local} = r.value;

                if (!local) {
                    remover(e.id);
                    return;
                }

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

                atualizarPonto(e,local);

                if (statusEquipamento(e) === "online")
                    online++;
                else
                    offline++;
            });

            mensagem(
                "GPS AO VIVO | Online: " + online +
                " | Offline: " + offline +
                " | No mapa: " + pontos.size +
                (falhas ? " | Falhas: " + falhas : "") +
                (seguindo ? " | Acompanhando" : "")
            );

            if (!centralizado && pontos.size) {
                centralizado = true;
                centralizar();
            }

        } catch (erro) {
            if (atual === geracao)
                mensagem("Erro: " + erro.message);

        } finally {
            if (consulta === token)
                consulta = null;
        }
    }

    function edificios() {
        const estilo = mapa.getStyle();

        if (!estilo || !estilo.layers) return;

        if (estilo.layers.some(
            l => l.type === "fill-extrusion"
        )) return;

        const camada = estilo.layers.find(
            l => l["source-layer"] === "building"
        );

        if (!camada) return;

        try {
            mapa.addLayer({
                id:"live-buildings",
                type:"fill-extrusion",
                source:camada.source,
                "source-layer":"building",
                minzoom:14,
                paint:{
                    "fill-extrusion-color":"#b8c4d4",
                    "fill-extrusion-height":[
                        "coalesce",
                        ["get","render_height"],
                        ["get","height"],
                        0
                    ],
                    "fill-extrusion-base":[
                        "coalesce",
                        ["get","render_min_height"],
                        0
                    ],
                    "fill-extrusion-opacity":0.85
                }
            });
        } catch (erro) {
            console.warn(erro);
        }
    }

    function destruirLive() {
        geracao++;
        consulta = null;

        for (const id of pontos.keys())
            remover(id);

        if (mapa) {
            mapa.remove();
            mapa = null;
        }

        seguindo = null;
        centralizado = false;
    }

    iniciarMapa = async function() {
        const container = document.getElementById("map");

        if (!container) return;

        if (classico || !window.maplibregl)
            return iniciarOriginal();

        if (mapa) return atualizar();

        container.style.height = "540px";

        container.innerHTML = `
            <div class="live-map">
                <div id="live-canvas"></div>

                <div class="live-tools">
                    <button id="live-2d">2D</button>
                    <button id="live-3d">3D</button>
                    <button id="live-center">Centralizar</button>
                    <button id="live-stop">Parar de seguir</button>
                    <button id="live-classic">Clássico</button>
                </div>

                <div id="live-status">
                    Carregando GPS...
                </div>
            </div>
        `;

        try {
            mapa = new maplibregl.Map({
                container:"live-canvas",
                style:"https://tiles.openfreemap.org/styles/liberty",
                center:[-46.6333,-23.5505],
                zoom:13,
                pitch:55,
                bearing:-15,
                maxPitch:75
            });
        } catch (erro) {
            destruirLive();
            container.replaceChildren();
            classico = true;
            return iniciarOriginal();
        }

        mapa.addControl(
            new maplibregl.NavigationControl(),
            "top-right"
        );

        mapa.addControl(
            new maplibregl.FullscreenControl(),
            "bottom-right"
        );

        const atual = geracao;

        mapa.on("load",() => {
            if (atual !== geracao) return;

            edificios();
            atualizar();
        });

        mapa.on("error",() => {
            if (atual === geracao)
                mensagem("Falha no mapa. Tente o modo Clássico.");
        });

        document.getElementById("live-2d").onclick = () =>
            mapa.easeTo({pitch:0,bearing:0});

        document.getElementById("live-3d").onclick = () =>
            mapa.easeTo({pitch:55,bearing:-15});

        document.getElementById("live-center").onclick = () => {
            seguindo = null;
            centralizar();
        };

        document.getElementById("live-stop").onclick = () => {
            seguindo = null;
        };

        document.getElementById("live-classic").onclick = () => {
            classico = true;
            destruirLive();
            container.replaceChildren();
            iniciarOriginal();
        };
    };

    destruirMapa = function() {
        destruirLive();
        destruirOriginal();
    };

    recarregarMapa = async function() {
        if (mapa && !classico)
            return atualizar();

        return recarregarOriginal();
    };

    setInterval(() => {
        if (painelAtivo && mapa && !document.hidden)
            atualizar();
    },5000);

    console.log("SYSTEM LIVE V1.6 ATIVO");

})();

// FIM DO CODIGO V1.6
