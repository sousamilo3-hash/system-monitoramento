
const $ = (id) => document.getElementById(id);

let equipamentos = [];
let paginaAtual = "inicio";
let conteudoInicial = "";

let canalRealtime = null;
let intervaloMonitoramento = null;
let temporizadorAtualizacao = null;
let atualizando = false;
let atualizacaoPendente = false;
let mapaPendente = false;
let painelAtivo = false;

document.addEventListener("DOMContentLoaded", iniciar);

async function iniciar() {
    conteudoInicial = $("page-content").innerHTML;

    $("login-form").addEventListener("submit", entrar);
    $("logout-button").addEventListener("click", sair);

    $("menu-button").addEventListener("click", () => {
        $("sidebar").classList.toggle("open");
    });

    document.querySelectorAll(".navigation button")
        .forEach(botao => {
            botao.addEventListener("click", () => {
                navegar(botao.dataset.page);
            });
        });

    atualizarIcones();

    window.addEventListener("online", () => {
        if (painelAtivo) {
            iniciarRealtime();
            agendarAtualizacao(true);
        }
    });

    window.addEventListener("offline", () => {
        definirConexao("Sem internet", false);
    });

    document.addEventListener("visibilitychange", () => {
        if (!document.hidden && painelAtivo) {
            agendarAtualizacao(true);
        }
    });

    const { data } = await db.auth.getSession();

    if (data.session) {
        await abrirPainel(data.session.user);
    }
}

function atualizarIcones() {
    if (window.lucide) {
        lucide.createIcons();
    }
}

function definirConexao(texto, conectado) {
    if ($("connection-status")) {
        $("connection-status").textContent = texto;
    }

    document.querySelector(".system-status")
        ?.classList.toggle("connected", conectado);
}

async function entrar(evento) {
    evento.preventDefault();

    const email = $("email").value.trim();
    const password = $("password").value;

    $("login-button").disabled = true;
    $("login-message").textContent = "Conectando...";

    try {
        const { data, error } =
            await db.auth.signInWithPassword({
                email,
                password
            });

        if (error) throw error;

        await abrirPainel(data.user);

    } catch (erro) {
        $("login-message").textContent =
            "Falha no acesso: " + erro.message;
    } finally {
        $("login-button").disabled = false;
    }
}

async function abrirPainel(usuario) {
    const { data, error } = await db.rpc("eh_admin");

    if (error || data !== true) {
        await db.auth.signOut();

        $("login-message").textContent =
            "Acesso administrativo não autorizado.";

        return;
    }

    painelAtivo = true;

    $("login-screen").hidden = true;
    $("dashboard").hidden = false;
    $("admin-name").textContent = usuario.email;

    $("password").value = "";

    await navegar("inicio");

    iniciarRealtime();
    iniciarMonitoramento();
}

async function sair() {
    painelAtivo = false;

    clearInterval(intervaloMonitoramento);
    clearTimeout(temporizadorAtualizacao);

    if (canalRealtime) {
        await db.removeChannel(canalRealtime);
        canalRealtime = null;
    }

    const { error } = await db.auth.signOut();

    if (error) {
        alert(error.message);
        window.location.reload();
        return;
    }

    window.location.reload();
}

// MONITORAMENTO EM TEMPO REAL

function iniciarRealtime() {
    if (!painelAtivo || canalRealtime) return;

    canalRealtime = db.channel("system-monitoramento");

    const tabelas = [
        "equipamentos",
        "localizacoes",
        "conexoes",
        "alertas"
    ];

    tabelas.forEach(tabela => {
        canalRealtime.on(
            "postgres_changes",
            {
                event: "*",
                schema: "public",
                table: tabela
            },
            payload => {
                console.log("Realtime:", tabela, payload.eventType);

                agendarAtualizacao(
                    tabela === "localizacoes" ||
                    tabela === "equipamentos"
                );
            }
        );
    });

    canalRealtime.subscribe(status => {
        console.log("Status Realtime:", status);

        if (!painelAtivo) return;

        if (status === "SUBSCRIBED") {
            definirConexao("Tempo real ativo", true);
            agendarAtualizacao(true);
        }

        if (
            status === "CHANNEL_ERROR" ||
            status === "TIMED_OUT" ||
            status === "CLOSED"
        ) {
            definirConexao("Reconectando...", false);
        }
    });
}

