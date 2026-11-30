let mapa = null;
let marcadores = null;
let intervaloMapa = null;
let geracaoMapa = 0;

function iniciarMapa() {
    destruirMapa();

    const elemento = document.getElementById("map");

    if (!elemento || !window.L) return;

    mapa = L.map("map").setView(
        [-23.5489, -46.6388],
        11
    );

    L.tileLayer(
        "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
        {
            maxZoom: 19,
            attribution: "&copy; OpenStreetMap contributors"
        }
    ).addTo(mapa);

    marcadores = L.layerGroup().addTo(mapa);

    atualizarMapa(true);

    intervaloMapa = setInterval(() => {
        atualizarMapa(false);
    }, 30000);

    setTimeout(() => {
        if (mapa) mapa.invalidateSize();
    }, 300);
}

async function atualizarMapa(centralizar = false) {
    if (!mapa || !marcadores) return;

    const geracao = geracaoMapa;

    try {
        const { data, error } = await db
            .from("localizacoes")
            .select(`
                equipamento_id,
                latitude,
                longitude,
                precisao,
                origem,
                registrado_em,
                equipamentos (
                    nome,
                    patrimonio,
                    tipo,
                    status,
                    bateria
                )
            `)
            .order("registrado_em", {
                ascending: false
            })
            .limit(1000);

        if (error) throw error;

        if (geracao !== geracaoMapa || !mapa) return;

        marcadores.clearLayers();

        const registrados = new Set();
        const posicoes = [];

        for (const local of data || []) {
            if (registrados.has(local.equipamento_id)) {
                continue;
            }

            if (
                local.latitude == null ||
                local.longitude == null
            ) continue;

            const latitude = Number(local.latitude);
            const longitude = Number(local.longitude);

            if (
                !Number.isFinite(latitude) ||
                !Number.isFinite(longitude) ||
                Math.abs(latitude) > 90 ||
                Math.abs(longitude) > 180
            ) continue;

            registrados.add(local.equipamento_id);

            const equipamento = local.equipamentos || {};

            const online =
                equipamento.status === "online";

            const cor = online
                ? "#22c55e"
                : "#64748b";

            const marcador = L.circleMarker(
                [latitude, longitude],
                {
                    radius: 10,
                    color: "#ffffff",
                    weight: 2,
                    fillColor: cor,
                    fillOpacity: 0.9
                }
            );

            const popup = document.createElement("div");

            const titulo = document.createElement("strong");

            titulo.textContent =
                equipamento.nome || "Equipamento";

            popup.appendChild(titulo);

            const informacoes = [
                "Patrimônio: " +
                    (equipamento.patrimonio || "—"),

                "Tipo: " +
                    (equipamento.tipo || "—"),

                "Status registrado: " +
                    (equipamento.status || "offline"),

                "Bateria: " +
                    (equipamento.bateria != null
                        ? equipamento.bateria + "%"
                        : "Indisponível"),

                "Precisão: " +
                    (local.precisao != null
                        ? local.precisao + " metros"
                        : "Indisponível"),

                "Origem: " +
                    (local.origem || "—"),

                "Última localização: " +
                    new Date(
                        local.registrado_em
                    ).toLocaleString("pt-BR")
            ];

            informacoes.forEach(texto => {
                const linha = document.createElement("div");
                linha.textContent = texto;
                popup.appendChild(linha);
            });

            marcador.bindPopup(popup);
            marcador.addTo(marcadores);

            posicoes.push([latitude, longitude]);
        }

        if (centralizar && posicoes.length > 0) {
            mapa.fitBounds(posicoes, {
                padding: [40, 40],
                maxZoom: 17
            });
        }

    } catch (erro) {
        console.error(
            "Erro ao atualizar mapa:",
            erro.message
        );
    }
}

function destruirMapa() {
    geracaoMapa++;

    if (intervaloMapa) {
        clearInterval(intervaloMapa);
        intervaloMapa = null;
    }

    if (mapa) {
        mapa.remove();
        mapa = null;
    }

    marcadores = null;
}
