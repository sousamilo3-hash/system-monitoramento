
/* SYSTEM MONITORAMENTO V1.7.2 — MAPA 3D INDIVIDUAL */
(() => {
  "use strict";

  // A versão clássica permanece disponível como alternativa.
  const iniciarClassico = window.iniciarMapa;
  const destruirClassico = window.destruirMapa;
  const recarregarClassico = window.recarregarMapa;

  if (typeof iniciarClassico !== "function" ||
      typeof destruirClassico !== "function") {
    console.error("V1.7.2: mapa.js deve ser carregado antes de mapa3d.js");
    return;
  }

  let mapa3D = null;
  let modoClassico = false;
  let geracao = 0;
  let consultaEmAndamento = false;
  let acompanhando = null;
  let centralizado = false;
  let carregado = false;
  const pontos = new Map();
  const $ = id => document.getElementById(id);

  const estilo = document.createElement("style");
  estilo.textContent = `
    .tracking-layout{display:grid;grid-template-columns:250px minmax(0,1fr);height:600px;overflow:hidden;border-radius:14px;background:#0f172a}
    .tracking-sidebar{padding:14px;overflow:auto;background:#111827;color:#fff}
    .tracking-sidebar h3{margin:0 0 12px;color:#38bdf8;font-size:16px}
    .tracking-sidebar input,.tracking-sidebar select{box-sizing:border-box;width:100%;padding:10px;margin-bottom:10px;border:1px solid #475569;border-radius:8px;background:#0f172a;color:white}
    .tracking-device{display:block;width:100%;text-align:left;padding:10px;margin:0 0 8px;border:1px solid #334155;border-left:4px solid var(--cor);border-radius:8px;background:#1e293b;color:#fff;cursor:pointer}
    .tracking-device small{display:block;margin-top:4px;color:#cbd5e1}
    .tracking-map{position:relative;min-width:0;min-height:0}
    #tracking-canvas{width:100%;height:100%}
    .tracking-tools{position:absolute;top:10px;left:10px;z-index:5;display:flex;gap:5px;flex-wrap:wrap;max-width:calc(100% - 75px)}
    .tracking-tools button{padding:8px;border:1px solid #475569;border-radius:7px;background:#0f172a;color:white;cursor:pointer}
    .tracking-dot{position:relative;width:20px;height:20px;box-sizing:border-box;border:3px solid #fff;border-radius:50%;background:var(--cor);box-shadow:0 0 10px var(--cor);cursor:pointer}
    .tracking-dot.online{animation:trackingPulse 2s infinite}
    .tracking-label{position:absolute;bottom:23px;left:50%;transform:translateX(-50%);padding:4px 7px;border-radius:5px;background:#0f172a;color:#fff;font-size:11px;white-space:nowrap;pointer-events:none}
    #tracking-status{position:absolute;bottom:12px;left:12px;z-index:5;max-width:85%;padding:10px;border-radius:8px;background:#0f172a;color:#fff;font-size:12px}
    .tracking-popup{padding:12px;background:#0f172a;color:#fff;min-width:180px}
    .tracking-popup h3{margin:0 0 8px;color:#38bdf8}
    .tracking-popup p{margin:5px 0}
    .tracking-popup button{margin-top:8px;padding:8px;width:100%;border:0;border-radius:6px;background:#2563eb;color:#fff}
    .tracking-map .maplibregl-popup-content{padding:0;background:#0f172a;border-radius:8px}
    .tracking-map .maplibregl-popup-close-button{color:#fff}
    @keyframes trackingPulse{0%{box-shadow:0 0 0 0 var(--cor)}75%{box-shadow:0 0 0 12px transparent}100%{box-shadow:0 0 0 0 transparent}}
    @media(max-width:750px){.tracking-layout{grid-template-columns:1fr;grid-template-rows:205px 455px;height:660px}}
    @media(prefers-reduced-motion:reduce){.tracking-dot.online{animation:none}}
  `;
  document.head.appendChild(estilo);

  function mensagem(texto) {
    if ($("tracking-status")) $("tracking-status").textContent = texto;
    const diag = $("map-diagnostic");
    if (diag && !mapa3D && texto.startsWith("Falha")) diag.textContent = texto;
  }

  function estaOnline(e) {
    try {
      return typeof window.statusEquipamento === "function"
        ? window.statusEquipamento(e) === "online"
        : e.status === "online";
    } catch (_) { return e.status === "online"; }
  }

  function cor(e) {
    if (!estaOnline(e)) return "#ef4444";
    if (e.tipo === "netbook") return "#38bdf8";
    if (e.categoria_tablet === "antigo") return "#eab308";
    return "#22c55e";
  }

  function removerPonto(id) {
    const p = pontos.get(id);
    if (!p) return;
    p.marker.remove();
    pontos.delete(id);
    if (acompanhando === id) acompanhando = null;
  }

  function destruir3D() {
    geracao++;
    consultaEmAndamento = false;
    for (const id of [...pontos.keys()]) removerPonto(id);
    if (mapa3D) {
      try { mapa3D.remove(); } catch (e) { console.warn(e); }
      mapa3D = null;
    }
    acompanhando = null;
    centralizado = false;
    carregado = false;
  }

  function acompanhar(id) {
    const p = pontos.get(id);
    if (!mapa3D || !p) return;
    acompanhando = id;
    mapa3D.easeTo({center:p.posicao, zoom:18, pitch:55, duration:800});
  }

  function popupEquipamento(e, local) {
    const div = document.createElement("div");
    div.className = "tracking-popup";
    const h = document.createElement("h3");
    h.textContent = e.nome || "Equipamento";
    div.appendChild(h);
    const dados = [
      ["Patrimônio", e.patrimonio || "—"],
      ["Tipo", e.tipo || "—"],
      ["Status", estaOnline(e) ? "Online" : "Offline"],
      ["Bateria", e.bateria == null ? "—" : e.bateria + "%"],
      ["Precisão", local.precisao == null ? "—" : Math.round(local.precisao) + " m"],
      ["Última posição", local.registrado_em ? new Date(local.registrado_em).toLocaleString("pt-BR") : "—"]
    ];
    for (const [nome, valor] of dados) {
      const p = document.createElement("p");
      p.textContent = nome + ": " + valor;
      div.appendChild(p);
    }
    const btn = document.createElement("button");
    btn.textContent = "Acompanhar aparelho";
    btn.onclick = () => { acompanhar(e.id); pontos.get(e.id)?.popup.remove(); };
    div.appendChild(btn);
    return div;
  }

  function atualizarPonto(e, local) {
    const posicao = [Number(local.longitude), Number(local.latitude)];
    let p = pontos.get(e.id);
    if (!p) {
      const elemento = document.createElement("div");
      elemento.className = "tracking-dot";
      const nome = document.createElement("span");
      nome.className = "tracking-label";
      elemento.appendChild(nome);
      const popup = new window.maplibregl.Popup({offset:25});
      const marker = new window.maplibregl.Marker({element:elemento})
        .setLngLat(posicao).setPopup(popup).addTo(mapa3D);
      p = {elemento, nome, popup, marker, posicao, equipamento:e};
      pontos.set(e.id, p);
    }
    const mudou = p.posicao[0] !== posicao[0] || p.posicao[1] !== posicao[1];
    p.posicao = posicao;
    p.equipamento = e;
    p.nome.textContent = e.nome || "Equipamento";
    p.elemento.style.setProperty("--cor", cor(e));
    p.elemento.classList.toggle("online", estaOnline(e));
    p.popup.setDOMContent(popupEquipamento(e, local));
    if (mudou) {
      p.marker.setLngLat(posicao);
      if (acompanhando === e.id) mapa3D.easeTo({center:posicao, duration:850});
    }
  }

  function separarPontos() {
    if (!mapa3D) return;
    const grupos = new Map();
    for (const p of pontos.values()) {
      p.marker.setOffset([0, 0]);
      if (p.elemento.style.display === "none") continue;
      const xy = mapa3D.project(p.posicao);
      const chave = Math.round(xy.x / 35) + ":" + Math.round(xy.y / 35);
      if (!grupos.has(chave)) grupos.set(chave, []);
      grupos.get(chave).push(p);
    }
    for (const grupo of grupos.values()) {
      if (grupo.length < 2) continue;
      const raio = Math.max(28, grupo.length * 7);
      grupo.forEach((p, i) => {
        const angulo = 2 * Math.PI * i / grupo.length;
        p.marker.setOffset([Math.cos(angulo) * raio, Math.sin(angulo) * raio]);
      });
    }
  }

  function renderizarLista() {
    const lista = $("tracking-list");
    if (!lista) return;
    const busca = ($("tracking-search")?.value || "").toLowerCase();
    const filtro = $("tracking-filter")?.value || "todos";
    lista.replaceChildren();
    let visiveis = 0;
    for (const [id, p] of pontos) {
      const e = p.equipamento;
      const texto = [e.nome, e.patrimonio, e.numero_serie].join(" ").toLowerCase();
      const visivel = texto.includes(busca) && (
        filtro === "todos" ||
        filtro === "online" && estaOnline(e) ||
        filtro === "offline" && !estaOnline(e) ||
        filtro === "tablet" && e.tipo === "tablet" ||
        filtro === "netbook" && e.tipo === "netbook"
      );
      p.elemento.style.display = visivel ? "" : "none";
      if (!visivel) continue;
      visiveis++;
      const btn = document.createElement("button");
      btn.className = "tracking-device";
      btn.style.setProperty("--cor", cor(e));
      btn.textContent = e.nome || "Equipamento";
      const info = document.createElement("small");
      info.textContent = (e.patrimonio || "Sem patrimônio") + " | " + (estaOnline(e) ? "Online" : "Offline");
      btn.appendChild(info);
      btn.onclick = () => acompanhar(id);
      lista.appendChild(btn);
    }
    if ($("tracking-count")) $("tracking-count").textContent = `${visiveis} de ${pontos.size} aparelhos localizados`;
    separarPontos();
  }

  function centralizar() {
    if (!mapa3D || !pontos.size) return;
    const bounds = new window.maplibregl.LngLatBounds();
    let quantidade = 0;
    for (const p of pontos.values()) {
      if (p.elemento.style.display === "none") continue;
      bounds.extend(p.posicao);
      quantidade++;
    }
    if (!quantidade) return;
    acompanhando = null;
    mapa3D.fitBounds(bounds, {padding:65, maxZoom:17, duration:900});
  }

  async function atualizar() {
    if (!mapa3D || !carregado || consultaEmAndamento) return;
    consultaEmAndamento = true;
    const atual = geracao;
    try {
      const lista = Array.isArray(window.equipamentos) ? window.equipamentos :
        (typeof equipamentos !== "undefined" && Array.isArray(equipamentos) ? equipamentos : []);
      const ids = new Set(lista.map(e => e.id));
      for (const id of [...pontos.keys()]) if (!ids.has(id)) removerPonto(id);
      const resultados = await Promise.allSettled(lista.map(async e => {
        const {data, error} = await db.from("localizacoes")
          .select("latitude,longitude,precisao,registrado_em")
          .eq("equipamento_id", e.id)
          .order("registrado_em", {ascending:false})
          .limit(1).maybeSingle();
        if (error) throw error;
        return {e, local:data};
      }));
      if (!mapa3D || atual !== geracao) return;
      let falhas = 0;
      for (const r of resultados) {
        if (r.status !== "fulfilled") { falhas++; continue; }
        const {e, local} = r.value;
        if (!local) { removerPonto(e.id); continue; }
        const lat = Number(local.latitude), lng = Number(local.longitude);
        if (local.latitude == null || local.longitude == null ||
            !Number.isFinite(lat) || !Number.isFinite(lng) ||
            Math.abs(lat) > 90 || Math.abs(lng) > 180) { removerPonto(e.id); continue; }
        atualizarPonto(e, local);
      }
      renderizarLista();
      const ativos = [...pontos.values()].filter(p => estaOnline(p.equipamento)).length;
      mensagem(`Localizados: ${pontos.size} | Online: ${ativos} | Offline: ${pontos.size - ativos}` +
        (falhas ? ` | Consultas com falha: ${falhas}` : "") +
        (acompanhando ? " | Acompanhando" : ""));
      if (!centralizado && pontos.size) { centralizado = true; centralizar(); }
    } catch (erro) {
      if (atual === geracao) mensagem("Erro ao consultar GPS: " + erro.message);
    } finally {
      if (atual === geracao) consultaEmAndamento = false;
    }
  }

  function ativarClassico(erro) {
    console.warn("V1.7.2: usando mapa clássico", erro);
    destruir3D();
    modoClassico = true;
    const container = $("map");
    if (!container) return;
    container.replaceChildren();
    container.style.height = "480px";
    iniciarClassico();
    const diag = $("map-diagnostic");
    if (diag) diag.textContent = "Mapa clássico ativo — 3D indisponível neste navegador ou rede";
  }

  function iniciar3D() {
    const container = $("map");
    if (!container) return;
    if (modoClassico || !window.maplibregl) {
      if (!window.maplibregl) modoClassico = true;
      iniciarClassico();
      return;
    }
    if (mapa3D) { atualizar(); return; }

    // Destrói o Leaflet anterior, caso tenha sido aberto antes da versão 3D.
    destruirClassico();
    container.style.height = "auto";
    container.innerHTML = `
      <div class="tracking-layout">
        <aside class="tracking-sidebar">
          <h3>Equipamentos localizados</h3>
          <input id="tracking-search" type="search" placeholder="Pesquisar aparelho" aria-label="Pesquisar aparelho">
          <select id="tracking-filter" aria-label="Filtrar equipamentos">
            <option value="todos">Todos</option>
            <option value="online">Online</option>
            <option value="offline">Offline</option>
            <option value="tablet">Tablets</option>
            <option value="netbook">Netbooks</option>
          </select>
          <p id="tracking-count">Carregando...</p>
          <div id="tracking-list"></div>
        </aside>
        <div class="tracking-map">
          <div id="tracking-canvas"></div>
          <div class="tracking-tools">
            <button id="tracking-2d" type="button">2D</button>
            <button id="tracking-3d" type="button">3D</button>
            <button id="tracking-center" type="button">Centralizar</button>
            <button id="tracking-stop" type="button">Parar de seguir</button>
            <button id="tracking-classic" type="button">Clássico</button>
          </div>
          <div id="tracking-status">Iniciando mapa 3D...</div>
        </div>
      </div>`;

    const atual = geracao;
    try {
      mapa3D = new window.maplibregl.Map({
        container:"tracking-canvas",
        style:"https://tiles.openfreemap.org/styles/liberty",
        center:[-46.6333,-23.5505],
        zoom:12,
        pitch:55,
        bearing:-15,
        maxPitch:75
      });
      mapa3D.addControl(new window.maplibregl.NavigationControl(), "top-right");
      mapa3D.on("load", () => {
        if (atual !== geracao || !mapa3D) return;
        carregado = true;
        mensagem("Mapa 3D carregado. Consultando equipamentos...");
        atualizar();
        setTimeout(() => { if (mapa3D) mapa3D.resize(); }, 250);
      });
      mapa3D.on("moveend", separarPontos);
      mapa3D.on("error", erro => {
        if (atual === geracao) mensagem("Falha ao carregar mapa 3D. Use Clássico se necessário.");
        console.error("Erro MapLibre:", erro?.error || erro);
      });
    } catch (erro) {
      ativarClassico(erro);
      return;
    }

    $("tracking-search").addEventListener("input", renderizarLista);
    $("tracking-filter").addEventListener("change", renderizarLista);
    $("tracking-2d").onclick = () => mapa3D?.easeTo({pitch:0, bearing:0, duration:600});
    $("tracking-3d").onclick = () => mapa3D?.easeTo({pitch:55, bearing:-15, duration:600});
    $("tracking-center").onclick = centralizar;
    $("tracking-stop").onclick = () => { acompanhando = null; mensagem("Acompanhamento individual interrompido."); };
    $("tracking-classic").onclick = () => ativarClassico("Solicitado pelo usuário");

    const diag = $("map-diagnostic");
    if (diag) diag.textContent = "SYSTEM MONITORAMENTO — Mapa 3D V1.7.2 inicializando";
  }

  // Sobrescreve os pontos de entrada existentes, sem alterar app.js.
  window.iniciarMapa = iniciar3D;
  window.destruirMapa = function() {
    destruir3D();
    destruirClassico();
  };
  if (typeof recarregarClassico === "function") {
    window.recarregarMapa = function() {
      if (mapa3D) return atualizar();
      // O recarregamento clássico original chama iniciarMapa, agora 3D.
      return recarregarClassico();
    };
  }

  // O mapa clássico pode ter iniciado antes deste script.
  if (document.readyState !== "loading" && $("map") &&
      $("dashboard") && getComputedStyle($("dashboard")).display !== "none") {
    try { iniciar3D(); } catch (erro) { console.error(erro); }
  }

  setInterval(() => {
    if (mapa3D && carregado && !document.hidden) atualizar();
  }, 5000);

  window.SYSTEM_MAPA3D_V172_READY = true;
  console.info("SYSTEM MONITORAMENTO: mapa3d.js V1.7.2 carregado");
})();
// FIM SYSTEM V1.7.2
         