function iniciarMonitoramento() {
    clearInterval(intervaloMonitoramento);

    intervaloMonitoramento = setInterval(() => {
        if (painelAtivo && navigator.onLine) {
            agendarAtualizacao(true);
        }
    }, 30000);
}

function agendarAtualizacao(atualizarMapa = false) {
    if (!painelAtivo) return;

    mapaPendente = mapaPendente || atualizarMapa;

    clearTimeout(temporizadorAtualizacao);

    temporizadorAtualizacao = setTimeout(() => {
        atualizarPainel();
    }, 500);
}

async function atualizarPainel() {
    if (!painelAtivo) return;

    if (atualizando) {
        atualizacaoPendente = true;
        return;
    }

    atualizando = true;

    const atualizarMapa = mapaPendente;
    mapaPendente = false;

    try {
        const sucesso = await carregarEquipamentos();

        if (!sucesso || !painelAtivo) return;

        if (paginaAtual === "inicio") {
            await atualizarEstatisticas();
            renderizarEquipamentos();
        }

        if (
            ["equipamentos", "tablets", "netbooks"]
                .includes(paginaAtual)
        ) {
            const tipo = paginaAtual === "tablets"
                ? "tablet"
                : paginaAtual === "netbooks"
                    ? "netbook"
                    : null;

            renderizarEquipamentos(tipo);
        }

        if (
            atualizarMapa &&
            ["inicio", "rastreamento"].includes(paginaAtual)
        ) {
            await recarregarMapa();
        }

        atualizarIcones();

    } catch (erro) {
        console.error("Erro no monitoramento:", erro);
    } finally {
        atualizando = false;

        if (atualizacaoPendente) {
            atualizacaoPendente = false;
            agendarAtualizacao();
        }
    }
}

async function recarregarMapa() {
    if (!$("map")) return;

    if (typeof destruirMapa === "function") {
        destruirMapa();
    }

    if (typeof iniciarMapa === "function") {
        await iniciarMapa();
    }
}

// EQUIPAMENTOS

async function carregarEquipamentos() {
    const { data, error } = await db
        .from("equipamentos")
        .select("*")
        .order("criado_em", { ascending: false });

    if (error) {
        definirConexao("Erro de conexão", false);
        console.error(error.message);
        return false;
    }

    equipamentos = data || [];

    const realtimeAtivo =
        canalRealtime?.state === "joined";

    definirConexao(
        realtimeAtivo
            ? "Tempo real ativo"
            : "Conectado",
        true
    );

    return true;
}

function definirTotal(id, valor) {
    if ($(id)) {
        $(id).textContent = valor;
    }
}

// Considera offline após 90 segundos sem comunicação.

function statusEquipamento(equipamento) {
    if (equipamento.status !== "online") {
        return "offline";
    }

    if (!equipamento.ultima_conexao) {
        return "offline";
    }

    const ultima = new Date(
        equipamento.ultima_conexao
    ).getTime();

    if (!Number.isFinite(ultima)) {
        return "offline";
    }

    const diferenca = Date.now() - ultima;

    return diferenca > 90000
        ? "offline"
        : "online";
}

async function atualizarEstatisticas() {
    definirTotal(
        "total-equipamentos",
        equipamentos.length
    );

    definirTotal(
        "total-online",
        equipamentos.filter(
            e => statusEquipamento(e) === "online"
        ).length
    );

    definirTotal(
        "total-offline",
        equipamentos.filter(
            e => statusEquipamento(e) === "offline"
        ).length
    );

    definirTotal(
        "total-netbooks",
        equipamentos.filter(
            e => e.tipo === "netbook"
        ).length
    );

    definirTotal(
        "total-tablets",
        equipamentos.filter(
            e => e.tipo === "tablet"
        ).length
    );

    const { count, error } = await db
        .from("alertas")
        .select("*", {
            count: "exact",
            head: true
        })
        .eq("resolvido", false);

    definirTotal(
        "total-alertas",
        error ? "—" : count || 0
    );
}

