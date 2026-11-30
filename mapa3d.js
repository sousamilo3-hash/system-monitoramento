
/* SYSTEM MONITORAMENTO V1.7
   INDIVIDUAL TRACKING */

(() => {
    "use strict";

    let mapa = null;
    let seguindo = null;
    let consulta = null;
    let geracao = 0;
    let centralizado = false;
    let classico = false;

    const pontos = new Map();
    const iniciarOriginal = iniciarMapa;
    const destruirOriginal = destruirMapa;
    const recarregarOriginal = recarregarMapa;

    const css = document.createElement("style");

    css.textContent = `
    .tracking-layout {
        display:grid;
        grid-template-columns:250px minmax(0,1fr);
        height:600px;
        border-radius:16px;
        overflow:hidden;
        background:#0f172a;
    }

    .tracking-sidebar {
        padding:14px;
        overflow:auto;
        color:white;
        background:#111827;
    }

    .tracking-sidebar h3 {
        color:#38bdf8;
        margin:0 0 14px;
    }

    .tracking-sidebar input,
    .tracking-sidebar select {
        width:100%;
        padding:10px;
        margin-bottom:10px;
        border:1px solid #334155;
        border-radius:8px;
        background:#0f172a;
        color:white;
    }

    .tracking-device {
        display:block;
        width:100%;
        text-align:left;
        padding:12px;
        margin-bottom:8px;
        border:1px solid #334155;
        border-left:4px solid var(--cor);
        border-radius:9px;
        background:#1e293b;
        color:white;
        cursor:pointer;
    }

    .tracking-device:hover {
        background:#334155;
    }

    .tracking-device small {
        display:block;
        margin-top:6px;
        color:#94a3b8;
    }

    .tracking-map {
        position:relative;
        min-width:0;
        height:100%;
    }

    #tracking-canvas {
        width:100%;
        height:100%;
    }

    .tracking-tools {
        position:absolute;
        top:12px;
        left:12px;
        z-index:5;
        display:flex;
        flex-wrap:wrap;
        gap:6px;
        max-width:80%;
    }

    .tracking-tools button {
        padding:10px;
        border:1px solid #334155;
        border-radius:8px;
        background:#0f172a;
        color:white;
        cursor:pointer;
    }

    .tracking-dot {
        width:20px;
        height:20px;
        border:3px solid white;
        border-radius:50%;
        background:var(--cor);
        box-shadow:0 0 12px var(--cor);
        cursor:pointer;
    }

    .tracking-dot.online {
        animation:trackingPulse 2s infinite;
    }

    @keyframes trackingPulse {
        0% {box-shadow:0 0 0 0 var(--cor);}
        75% {box-shadow:0 0 0 14px transparent;}
        100% {box-shadow:0 0 0 0 transparent;}
    }

    .tracking-label {
        position:absolute;
        bottom:26px;
        left:50%;
        transform:translateX(-50%);
        padding:5px 9px;
        border-radius:6px;
        background:#0f172a;
        color:white;
        font-size:11px;
        white-space:nowrap;
        pointer-events:none;
    }

    #tracking-status {
        position:absolute;
        bottom:35px;
        left:12px;
        z-index:5;
        background:#0f172a;
        color:white;
        padding:12px;
        border-radius:9px;
        font-size:12px;
        max-width:80%;
    }

    .tracking-popup {
        padding:15px;
        background:#0f172a;
        color:white;
        border-radius:10px;
        min-width:180px;
    }

    .tracking-popup h3 {
        color:#38bdf8;
        margin-top:0;
    }

    .tracking-popup button {
        width:100%;
        padding:10px;
        border:0;
        border-radius:8px;
        background:#2563eb;
        color:white;
        cursor:pointer;
    }

    .tracking-map .maplibregl-popup-content {
        padding:0;
        background:#0f172a;
        border-radius:10px;
    }

    .tracking-map .maplibregl-popup-close-button {
        color:white;
    }

    @media(max-width:750px) {
        .tracking-layout {
            grid-template-columns:1fr;
            grid-template-rows:210px 450px;
            height:660px;
        }
    }

    @media(prefers-reduced-motion:reduce) {
        .tracking-dot.online {
            animation:none;
        }
    }
    `;

    document.head.appendChild(css);

    const el = id => document.getElementById(id);

    function mensagem(texto) {
        if (el("tracking-status"))
            el("tracking-status").textContent = texto;
    }

    function online(e) {
        return statusEquipamento(e) === "online";
    }

    function cor(e) {
        if (!online(e)) return "#ef4444";
        if (e.tipo === "netbook") return "#38bdf8";
        if (e.categoria_tablet === "antigo")
            return "#eab308";
        return "#22c55e";
    }

    function acompanhar(id) {
        const p = pontos.get(id);

        if (!mapa || !p) return;

        seguindo = id;

        mapa.easeTo({
            center:p.destino,
            zoom:18,
            pitch:55,
            duration:900
        });
    }

    function criarPopup(e, local) {
        const div = document.createElement("div");
        div.className = "tracking-popup";

        const titulo = document.createElement("h3");
        titulo.textContent = e.nome;
        div.appendChild(titulo);

        const dados = [
            ["Patrimônio",e.patrimonio],
            ["Tipo",e.tipo],
            ["Série",e.numero_serie || "--"],
            ["Status",online(e) ? "Online" : "Offline"],
            ["Bateria",e.bateria == null
                ? "--" : e.bateria + "%"],
            ["Precisão",local.precisao == null
                ? "--" : Math.round(local.precisao) + " m"],
            ["Última posição",
                new Date(local.registrado_em)
                    .toLocaleString("pt-BR")]
        ];

        dados.forEach(([nome,valor]) => {
            const p = document.createElement("p");
            p.textContent = nome + ": " + valor;
            div.appendChild(p);
        });

        const botao = document.createElement("button");
        botao.textContent = "Acompanhar aparelho";

        botao.onclick = () => {
            acompanhar(e.id);
            pontos.get(e.id)?.popup.remove();
        };

        div.appendChild(botao);

        return div;
    }

    function mover(p, destino) {
        if (p.animacao)
            cancelAnimationFrame(p.animacao);

        const inicio = p.marker.getLngLat();
        const tempo = performance.now();
        const atual = geracao;

        p.destino = destino;

        function animar(agora) {
            if (!mapa || atual !== geracao) return;

            const t = Math.min(
                (agora-tempo)/1000,1
            );

            const s = t*t*(3-2*t);

            p.marker.setLngLat([
                inicio.lng+(destino[0]-inicio.lng)*s,
                inicio.lat+(destino[1]-inicio.lat)*s
            ]);

            if (t < 1)
                p.animacao = requestAnimationFrame(animar);
            else
                p.animacao = null;
        }

        p.animacao = requestAnimationFrame(animar);
    }

    function atualizarPonto(e, local) {
        const destino = [
            Number(local.longitude),
            Number(local.latitude)
        ];

        let p = pontos.get(e.id);

        if (!p) {
            const elemento = document.createElement("div");
            elemento.className = "tracking-dot";

            const label = document.createElement("span");
            label.className = "tracking-label";

            elemento.appendChild(label);

            const popup = new maplibregl.Popup({
                offset:25
            });

            const marker = new maplibregl.Marker({
                element:elemento
            })
            .setLngLat(destino)
            .setPopup(popup)
            .addTo(mapa);

            p = {
                marker,
                popup,
                elemento,
                label,
                destino,
                animacao:null,
                equipamento:e
            };

            pontos.set(e.id,p);
        }

        p.equipamento = e;

        p.label.textContent = e.nome;

        p.elemento.style.setProperty(
            "--cor",cor(e)
        );

        p.elemento.classList.toggle(
            "online",online(e)
        );

        p.popup.setDOMContent(
            criarPopup(e,local)
        );

        if (
            p.destino[0] !== destino[0] ||
            p.destino[1] !== destino[1]
        ) {
            mover(p,destino);

            if (seguindo === e.id) {
                mapa.easeTo({
                    center:destino,
                    duration:1000
                });
            }
        }
    }

    function separarPontos() {
        if (!mapa) return;

        const grupos = new Map();

        pontos.forEach(p => {
            p.marker.setOffset([0,0]);

            if (p.elemento.style.display === "none")
                return;

            const tela = mapa.project(p.destino);

            const chave =
                Math.round(tela.x/40) + ":" +
                Math.round(tela.y/40);

            if (!grupos.has(chave))
                grupos.set(chave,[]);

            grupos.get(chave).push(p);
        });

        grupos.forEach(grupo => {
            if (grupo.length < 2) return;

            grupo.sort((a,b) =>
                a.equipamento.id.localeCompare(
                    b.equipamento.id
                )
            );

            const raio = Math.max(
                30,grupo.length*6
            );

            grupo.forEach((p,i) => {
                const angulo =
                    (2*Math.PI*i)/grupo.length;

                p.marker.setOffset([
                    Math.cos(angulo)*raio,
                    Math.sin(angulo)*raio
                ]);
            });
        });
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

    function renderizarLista() {
        const lista = el("tracking-list");

        if (!lista) return;

        const busca = (
            el("tracking-search")?.value || ""
        ).toLowerCase();

        const filtro =
            el("tracking-filter")?.value || "todos";

        lista.replaceChildren();

        let total = 0;

        pontos.forEach((p,id) => {
            const e = p.equipamento;

            const texto = [
                e.nome,
                e.patrimonio,
                e.numero_serie
            ].join(" ").toLowerCase();

            const visivel =
                texto.includes(busca) &&
                (
                    filtro === "todos" ||
                    filtro === "online" && online(e) ||
                    filtro === "offline" && !online(e) ||
                    filtro === "tablet" && e.tipo === "tablet" ||
                    filtro === "netbook" && e.tipo === "netbook"
                );

            p.elemento.style.display =
                visivel ? "" : "none";

            if (!visivel) {
                p.popup.remove();

                if (seguindo === id)
                    seguindo = null;

                return;
            }

            total++;

            const botao = document.createElement("button");
            botao.className = "tracking-device";

            botao.style.setProperty(
                "--cor",cor(e)
            );

            botao.textContent = e.nome;

            const info = document.createElement("small");

            info.textContent =
                e.patrimonio + " | " +
                (online(e) ? "Online" : "Offline");

            botao.appendChild(info);

            botao.onclick = () => {
                acompanhar(id);
            };

            lista.appendChild(botao);
        });

        el("tracking-count").textContent =
            total + " de " + pontos.size +
            " aparelhos localizados";

        separarPontos();
    }

    function centralizar() {
        if (!mapa || !pontos.size) return;

        seguindo = null;

        const limites =
            new maplibregl.LngLatBounds();

        let total = 0;

        pontos.forEach(p => {
            if (p.elemento.style.display !== "none") {
                limites.extend(p.destino);
                total++;
            }
        });

        if (total) {
            mapa.fitBounds(limites,{
                padding:70,
                maxZoom:17,
                duration:900
            });
        }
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

            const resultados =
                await Promise.allSettled(
                    lista.map(async e => {
                        const {data,error} = await db
                            .from("localizacoes")
                            .select("latitude,longitude,precisao,registrado_em")
                            .eq("equipamento_id",e.id)
                            .order("registrado_em",{
                                ascending:false
                            })
                            .limit(1)
                            .maybeSingle();

                        if (error) throw error;

                        return {e,local:data};
                    })
                );

            if (!mapa || atual !== geracao) return;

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
                    Math.abs(lat)>90 ||
                    Math.abs(lng)>180
                ) return;

                atualizarPonto(e,local);
            });

            renderizarLista();

            const ativos = [...pontos.values()]
                .filter(p => online(p.equipamento))
                .length;

            mensagem(
                "Localizados: " + pontos.size +
                " | Online: " + ativos +
                " | Offline: " + (pontos.size-ativos) +
                (falhas ? " | Falhas: "+falhas : "") +
                (seguindo ? " | Acompanhando" : "")
            );

            if (!centralizado && pontos.size) {
                centralizado = true;
                centralizar();
            }

        } catch (erro) {
            if (atual === geracao)
                mensagem("Erro: "+erro.message);

        } finally {
            if (consulta === token)
                consulta = null;
        }
    }

    function edificios() {
        const estilo = mapa.getStyle();

        if (!estilo?.layers) return;

        if (estilo.layers.some(
            l => l.type === "fill-extrusion"
        )) return;

        const camada = estilo.layers.find(
            l => l["source-layer"] === "building"
        );

        if (!camada) return;

        try {
            mapa.addLayer({
                id:"tracking-buildings",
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
        const container = el("map");

        if (!container) return;

        if (classico || !window.maplibregl)
            return iniciarOriginal();

        if (mapa) return atualizar();

        container.style.height = "auto";

        container.innerHTML = `
        <div class="tracking-layout">

            <aside class="tracking-sidebar">

                <h3>Equipamentos localizados</h3>

                <input id="tracking-search"
                       placeholder="Pesquisar aparelho">

                <select id="tracking-filter">
                    <option value="todos">Todos</option>
                    <option value="online">Online</option>
                    <option value="offline">Offline</option>
                    <option value="tablet">Tablets</option>
                    <option value="netbook">Netbooks</option>
                </select>

                <p id="tracking-count">
                    Carregando...
                </p>

                <div id="tracking-list"></div>

            </aside>

            <div class="tracking-map">

                <div id="tracking-canvas"></div>

                <div class="tracking-tools">

                    <button id="tracking-2d">2D</button>

                    <button id="tracking-3d">3D</button>

                    <button id="tracking-center">
                        Centralizar
                    </button>

                    <button id="tracking-stop">
                        Parar de seguir
                    </button>

                    <button id="tracking-classic">
                        Clássico
                    </button>

                </div>

                <div id="tracking-status">
                    Carregando GPS...
                </div>

            </div>

        </div>
        `;

        try {
            mapa = new maplibregl.Map({
                container:"tracking-canvas",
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
            container.style.height = "480px";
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

        mapa.on("moveend",separarPontos);

        mapa.on("error",() => {
            if (atual === geracao)
                mensagem("Falha no mapa. Tente o modo Clássico.");
        });

        el("tracking-search").oninput =
            renderizarLista;

            
