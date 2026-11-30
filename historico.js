
// SYSTEM MONITORAMENTO V1.4
// HISTORICO DE LOCALIZACAO

(() => {
    "use strict";

    const navegarOriginal = navegar;
    let mapa = null;
    let consulta = 0;

    navegar = async function(pagina) {
        consulta++;

        if (mapa) {
            mapa.remove();
            mapa = null;
        }

        if (pagina !== "historico") {
            return navegarOriginal(pagina);
        }

        paginaAtual = pagina;

        $("page-title").textContent =
            "Histórico de localização";

        document.querySelectorAll(".navigation button")
            .forEach(b => {
                b.classList.toggle(
                    "active",
                    b.dataset.page === pagina
                );
            });

        $("sidebar").classList.remove("open");

        if (typeof destruirMapa === "function") {
            destruirMapa();
        }

        $("page-content").innerHTML = `
            <section class="panel">
                <div class="panel-header">
                    <h2>Histórico de localização</h2>
                    <i data-lucide="history"></i>
                </div>

                <div style="display:grid;gap:12px;padding:15px">

                    <label>Categoria</label>
                    <select id="hist-categoria">
                        <option value="">Todos</option>
                        <option value="novo">Tablets novos</option>
                        <option value="antigo">Tablets antigos</option>
                        <option value="netbook">Netbooks</option>
                    </select>

                    <label>Equipamento</label>
                    <select id="hist-equipamento"></select>

                    <label>Data inicial</label>
                    <input type="date" id="hist-inicio">

                    <label>Data final</label>
                    <input type="date" id="hist-fim">

                    <button id="hist-consultar">
                        Consultar histórico
                    </button>

                    <p id="hist-mensagem" role="status">
                        Selecione um equipamento.
                    </p>

                </div>
            </section>

            <section class="panel">
                <div class="panel-header">
                    <h2>Mapa de localizações</h2>
                </div>

                <div id="mapa-historico"
                     style="height:380px;width:100%;border-radius:10px">
                </div>
            </section>

            <section class="panel">
                <div class="panel-header">
                    <h2>Registros encontrados</h2>
                    <span id="hist-total">0</span>
                </div>

                <div class="table-container">
                    <table>
                        <thead>
                            <tr>
                                <th>Data e hora</th>
                                <th>Latitude</th>
                                <th>Longitude</th>
                                <th>Precisão</th>
                                <th>Origem</th>
                                <th>Localização</th>
                            </tr>
                        </thead>
                        <tbody id="hist-lista"></tbody>
                    </table>
                </div>
            </section>
        `;

        configurar();

        const atual = consulta;
        const sucesso = await carregarEquipamentos();

        if (
            paginaAtual !== "historico" ||
            atual !== consulta
        ) return;

        if (sucesso) {
            listarEquipamentos();
        } else {
            $("hist-mensagem").textContent =
                "Erro ao carregar equipamentos.";
        }

        iniciarMapaHistorico();
        atualizarIcones();
    };

    function dataLocal(d) {
        return [
            d.getFullYear(),
            String(d.getMonth() + 1).padStart(2, "0"),
            String(d.getDate()).padStart(2, "0")
        ].join("-");
    }

    function configurar() {
        const hoje = new Date();
        const inicio = new Date();

        inicio.setDate(inicio.getDate() - 6);

        $("hist-inicio").value = dataLocal(inicio);
        $("hist-fim").value = dataLocal(hoje);

        $("hist-inicio").max = dataLocal(hoje);
        $("hist-fim").max = dataLocal(hoje);

        document.querySelectorAll(
            "#hist-categoria, #hist-equipamento," +
            "#hist-inicio, #hist-fim"
        ).forEach(campo => {
            campo.style.cssText = `
                width:100%;
                padding:12px;
                background:#0f172a;
                color:white;
                border:1px solid #334155;
                border-radius:8px;
                box-sizing:border-box;
            `;
        });

        $("hist-consultar").style.cssText = `
            background:#2563eb;
            color:white;
            border:0;
            padding:13px;
            border-radius:8px;
            cursor:pointer;
        `;

        $("hist-categoria").onchange = () => {
            listarEquipamentos();
            limparResultados();
        };

        $("hist-equipamento").onchange = limparResultados;
        $("hist-inicio").onchange = limparResultados;
        $("hist-fim").onchange = limparResultados;

        $("hist-consultar").onclick = consultarHistorico;
    }

    function listarEquipamentos() {
        const select = $("hist-equipamento");
        const categoria = $("hist-categoria").value;

        select.replaceChildren(
            new Option("Selecione um equipamento", "")
        );

        equipamentos.filter(e => {
            if (!categoria) return true;

            if (categoria === "netbook") {
                return e.tipo === "netbook";
            }

            return e.tipo === "tablet" &&
                e.categoria_tablet === categoria;

        }).forEach(e => {
            select.appendChild(
                new Option(
                    e.nome + " - " + e.patrimonio,
                    e.id
                )
            );
        });
    }

    function iniciarMapaHistorico() {
        if (!window.L || !$("mapa-historico")) return;

        if (mapa) mapa.remove();

        mapa = L.map("mapa-historico")
            .setView([-23.5505, -46.6333], 11);

        L.tileLayer(
            "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
            {
                maxZoom: 19,
                attribution: "&copy; OpenStreetMap contributors"
            }
        ).addTo(mapa);

        mapa.invalidateSize();
    }

    function limparResultados() {
        consulta++;

        $("hist-total").textContent = "0";
        $("hist-lista").replaceChildren();
        $("hist-consultar").disabled = false;

        $("hist-mensagem").textContent =
            "Aguardando consulta.";

        iniciarMapaHistorico();
    }

    async function consultarHistorico() {
        const id = $("hist-equipamento").value;
        const inicio = $("hist-inicio").value;
        const fim = $("hist-fim").value;

        if (!id) {
            alert("Selecione um equipamento.");
            return;
        }

        if (!inicio || !fim || inicio > fim) {
            alert("Selecione um período válido.");
            return;
        }

        const dataInicio = new Date(inicio + "T00:00:00");
        const dataFim = new Date(fim + "T00:00:00");

        dataFim.setDate(dataFim.getDate() + 1);

        limparResultados();

        const atual = consulta;

        $("hist-consultar").disabled = true;
        $("hist-mensagem").textContent = "Consultando...";

        try {
            const { data, error } = await db
                .from("localizacoes")
                .select("*")
                .eq("equipamento_id", id)
                .gte("registrado_em", dataInicio.toISOString())
                .lt("registrado_em", dataFim.toISOString())
                .order("registrado_em", {
                    ascending: false
                })
                .limit(500);

            if (
                paginaAtual !== "historico" ||
                atual !== consulta
            ) return;

            if (error) throw error;

            const registros = data || [];

            renderizar(registros);
            desenharMapa(registros);

            $("hist-total").textContent = registros.length;

            $("hist-mensagem").textContent =
                registros.length === 0
                    ? "Nenhuma localização registrada."
                    : registros.length === 500
                        ? "Exibindo até 500 registros recentes."
                        : "Consulta concluída.";

        } catch (erro) {
            if (
                paginaAtual === "historico" &&
                atual === consulta
            ) {
                $("hist-mensagem").textContent =
                    "Erro: " + erro.message;
            }
        } finally {
            if (
                paginaAtual === "historico" &&
                atual === consulta
            ) {
                $("hist-consultar").disabled = false;
            }
        }
    }

    function coordenadasValidas(r) {
        return r.latitude != null &&
            r.longitude != null &&
            Number.isFinite(Number(r.latitude)) &&
            Number.isFinite(Number(r.longitude)) &&
            Math.abs(Number(r.latitude)) <= 90 &&
            Math.abs(Number(r.longitude)) <= 180;
    }

    function renderizar(registros) {
        const lista = $("hist-lista");

        lista.replaceChildren();

        if (!registros.length) {
            const celula = lista.insertRow().insertCell();
            celula.colSpan = 6;
            celula.textContent = "Nenhum registro encontrado.";
            return;
        }

        registros.forEach(r => {
            const linha = lista.insertRow();

            linha.insertCell().textContent =
                new Date(r.registrado_em)
                    .toLocaleString("pt-BR");

            linha.insertCell().textContent =
                r.latitude ?? "—";

            linha.insertCell().textContent =
                r.longitude ?? "—";

            linha.insertCell().textContent =
                r.precisao != null
                    ? Math.round(r.precisao) + " m"
                    : "—";

            linha.insertCell().textContent =
                r.origem || "—";

            const botao = document.createElement("button");

            botao.type = "button";
            botao.textContent = "Ver no mapa";

            botao.style.cssText = `
                background:#15803d;
                color:white;
                border:0;
                border-radius:6px;
                padding:8px;
                cursor:pointer;
            `;

            botao.disabled = !coordenadasValidas(r);

            botao.onclick = () => {
                if (!mapa) return;

                mapa.setView([
                    Number(r.latitude),
                    Number(r.longitude)
                ], 17);

                $("mapa-historico").scrollIntoView({
                    behavior: "smooth"
                });
            };

            linha.insertCell().appendChild(botao);
        });
    }

    function desenharMapa(registros) {
        if (!mapa) return;

        const pontos = registros
            .filter(coordenadasValidas)
            .reverse();

        const limites = [];

        pontos.forEach((r, i) => {
            const posicao = [
                Number(r.latitude),
                Number(r.longitude)
            ];

            limites.push(posicao);

            const cor = i === pontos.length - 1
                ? "#ef4444"
                : i === 0
                    ? "#22c55e"
                    : "#38bdf8";

            const marcador = L.circleMarker(posicao, {
                radius: 7,
                color: cor,
                fillColor: cor,
                fillOpacity: 0.85
            }).addTo(mapa);

            const popup = document.createElement("div");

            popup.textContent =
                new Date(r.registrado_em)
                    .toLocaleString("pt-BR") +
                " | Precisão: " +
                (r.precisao != null
                    ? Math.round(r.precisao) + " m"
                    : "Não informada");

            marcador.bindPopup(popup);
        });

        if (limites.length) {
            mapa.fitBounds(limites, {
                padding: [30, 30],
                maxZoom: 17
            });
        }
    }

    console.log("Historico V1.4 carregado.");

})();

// FIM DO MODULO DE HISTORICO
          