function renderizarEquipamentos(tipo = null) {
    const lista = $("device-list");

    if (!lista) return;

    lista.replaceChildren();

    const dados = tipo
        ? equipamentos.filter(e => e.tipo === tipo)
        : equipamentos;

    if (!dados.length) {
        const linha = lista.insertRow();
        const celula = linha.insertCell();

        celula.colSpan = 6;
        celula.textContent =
            "Nenhum equipamento cadastrado.";

        return;
    }

    dados.forEach(equipamento => {
        const linha = lista.insertRow();

        linha.insertCell().textContent =
            equipamento.nome || "—";

        linha.insertCell().textContent =
            equipamento.patrimonio || "—";

        linha.insertCell().textContent =
            equipamento.tipo || "—";

        const status = linha.insertCell();
        const indicador = document.createElement("span");

        const estado = statusEquipamento(equipamento);

        indicador.className =
            estado === "online"
                ? "status-online"
                : "status-offline";

        indicador.textContent = estado;

        status.appendChild(indicador);

        linha.insertCell().textContent =
            equipamento.bateria != null
                ? equipamento.bateria + "%"
                : "—";

        linha.insertCell().textContent =
            equipamento.ultima_conexao
                ? new Date(
                    equipamento.ultima_conexao
                ).toLocaleString("pt-BR")
                : "Sem conexão";
    });
}

// CADASTRO

async function cadastrarEquipamento() {
    const nome = prompt("Nome do equipamento:");

    if (!nome?.trim()) return;

    const patrimonio = prompt("Número do patrimônio:");

    if (!patrimonio?.trim()) return;

    const resposta = prompt(
        "Digite 1 para Tablet ou 2 para Netbook:"
    );

    if (!["1", "2"].includes(resposta)) {
        alert("Tipo de equipamento inválido.");
        return;
    }

    const tipo = resposta === "1"
        ? "tablet"
        : "netbook";

    const fabricante = prompt("Fabricante:") || "";
    const modelo = prompt("Modelo:") || "";
    const numero_serie =
        prompt("Número de série:") || "";

    const { error } = await db
        .from("equipamentos")
        .insert({
            nome: nome.trim(),
            patrimonio: patrimonio.trim(),
            tipo,
            fabricante,
            modelo,
            numero_serie,
            status: "offline"
        });

    if (error) {
        alert("Erro no cadastro: " + error.message);
        return;
    }

    alert("Equipamento cadastrado com sucesso!");

    agendarAtualizacao(true);
}

// NAVEGAÇÃO

