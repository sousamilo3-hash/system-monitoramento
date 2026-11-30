
// SYSTEM MONITORAMENTO
// MODULO DE EQUIPAMENTOS V1.1

(() => {
    "use strict";

    function iniciarModulo() {

        if (typeof renderizarEquipamentos !== "function") {
            console.error("Modulo principal indisponivel.");
            return;
        }

        const renderizarOriginal = renderizarEquipamentos;

        renderizarEquipamentos = function(tipo = null) {

            renderizarOriginal(tipo);

            const lista = document.getElementById("device-list");

            if (!lista) return;

            const tabela = lista.closest("table");
            const cabecalho = tabela.querySelector("thead tr");

            if (!cabecalho.querySelector(".acoes-th")) {

                const th = document.createElement("th");
                th.className = "acoes-th";
                th.textContent = "Ações";
                cabecalho.appendChild(th);
            }

            const dados = equipamentos.filter(
                e => !tipo || e.tipo === tipo
            );

            if (!dados.length) {
                if (lista.rows[0]?.cells[0]) {
                    lista.rows[0].cells[0].colSpan = 7;
                }
                return;
            }

            dados.forEach((e, indice) => {

                const linha = lista.rows[indice];

                if (!linha) return;

                const acoes = linha.insertCell();

                acoes.style.minWidth = "220px";

                acoes.appendChild(botao(
                    "Detalhes", "#0369a1",
                    () => detalhes(e)
                ));

                acoes.appendChild(botao(
                    "Editar", "#a16207",
                    () => editar(e)
                ));

                acoes.appendChild(botao(
                    "Localizar", "#15803d",
                    () => localizar(e)
                ));

                acoes.appendChild(botao(
                    "Excluir", "#b91c1c",
                    () => excluir(e)
                ));
            });

            criarPesquisa(tabela);
            aplicarFiltros();
        };

        console.log("Modulo de equipamentos carregado.");
    }

    function botao(texto, cor, acao) {

        const b = document.createElement("button");

        b.type = "button";
        b.textContent = texto;

        b.style.cssText = `
            background:${cor};
            color:white;
            border:0;
            border-radius:7px;
            padding:10px;
            margin:3px;
            cursor:pointer;
        `;

        b.onclick = async () => {

            b.disabled = true;

            try {
                await acao();
            } catch (erro) {
                alert("Erro: " + erro.message);
            } finally {
                b.disabled = false;
            }
        };

        return b;
    }

    function criarPesquisa(tabela) {

        if (document.getElementById("filtros-modulo")) {
            return;
        }

        const div = document.createElement("div");

        div.id = "filtros-modulo";

        div.style.cssText = `
            display:flex;
            flex-wrap:wrap;
            gap:10px;
            padding:15px 0;
        `;

        div.innerHTML = `
            <input
                id="busca-modulo"
                placeholder="Pesquisar equipamento..."
                style="padding:12px;background:#0f172a;
                color:white;border:1px solid #334155;
                border-radius:8px;flex:1;min-width:150px"
            >

            <select
                id="status-modulo"
                style="padding:12px;background:#0f172a;
                color:white;border:1px solid #334155;
                border-radius:8px"
            >
                <option value="">Todos os status</option>
                <option value="online">Online</option>
                <option value="offline">Offline</option>
            </select>
        `;

        const container = tabela.closest(".table-container");

        (container || tabela).before(div);

        document.getElementById("busca-modulo")
            .addEventListener("input", aplicarFiltros);

        document.getElementById("status-modulo")
            .addEventListener("change", aplicarFiltros);
    }

    function aplicarFiltros() {

        const busca = (
            document.getElementById("busca-modulo")
                ?.value || ""
        ).toLowerCase().trim();

        const status =
            document.getElementById("status-modulo")
                ?.value || "";

        document.querySelectorAll("#device-list tr")
            .forEach(linha => {

                if (linha.cells.length < 7) return;

                const texto = (
                    linha.cells[0].textContent + " " +
                    linha.cells[1].textContent
                ).toLowerCase();

                const estado =
                    linha.cells[3].textContent.trim();

                linha.hidden = !(
                    texto.includes(busca) &&
                    (!status || estado === status)
                );
            });
    }

    function detalhes(e) {

        alert([
            "DETALHES DO EQUIPAMENTO",
            "",
            "Nome: " + e.nome,
            "Patrimônio: " + e.patrimonio,
            "Tipo: " + e.tipo,
            "Fabricante: " + (e.fabricante || "—"),
            "Modelo: " + (e.modelo || "—"),
            "Série: " + (e.numero_serie || "—"),
            "Sistema: " + (e.sistema_operacional || "—"),
            "Status: " + statusEquipamento(e),
            "Bateria: " + (
                e.bateria == null ? "—" : e.bateria + "%"
            ),
            "Vinculado: " + (
                e.usuario_dispositivo_id ? "Sim" : "Não"
            ),
            "Última conexão: " + (
                e.ultima_conexao
                    ? new Date(e.ultima_conexao)
                        .toLocaleString("pt-BR")
                    : "Sem conexão"
            )
        ].join("\n"));
    }

    async function editar(e) {

        const nome = prompt("Nome:", e.nome);

        if (!nome?.trim()) return;

        const patrimonio = prompt(
            "Patrimônio:", e.patrimonio
        );

        if (!patrimonio?.trim()) return;

        const resposta = prompt(
            "Tipo: tablet ou netbook", e.tipo
        );

        if (resposta === null) return;

        const tipo = resposta.trim().toLowerCase();

        if (!["tablet", "netbook"].includes(tipo)) {
            alert("Tipo inválido.");
            return;
        }

        const fabricante = prompt(
            "Fabricante:", e.fabricante || ""
        );

        if (fabricante === null) return;

        const modelo = prompt(
            "Modelo:", e.modelo || ""
        );

        if (modelo === null) return;

        const serie = prompt(
            "Número de série:", e.numero_serie || ""
        );

        if (serie === null) return;

        const sistema = prompt(
            "Sistema operacional:",
            e.sistema_operacional || ""
        );

        if (sistema === null) return;

        const { error } = await db
            .from("equipamentos")
            .update({
                nome: nome.trim(),
                patrimonio: patrimonio.trim(),
                tipo,
                fabricante: fabricante.trim(),
                modelo: modelo.trim(),
                numero_serie: serie.trim(),
                sistema_operacional: sistema.trim()
            })
            .eq("id", e.id)
            .select("id")
            .single();

        if (error) throw error;

        alert("Equipamento atualizado!");

        agendarAtualizacao(true);
    }

    async function excluir(e) {

        if (!confirm(
            "Excluir " + e.nome + "?\n\n" +
            "O histórico associado também será apagado."
        )) return;

        const codigo = prompt(
            "Digite o patrimônio para confirmar:"
        );

        if (codigo !== e.patrimonio) {
            alert("Exclusão cancelada.");
            return;
        }

        const { error } = await db
            .from("equipamentos")
            .delete()
            .eq("id", e.id)
            .select("id")
            .single();

        if (error) throw error;

        alert("Equipamento excluído!");

        agendarAtualizacao(true);
    }

    async function localizar(e) {

        const { data, error } = await db
            .from("localizacoes")
            .select("*")
            .eq("equipamento_id", e.id)
            .order("registrado_em", {
                ascending: false
            })
            .limit(1)
            .maybeSingle();

        if (error) throw error;

        if (!data) {
            alert("Nenhuma localização registrada.");
            return;
        }

        const lat = Number(data.latitude);
        const lon = Number(data.longitude);

        if (
            data.latitude == null ||
            data.longitude == null ||
            !Number.isFinite(lat) ||
            !Number.isFinite(lon) ||
            Math.abs(lat) > 90 ||
            Math.abs(lon) > 180
        ) {
            alert("Localização inválida.");
            return;
        }

        const abrir = confirm(
            "Última localização registrada:\n\n" +
            "Latitude: " + lat + "\n" +
            "Longitude: " + lon + "\n" +
            "Data: " + new Date(data.registrado_em)
                .toLocaleString("pt-BR") +
            "\n\nAbrir no Google Maps?\n" +
            "As coordenadas serão enviadas ao Google."
        );

        if (!abrir) return;

        window.open(
            "https://www.google.com/maps/search/?api=1&query=" +
            encodeURIComponent(lat + "," + lon),
            "_blank",
            "noopener,noreferrer"
        );
    }

    iniciarModulo();

})();

// FIM DO MODULO DE EQUIPAMENTOS
