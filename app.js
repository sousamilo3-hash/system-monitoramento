const $ = (id) => document.getElementById(id);

let equipamentos = [];
let paginaAtual = "inicio";
let conteudoInicial = "";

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

    $("login-screen").hidden = true;
    $("dashboard").hidden = false;

    $("admin-name").textContent = usuario.email;

    await navegar("inicio");
}

async function sair() {
    const { error } = await db.auth.signOut();

    if (error) {
        alert(error.message);
        return;
    }

    window.location.reload();
}

async function carregarEquipamentos() {
    const { data, error } = await db
        .from("equipamentos")
        .select("*")
        .order("criado_em", { ascending: false });

    if (error) {
        $("connection-status").textContent = "Erro";
        alert("Erro ao carregar: " + error.message);
        return false;
    }

    equipamentos = data || [];

    $("connection-status").textContent = "Conectado";

    document.querySelector(".system-status")
        ?.classList.add("connected");

    return true;
}

function definirTotal(id, valor) {
    if ($(id)) {
        $(id).textContent = valor;
    }
}

async function atualizarEstatisticas() {
    definirTotal(
        "total-equipamentos",
        equipamentos.length
    );

    definirTotal(
        "total-online",
        equipamentos.filter(e => e.status === "online").length
    );

    definirTotal(
        "total-offline",
        equipamentos.filter(e => e.status === "offline").length
    );

    definirTotal(
        "total-netbooks",
        equipamentos.filter(e => e.tipo === "netbook").length
    );

    definirTotal(
        "total-tablets",
        equipamentos.filter(e => e.tipo === "tablet").length
    );

    const { count, error } = await db
        .from("alertas")
        .select("*", { count: "exact", head: true })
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
        celula.textContent = "Nenhum equipamento cadastrado.";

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

        indicador.className =
            equipamento.status === "online"
                ? "status-online"
                : "status-offline";

        indicador.textContent =
            equipamento.status || "offline";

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
    const numero_serie = prompt("Número de série:") || "";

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

    await navegar(paginaAtual);
}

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

        if (await carregarEquipamentos()) {
            await atualizarEstatisticas();
            renderizarEquipamentos();
        }

        $("add-device")?.addEventListener(
            "click",
            cadastrarEquipamento
        );

        if (typeof iniciarMapa === "function") {
            iniciarMapa();
        }

    } else if (
        ["equipamentos", "tablets", "netbooks"].includes(pagina)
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

        if (await carregarEquipamentos()) {
            const tipo = pagina === "tablets"
                ? "tablet"
                : pagina === "netbooks"
                    ? "netbook"
                    : null;

            renderizarEquipamentos(tipo);
        }

        $("add-device").addEventListener(
            "click",
            cadastrarEquipamento
        );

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
            iniciarMapa();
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
