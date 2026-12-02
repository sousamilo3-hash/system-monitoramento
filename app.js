// ALTERAÇÃO DE SENHA ADMINISTRATIVA

async function alterarSenhaAdmin(evento) {
    evento.preventDefault();

    const senha = document.getElementById(
        "nova-senha"
    ).value;

    const confirmar = document.getElementById(
        "confirmar-senha"
    ).value;

    const mensagem = document.getElementById(
        "senha-mensagem"
    );

    const botao = document.getElementById(
        "salvar-senha"
    );

    if (senha.length < 12) {
        mensagem.style.color = "#ef4444";
        mensagem.textContent =
            "Use pelo menos 12 caracteres.";
        return;
    }

    if (senha !== confirmar) {
        mensagem.style.color = "#ef4444";
        mensagem.textContent =
            "As senhas não coincidem.";
        return;
    }

    botao.disabled = true;

    mensagem.style.color = "#38bdf8";
    mensagem.textContent = "Atualizando senha...";

    try {

        const { data: autorizado, error: erroAdmin } =
            await db.rpc("eh_admin");

        if (erroAdmin || autorizado !== true) {
            throw new Error("Acesso não autorizado.");
        }

        const { error } = await db.auth.updateUser({
            password: senha
        });

        if (error) throw error;

        mensagem.style.color = "#22c55e";

        mensagem.textContent =
            "Senha alterada com sucesso!";

        evento.target.reset();

    } catch (erro) {

        mensagem.style.color = "#ef4444";

        mensagem.textContent =
            "Erro: " + erro.message;

    } finally {

        botao.disabled = false;

    }
}

function abrirConfiguracoesSeguranca() {

    document.getElementById("page-content").innerHTML = `
        <section class="panel">

            <div class="panel-header">
                <h2>Segurança da conta</h2>
                <i data-lucide="shield-check"
                   style="color:#38bdf8"></i>
            </div>

            <p style="color:#94a3b8">
                Alteração de senha administrativa.
            </p>

            <form id="form-alterar-senha"
                  style="
                    display:flex;
                    flex-direction:column;
                    gap:16px;
                    max-width:450px;
                    padding:20px 0;
                  ">

                <label>Nova senha</label>

                <input
                    id="nova-senha"
                    type="password"
                    placeholder="Digite a nova senha"
                    autocomplete="new-password"
                    minlength="12"
                    required
                >

                <label>Confirmar nova senha</label>

                <input
                    id="confirmar-senha"
                    type="password"
                    placeholder="Confirme a senha"
                    autocomplete="new-password"
                    minlength="12"
                    required
                >

                <button
                    id="salvar-senha"
                    type="submit">

                    Salvar nova senha

                </button>

                <p id="senha-mensagem"
                   role="status"></p>

            </form>

        </section>
    `;

    document.getElementById(
        "form-alterar-senha"
    ).addEventListener(
        "submit",
        alterarSenhaAdmin
    );

    atualizarIcones();
}

// INTEGRAÇÃO COM O MENU CONFIGURAÇÕES

const navegarOriginalSeguranca = navegar;

navegar = async function (pagina) {

    await navegarOriginalSeguranca(pagina);

    if (
        pagina === "configuracoes" &&
        paginaAtual === pagina &&
        painelAtivo
    ) {
        abrirConfiguracoesSeguranca();
    }

};
