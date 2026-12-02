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

// SYSTEM MONITORAMENTO V1.9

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

// AUTENTICACAO CLOUDFLARE TURNSTILE

async function entrar(evento) {
    evento.preventDefault();

    const email = $("email").value.trim();
    const password = $("password").value;

    const captchaToken = document.querySelector(
        '[name="cf-turnstile-response"]'
    )?.value;

    if (!navigator.onLine) {
        $("login-message").textContent =
            "Sem conexão com a internet.";
        return;
    }

    if (!captchaToken) {
        $("login-message").textContent =
            "Conclua a verificação de segurança.";
        return;
    }

    $("login-button").disabled = true;

    $("login-message").textContent =
        "Verificando acesso...";

    try {
        const { data, error } =
            await db.auth.signInWithPassword({
                email,
                password,
                options: {
                    captchaToken
                }
            });

        if (error) throw error;

        await abrirPainel(data.user);

    } catch (erro) {

        $("login-message").textContent =
            "Falha no acesso: " + erro.message;

    } finally {

        $("login-button").disabled = false;

        if (window.turnstile) {
            try {
                window.turnstile.reset();
            } catch (erro) {
                console.warn("Turnstile:", erro);
            }
        }
    }
}

// ACESSO ADMINISTRATIVO

async function abrirPainel(usuario) {
    const { data, error } = await db.rpc("eh_admin");

    if (error || data !== true) {
        await db.auth.signOut({ scope: "local" });

        $("login-message").textContent =
            "Acesso administrativo não autorizado.";

        return;
    }

    painelAtivo = true;

    $("login-screen").hidden = true;
    $("dashboard").hidden = false;
    $("admin-name").textContent = usuario.email;

    $("password").value = "";
    $("login-message").textContent = "";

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
                console.log(
                    "Realtime:",
                    tabela,
                    payload.eventType
                );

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

// OFFLINE APOS 90 SEGUNDOS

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

// ESTATISTICAS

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

    definirTotal(
        "total-tablets-novos",
        equipamentos.filter(
            e => e.tipo === "tablet" &&
            e.categoria_tablet === "novo"
        ).length
    );

    definirTotal(
        "total-tablets-antigos",
        equipamentos.filter(
            e => e.tipo === "tablet" &&
            e.categoria_tablet === "antigo"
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

// CADASTRO DE EQUIPAMENTOS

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

// NAVEGACAO DO PAINEL V1.9

async function navegar(pagina) {

    if (!painelAtivo) return;

    paginaAtual = pagina;

    const titulos = {
        inicio: "Visão geral",
        equipamentos: "Equipamentos",
        netbooks: "Netbooks",
        tablets: "Tablets",
        "tablets-novos": "Tablets novos",
        "tablets-antigos": "Tablets antigos",
        rastreamento: "Rastreamento",
        rede: "Monitoramento de rede",
        alertas: "Central de alertas",
        historico: "Histórico",
        relatorios: "Relatórios",
        ativacoes: "Ativação de equipamentos",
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

    // NOVO MODULO DE ATIVACOES V1.9

    } else if (pagina === "ativacoes") {

        $("page-content").innerHTML = `
            <section class="panel">
                <h2>Ativação de equipamentos</h2>
                <p>Carregando autorizações...</p>
            </section>
        `;

        if (typeof abrirAtivacoes === "function") {

            try {
                await abrirAtivacoes();

            } catch (erro) {

                console.error("Erro nas ativações:", erro);

                if (paginaAtual === pagina) {
                    $("page-content").textContent =
                        "Erro ao carregar ativações.";
                }
            }

        } else {

            $("page-content").innerHTML = `
                <section class="panel">
                    <h2>Ativação de equipamentos</h2>
                    <p>Módulo ativacoes.js indisponível.</p>
                </section>
            `;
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

// FIM SYSTEM MONITORAMENTO V1.9

console.log("SYSTEM MONITORAMENTO V1.9 carregado.");