async function navegar(pagina) {
    paginaAtual = pagina;

    const titulos = {
        inicio: "Visão geral",
        equipamentos: "Equipamentos",
        netbooks: "Netbooks",
        tablets: "Tablets",
        rastreamento: "Rastreamento",
        rede: "Monitoramento de rede",
        alertas: "Central de alertas",
        historico: "Histórico",
        relatorios: "Relatórios",
        configuracoes: "Configurações"
    };

    $("page-title").textContent =
        titulos[pagina] || "Painel";

    document.querySelectorAll(".navigation button")
        .forEach(botao => {
            botao.classList.toggle(
                "active",
                botao.dataset.page === pagina
            );
        });

    $("sidebar").classList.remove("open");

    if (typeof destruirMapa === "function") {
        destruirMapa();
    }

    if (pagina === "inicio") {
        $("page-content").innerHTML = conteudoInicial;

        $("add-device")?.addEventListener(
            "click",
            cadastrarEquipamento
        );

        if (await carregarEquipamentos()) {
            if (paginaAtual !== pagina) return;

            await atualizarEstatisticas();
            renderizarEquipamentos();
        }

        if (
            paginaAtual === pagina &&
            typeof iniciarMapa === "function"
        ) {
            await iniciarMapa();
        }

    } else if (
        ["equipamentos", "tablets", "netbooks"]
            .includes(pagina)
    ) {
        $("page-content").innerHTML = `
            <section class="panel">
                <div class="panel-header">
                    <h2>${titulos[pagina]}</h2>
                    <button id="add-device">
                        + Cadastrar equipamento
                    </button>
                </div>

                <div class="table-container">
                    <table>
                        <thead>
                            <tr>
                                <th>Equipamento</th>
                                <th>Patrimônio</th>
                                <th>Tipo</th>
                                <th>Status</th>
                                <th>Bateria</th>
                                <th>Última conexão</th>
                            </tr>
                        </thead>
                        <tbody id="device-list"></tbody>
                    </table>
                </div>
            </section>
        `;

        $("add-device")?.addEventListener(
            "click",
            cadastrarEquipamento
        );

        if (await carregarEquipamentos()) {
            if (paginaAtual !== pagina) return;

            const tipo = pagina === "tablets"
                ? "tablet"
                : pagina === "netbooks"
                    ? "netbook"
                    : null;

            renderizarEquipamentos(tipo);
        }

    } else if (pagina === "rastreamento") {
        $("page-content").innerHTML = `
            <section class="panel">
                <div class="panel-header">
                    <h2>Localização dos equipamentos</h2>
                </div>
                <div id="map"></div>
            </section>
        `;

        if (typeof iniciarMapa === "function") {
            await iniciarMapa();
        }

    } else {
        $("page-content").innerHTML = `
            <section class="panel">
                <h2>${titulos[pagina] || "Painel"}</h2>
                <p>Módulo em desenvolvimento.</p>
            </section>
        `;
    }

    atualizarIcones();
}
// ==========================================
// SYSTEM MONITORAMENTO V1.1
// GERENCIAMENTO DE EQUIPAMENTOS
// ==========================================

