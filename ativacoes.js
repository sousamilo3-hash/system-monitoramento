// SYSTEM MONITORAMENTO V1.9
// GERENCIAMENTO DE ATIVACOES

async function abrirAtivacoes() {

    const { data: admin, error: erroAdmin } =
        await db.rpc("eh_admin");

    if (erroAdmin || admin !== true) {
        alert("Acesso administrativo não autorizado.");
        return;
    }

    const { data, error } = await db
        .from("equipamentos")
        .select("id,nome,patrimonio,tipo")
        .order("nome");

    if (error) {
        alert("Erro: " + error.message);
        return;
    }

    const painel = document.getElementById("page-content");

    painel.innerHTML = `
        <section class="panel">
            <div class="panel-header">
                <h2>Ativação de equipamentos</h2>
            </div>

            <p>Gerencie as autorizações de rastreamento.</p>

            <div id="lista-ativacoes"></div>
        </section>
    `;

    const lista = document.getElementById("lista-ativacoes");

    if (!data || !data.length) {
        lista.textContent = "Nenhum equipamento cadastrado.";
        return;
    }

    data.forEach(equipamento => {

        const card = document.createElement("div");

        card.style.cssText = `
            background: #111b2d;
            border: 1px solid #334155;
            border-radius: 12px;
            padding: 16px;
            margin: 12px 0;
            color: #f1f5f9;
        `;

        const titulo = document.createElement("h3");
        titulo.textContent = equipamento.nome;

        const detalhes = document.createElement("p");

        detalhes.textContent =
            "Patrimônio: " + (equipamento.patrimonio || "—") +
            " | Tipo: " + equipamento.tipo;

        const gerar = document.createElement("button");

        gerar.textContent = "Gerar código de ativação";

        gerar.style.cssText = `
            background: #0284c7;
            color: white;
            padding: 12px;
            border: none;
            border-radius: 8px;
            margin: 5px;
            cursor: pointer;
        `;

        gerar.onclick = async () => {
            gerar.disabled = true;

            try {
                await gerarCodigoAtivacao(equipamento.id);
            } finally {
                gerar.disabled = false;
            }
        };

        const revogar = document.createElement("button");

        revogar.textContent = "Revogar autorização";

        revogar.style.cssText = `
            background: #dc2626;
            color: white;
            padding: 12px;
            border: none;
            border-radius: 8px;
            margin: 5px;
            cursor: pointer;
        `;

        revogar.onclick = async () => {
            revogar.disabled = true;

            try {
                await revogarAtivacao(equipamento.id);
            } finally {
                revogar.disabled = false;
            }
        };

        card.append(titulo, detalhes, gerar, revogar);

        lista.appendChild(card);
    });
}

async function gerarCodigoAtivacao(id) {

    if (!confirm(
        "Gerar um novo código? Autorizações anteriores serão invalidadas."
    )) return;

    const { data, error } = await db.rpc(
        "gerar_codigo_ativacao",
        {
            p_equipamento_id: id
        }
    );

    if (error) {
        alert("Erro ao gerar código: " + error.message);
        return;
    }

    if (!data) {
        alert("Código não gerado.");
        return;
    }

    prompt(
        "Copie o código de ativação. Válido por 24 horas. Compartilhe somente com o responsável autorizado.",
        data
    );
}

async function revogarAtivacao(id) {

    if (!confirm(
        "Deseja revogar a autorização deste equipamento?"
    )) return;

    const { data, error } = await db.rpc(
        "revogar_ativacao",
        {
            p_equipamento_id: id
        }
    );

    if (error) {
        alert("Erro ao revogar: " + error.message);
        return;
    }

    if (data === true) {
        alert("Autorização revogada com sucesso!");
    } else {
        alert("Nenhuma autorização ativa encontrada.");
    }
}

console.log("SYSTEM ATIVACOES V1.9 carregado.");
