
// SYSTEM MONITORAMENTO V1.3
// MODULO DE CATEGORIAS DE TABLETS

(() => {
    "use strict";

    const categorias = {
        "tablets-novos": "novo",
        "tablets-antigos": "antigo"
    };

    const titulos = {
        "tablets-novos": "Tablets novos",
        "tablets-antigos": "Tablets antigos"
    };

    const navegarOriginal = navegar;
    const renderizarOriginal = renderizarEquipamentos;
    const estatisticasOriginal = atualizarEstatisticas;
    const atualizarOriginal = atualizarPainel;
    const cadastrarOriginal = cadastrarEquipamento;

    function atualizarContadores() {

        definirTotal(
            "total-tablets-novos",
            equipamentos.filter(e =>
                e.tipo === "tablet" &&
                e.categoria_tablet === "novo"
            ).length
        );

        definirTotal(
            "total-tablets-antigos",
            equipamentos.filter(e =>
                e.tipo === "tablet" &&
                e.categoria_tablet === "antigo"
            ).length
        );
    }

    atualizarEstatisticas = async function() {

        await estatisticasOriginal();

        atualizarContadores();
    };

    navegar = async function(pagina) {

        if (!categorias[pagina]) {

            await navegarOriginal(pagina);

            return;
        }

        paginaAtual = pagina;

        $("page-title").textContent = titulos[pagina];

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

        $("page-content").innerHTML = `
            <section class="panel">

                <div class="panel-header">

                    <h2>${titulos[pagina]}</h2>

                    <button id="add-device">
                        + Cadastrar tablet
                    </button>

                </div>

                <p id="contador-categoria"></p>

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

        $("add-device").addEventListener(
            "click",
            cadastrarEquipamento
        );

        if (await carregarEquipamentos()) {

            if (paginaAtual !== pagina) return;

            renderizarEquipamentos("tablet");
        }

        atualizarIcones();
    };

    renderizarEquipamentos = function(tipo = null) {

        const categoria = categorias[paginaAtual];

        const todos = equipamentos;

        try {

            if (categoria) {

                equipamentos = todos.filter(e =>
                    e.tipo === "tablet" &&
                    e.categoria_tablet === categoria
                );
            }

            renderizarOriginal(
                categoria ? "tablet" : tipo
            );

            const lista = $("device-list");

            if (!lista) return;

            const dados = equipamentos.filter(e =>
                !tipo || e.tipo === tipo
            );

            const contador = $("contador-categoria");

            if (contador) {

                contador.textContent =
                    "Total nesta categoria: " +
                    dados.length;
            }

            dados.forEach((e, indice) => {

                if (e.tipo !== "tablet") return;

                const linha = lista.rows[indice];

                if (!linha) return;

                const celula = linha.cells[2];

                if (!celula) return;

                const categoriaTexto =
                    e.categoria_tablet === "novo"
                        ? "Novo"
                        : e.categoria_tablet === "antigo"
                            ? "Antigo"
                            : "Sem classificação";

                const texto = document.createElement("small");

                texto.textContent = categoriaTexto;

                texto.style.cssText = `
                    display:block;
                    margin-top:5px;
                    color:${
                        e.categoria_tablet === "novo"
                            ? "#22c55e"
                            : e.categoria_tablet === "antigo"
                                ? "#eab308"
                                : "#94a3b8"
                    };
                `;

                celula.appendChild(texto);

                const botao = document.createElement("button");

                botao.type = "button";

                botao.textContent = "Classificar";

                botao.style.cssText = `
                    background:#334155;
                    color:white;
                    border:0;
                    border-radius:6px;
                    padding:8px;
                    margin-top:6px;
                    cursor:pointer;
                `;

                botao.onclick = () => classificar(e);

                celula.appendChild(botao);
            });

        } finally {

            equipamentos = todos;
        }
    };

    async function classificar(e) {

        const resposta = prompt(
            "Classificação do tablet:\n\n" +
            "1 - Tablet novo\n" +
            "2 - Tablet antigo",
            e.categoria_tablet === "antigo" ? "2" : "1"
        );

        if (resposta === null) return;

        if (!["1", "2"].includes(resposta)) {

            alert("Categoria inválida.");

            return;
        }

        const categoria = resposta === "1"
            ? "novo"
            : "antigo";

        const { error } = await db
            .from("equipamentos")
            .update({
                categoria_tablet: categoria
            })
            .eq("id", e.id)
            .eq("tipo", "tablet")
            .select("id")
            .single();

        if (error) {

            alert("Erro: " + error.message);

            return;
        }

        alert("Categoria atualizada!");

        agendarAtualizacao(true);
    }

    cadastrarEquipamento = async function() {

        let categoria = categorias[paginaAtual] || null;

        let tipo = categoria || paginaAtual === "tablets"
            ? "tablet"
            : paginaAtual === "netbooks"
                ? "netbook"
                : null;

        if (!tipo) {

            const resposta = prompt(
                "1 - Tablet\n2 - Netbook"
            );

            if (!["1", "2"].includes(resposta)) return;

            tipo = resposta === "1"
                ? "tablet"
                : "netbook";
        }

        if (tipo === "tablet" && !categoria) {

            const resposta = prompt(
                "1 - Tablet novo\n2 - Tablet antigo"
            );

            if (!["1", "2"].includes(resposta)) return;

            categoria = resposta === "1"
                ? "novo"
                : "antigo";
        }

        const nome = prompt("Nome do equipamento:");

        if (!nome?.trim()) return;

        const patrimonio = prompt("Patrimônio:");

        if (!patrimonio?.trim()) return;

        const fabricante = prompt("Fabricante:");

        if (fabricante === null) return;

        const modelo = prompt("Modelo:");

        if (modelo === null) return;

        const serie = prompt("Número de série:");

        if (serie === null) return;

        const { error } = await db
            .from("equipamentos")
            .insert({
                nome: nome.trim(),
                patrimonio: patrimonio.trim(),
                tipo,
                categoria_tablet: categoria,
                fabricante: fabricante.trim(),
                modelo: modelo.trim(),
                numero_serie: serie.trim(),
                status: "offline"
            });

        if (error) {

            alert("Erro no cadastro: " + error.message);

            return;
        }

        alert("Equipamento cadastrado com sucesso!");

        agendarAtualizacao(true);
    };

    atualizarPainel = async function() {

        await atualizarOriginal();

        if (!painelAtivo) return;

        if (categorias[paginaAtual]) {

            renderizarEquipamentos("tablet");
        }

        atualizarContadores();
    };

    console.log("Modulo de tablets V1.3 carregado.");

})();

// FIM DO MODULO DE TABLETS