function normalizarPesquisa(valor) {
    return String(valor || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase();
}

function criarFiltrosEquipamentos(lista, tipo) {

    let filtros = $("filtros-equipamentos");

    if (filtros) return;

    filtros = document.createElement("div");

    filtros.id = "filtros-equipamentos";

    filtros.style.cssText = `
        display:flex;
        flex-wrap:wrap;
        gap:12px;
        padding:15px;
    `;

    filtros.innerHTML = `
        <input
            id="pesquisar-equipamento"
            placeholder="Pesquisar nome ou patrimônio"
            style="
                flex:1;
                min-width:180px;
                padding:12px;
                border:1px solid #334155;
                border-radius:8px;
                background:#0f172a;
                color:#fff;
            "
        >

        <select
            id="filtrar-status"
            style="
                padding:12px;
                border:1px solid #334155;
                border-radius:8px;
                background:#0f172a;
                color:#fff;
            "
        >
            <option value="">Todos os status</option>
            <option value="online">Online</option>
            <option value="offline">Offline</option>
        </select>
    `;

    const tabela = lista.closest("table");
    const container = tabela.closest(".table-container");

    (container || tabela).before(filtros);

    $("pesquisar-equipamento")
        .addEventListener("input", () => {
            renderizarEquipamentos(tipo);
        });

    $("filtrar-status")
        .addEventListener("change", () => {
            renderizarEquipamentos(tipo);
        });
}

function criarBotaoAcao(texto, cor, icone, acao) {

    const botao = document.createElement("button");

    botao.type = "button";
    botao.title = texto;

    botao.style.cssText = `
        display:inline-flex;
        align-items:center;
        gap:6px;
        padding:9px 12px;
        margin:3px;
        border:none;
        border-radius:7px;
        background:${cor};
        color:white;
        cursor:pointer;
        font-size:12px;
    `;

    const simbolo = document.createElement("i");
    simbolo.setAttribute("data-lucide", icone);
    simbolo.style.width = "15px";
    simbolo.style.height = "15px";

    botao.appendChild(simbolo);
    botao.appendChild(document.createTextNode(texto));

    botao.addEventListener("click", acao);

    return botao;
}

// NOVA LISTAGEM

function renderizarEquipamentos(tipo = null) {

    const lista = $("device-list");

    if (!lista) return;

    criarFiltrosEquipamentos(lista, tipo);

    const tabela = lista.closest("table");
    const cabecalho = tabela.querySelector("thead tr");

    if (cabecalho &&
        !cabecalho.querySelector(".coluna-acoes")) {

        const th = document.createElement("th");

        th.className = "coluna-acoes";
        th.textContent = "Ações";

        cabecalho.appendChild(th);
    }

    const pesquisa = normalizarPesquisa(
        $("pesquisar-equipamento")?.value
    );

    const filtroStatus =
        $("filtrar-status")?.value || "";

    const dados = equipamentos.filter(e => {

        const correspondeTipo =
            !tipo || e.tipo === tipo;

        const texto = normalizarPesquisa([
            e.nome,
            e.patrimonio,
            e.fabricante,
            e.modelo,
            e.numero_serie
        ].join(" "));

        const correspondePesquisa =
            texto.includes(pesquisa);

        const correspondeStatus =
            !filtroStatus ||
            statusEquipamento(e) === filtroStatus;

        return correspondeTipo &&
               correspondePesquisa &&
               correspondeStatus;
    });

    lista.replaceChildren();

    if (!dados.length) {

        const linha = lista.insertRow();
        const celula = linha.insertCell();

        celula.colSpan = 7;
        celula.textContent =
            "Nenhum equipamento encontrado.";

        return;
    }

    dados.forEach(equipamento => {

        const linha = lista.insertRow();

        linha.insertCell().textContent =
            equipamento.nome || "—";

        linha.insertCell().textContent =
            equipamento.patrimonio || "—";

        linha.insertCell().textContent =
            equipamento.tipo || "—";

        const status = linha.insertCell();
        const indicador = document.createElement("span");

        const estado = statusEquipamento(equipamento);

        indicador.className =
            estado === "online"
                ? "status-online"
                : "status-offline";

        indicador.textContent = estado;

        status.appendChild(indicador);

        linha.insertCell().textContent =
            equipamento.bateria != null
                ? equipamento.bateria + "%"
                : "—";

        linha.insertCell().textContent =
            equipamento.ultima_conexao
                ? new Date(
                    equipamento.ultima_conexao
                ).toLocaleString("pt-BR")
                : "Sem conexão";

        const acoes = linha.insertCell();

        acoes.style.minWidth = "220px";

        acoes.appendChild(
            criarBotaoAcao(
                "Detalhes",
                "#0369a1",
                "eye",
                () => detalhesEquipamento(equipamento.id)
            )
        );

        acoes.appendChild(
            criarBotaoAcao(
                "Editar",
                "#a16207",
                "pencil",
                () => editarEquipamento(equipamento.id)
            )
        );

        acoes.appendChild(
            criarBotaoAcao(
                "Localizar",
                "#15803d",
                "map-pin",
                () => localizarEquipamento(equipamento.id)
            )
        );

        acoes.appendChild(
            criarBotaoAcao(
                "Excluir",
                "#b91c1c",
                "trash-2",
                () => excluirEquipamento(equipamento.id)
            )
        );
    });

    atualizarIcones();
}

// JANELA DE DETALHES

function detalhesEquipamento(id) {

    const e = equipamentos.find(item => item.id === id);

    if (!e) return;

    alert(
        "DETALHES DO EQUIPAMENTO\n\n" +
        "Nome: " + (e.nome || "—") + "\n" +
        "Patrimônio: " + (e.patrimonio || "—") + "\n" +
        "Tipo: " + (e.tipo || "—") + "\n" +
        "Fabricante: " + (e.fabricante || "—") + "\n" +
        "Modelo: " + (e.modelo || "—") + "\n" +
        "Número de série: " + (e.numero_serie || "—") + "\n" +
        "Sistema: " + (e.sistema_operacional || "—") + "\n" +
        "Status: " + statusEquipamento(e) + "\n" +
        "Bateria: " +
        (e.bateria != null ? e.bateria + "%" : "—") + "\n" +
        "Vinculado: " +
        (e.usuario_dispositivo_id ? "Sim" : "Não") + "\n" +
        "Última conexão: " +
        (e.ultima_conexao
            ? new Date(e.ultima_conexao)
                .toLocaleString("pt-BR")
            : "Sem conexão")
    );
}

// EDITAR EQUIPAMENTO

async function editarEquipamento(id) {

    const e = equipamentos.find(item => item.id === id);

    if (!e) return;

    const nome = prompt("Nome:", e.nome || "");

    if (!nome?.trim()) return;

    const patrimonio = prompt(
        "Patrimônio:",
        e.patrimonio || ""
    );

    if (!patrimonio?.trim()) return;

    const tipo = prompt(
        "Tipo: tablet ou netbook",
        e.tipo
    );

    if (tipo === null) return;

    if (!["tablet", "netbook"].includes(tipo)) {
        alert("Tipo inválido.");
        return;
    }

    const fabricante = prompt(
        "Fabricante:",
        e.fabricante || ""
    );

    if (fabricante === null) return;

    const modelo = prompt(
        "Modelo:",
        e.modelo || ""
    );

    if (modelo === null) return;

    const numero_serie = prompt(
        "Número de série:",
        e.numero_serie || ""
    );

    if (numero_serie === null) return;

    const { data, error } = await db
        .from("equipamentos")
        .update({
            nome: nome.trim(),
            patrimonio: patrimonio.trim(),
            tipo,
            fabricante: fabricante.trim(),
            modelo: modelo.trim(),
            numero_serie: numero_serie.trim()
        })
        .eq("id", id)
        .select("id")
        .single();

    if (error || !data) {
        alert(
            "Erro ao editar: " +
            (error?.message || "Registro não encontrado")
        );
        return;
    }

    alert("Equipamento atualizado com sucesso!");

    agendarAtualizacao(true);
}

// EXCLUIR EQUIPAMENTO

async function excluirEquipamento(id) {

    const e = equipamentos.find(item => item.id === id);

    if (!e) return;

    const confirmar = confirm(
        "Deseja excluir o equipamento " +
        e.nome + "?\n\n" +
        "O histórico de localização, conexões " +
        "e alertas associados também poderá ser excluído."
    );

    if (!confirmar) return;

    const verificacao = prompt(
        "Digite o patrimônio para confirmar a exclusão:"
    );

    if (verificacao !== e.patrimonio) {
        alert("Exclusão cancelada.");
        return;
    }

    const { data, error } = await db
        .from("equipamentos")
        .delete()
        .eq("id", id)
        .select("id")
        .single();

    if (error || !data) {
        alert(
            "Erro ao excluir: " +
            (error?.message || "Registro não encontrado")
        );
        return;
    }

    alert("Equipamento excluído com sucesso!");

    agendarAtualizacao(true);
}

// ÚLTIMA LOCALIZAÇÃO REGISTRADA

async function localizarEquipamento(id) {

    const { data, error } = await db
        .from("localizacoes")
        .select("*")
        .eq("equipamento_id", id)
        .order("registrado_em", {
            ascending: false
        })
        .limit(1)
        .maybeSingle();

    if (error) {
        alert("Erro ao localizar: " + error.message);
        return;
    }

    if (!data) {
        alert(
            "Este equipamento ainda não enviou " +
            "nenhuma localização."
        );
        return;
    }

    const latitude = Number(data.latitude);
    const longitude = Number(data.longitude);

    if (
        data.latitude == null ||
        data.longitude == null ||
        !Number.isFinite(latitude) ||
        !Number.isFinite(longitude) ||
        Math.abs(latitude) > 90 ||
        Math.abs(longitude) > 180
    ) {
        alert("Localização inválida.");
        return;
    }

    const confirmar = confirm(
        "ÚLTIMA LOCALIZAÇÃO REGISTRADA\n\n" +
        "Latitude: " + latitude + "\n" +
        "Longitude: " + longitude + "\n" +
        "Precisão: " +
        (data.precisao != null
            ? Math.round(data.precisao) + " metros"
            : "Indisponível") + "\n" +
        "Registrado em: " +
        new Date(data.registrado_em)
            .toLocaleString("pt-BR") +
        "\n\nAbrir localização no Google Maps?"
    );

    if (!confirmar) return;

    const coordenadas = encodeURIComponent(
        latitude + "," + longitude
    );

    window.open(
        "https://www.google.com/maps/search/?api=1&query=" +
        coordenadas,
        "_blank",
        "noopener,noreferrer"
    );
}
