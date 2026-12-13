// Troca de Abas (Cadastrar Empresa vs Agendar)
document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
    document.querySelectorAll(".tab-content").forEach((c) => c.classList.remove("active"));

    btn.classList.add("active");
    const targetId = btn.getAttribute("data-tab");
    if (targetId === "tab-empresa") {
      document.getElementById("form-empresa").classList.add("active");
    } else {
      document.getElementById("form-agendamento").classList.add("active");
    }
  });
});

const inputCnpj = document.getElementById("cnpj_empresa");
const avisoEstreiaUsado = document.getElementById("aviso-estreia-usado");
const textoEstreiaUsado = document.getElementById("texto-estreia-usado");
let cnpjJaUsouEstreia = false;

// Validador matemático oficial de CNPJ
function validarCNPJ(cnpj) {
  const limpo = cnpj.replace(/\D/g, "");
  if (limpo.length !== 14 || /^(\d)\1+$/.test(limpo)) return false;

  let tamanho = limpo.length - 2;
  let numeros = limpo.substring(0, tamanho);
  const digitos = limpo.substring(tamanho);
  let soma = 0;
  let pos = tamanho - 7;

  for (let i = tamanho; i >= 1; i--) {
    soma += numeros.charAt(tamanho - i) * pos--;
    if (pos < 2) pos = 9;
  }
  let resultado = soma % 11 < 2 ? 0 : 11 - (soma % 11);
  if (resultado !== parseInt(digitos.charAt(0), 10)) return false;

  tamanho += 1;
  numeros = limpo.substring(0, tamanho);
  soma = 0;
  pos = tamanho - 7;
  for (let i = tamanho; i >= 1; i--) {
    soma += numeros.charAt(tamanho - i) * pos--;
    if (pos < 2) pos = 9;
  }
  resultado = soma % 11 < 2 ? 0 : 11 - (soma % 11);
  return resultado === parseInt(digitos.charAt(1), 10);
}

function selecionarPlanoPorTipo(tipoPlano) {
  const selectPlano = document.getElementById("plano_selecionado");
  if (!selectPlano) return;

  for (let i = 0; i < selectPlano.options.length; i++) {
    if (selectPlano.options[i].getAttribute("data-tipo") === tipoPlano && !selectPlano.options[i].disabled) {
      selectPlano.selectedIndex = i;
      break;
    }
  }
  atualizarEstimativaPlano();
}

function sincronizarBloqueioEstreiaNaSelect() {
  const selectPlano = document.getElementById("plano_selecionado");
  if (!selectPlano) return;

  for (let i = 0; i < selectPlano.options.length; i++) {
    if (selectPlano.options[i].getAttribute("data-tipo") === "estreia") {
      selectPlano.options[i].disabled = cnpjJaUsouEstreia;
    }
  }

  if (cnpjJaUsouEstreia && selectPlano.options[selectPlano.selectedIndex]?.getAttribute("data-tipo") === "estreia") {
    selecionarPlanoPorTipo("essencial");
  }
}

async function detectarUsoPlanoEstreia(cnpjValor) {
  const limpo = (cnpjValor || "").replace(/\D/g, "");
  cnpjJaUsouEstreia = false;
  avisoEstreiaUsado?.classList.add("hidden");
  sincronizarBloqueioEstreiaNaSelect();

  if (limpo.length !== 14 || !validarCNPJ(cnpjValor)) return;

  const { data, error } = await supabaseClient.rpc("verificar_uso_plano_estreia", {
    p_cnpj: limpo
  });

  if (error || !data) return;

  if (data.ja_usou_estreia) {
    cnpjJaUsouEstreia = true;
    sincronizarBloqueioEstreiaNaSelect();
    if (textoEstreiaUsado) {
      const nomeEmp = data.nome_empresa ? ` (${data.nome_empresa})` : "";
      textoEstreiaUsado.textContent = `O CNPJ ${cnpjValor}${nomeEmp} já utilizou o Plano Estreia. Mudamos para o Plano Essencial (R$ 30 corte / R$ 45 corte e barba por pessoa).`;
    }
    avisoEstreiaUsado?.classList.remove("hidden");
  }
}

if (inputCnpj) {
  inputCnpj.addEventListener("input", (e) => {
    let v = e.target.value.replace(/\D/g, "").slice(0, 14);
    v = v.replace(/^(\d{2})(\d)/, "$1.$2");
    v = v.replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3");
    v = v.replace(/\.(\d{3})(\d)/, ".$1/$2");
    v = v.replace(/(\d{4})(\d)/, "$1-$2");
    e.target.value = v;

    if (v.replace(/\D/g, "").length === 14) {
      detectarUsoPlanoEstreia(v);
    } else {
      cnpjJaUsouEstreia = false;
      avisoEstreiaUsado?.classList.add("hidden");
      sincronizarBloqueioEstreiaNaSelect();
    }
  });

  inputCnpj.addEventListener("blur", (e) => {
    detectarUsoPlanoEstreia(e.target.value);
  });
}

function atualizarEstimativaPlano() {
  const selectPlano = document.getElementById("plano_selecionado");
  const qtdInput = document.getElementById("qtd_funcionarios");
  const resumoEl = document.getElementById("resumo-mensalidade");
  if (!selectPlano || !qtdInput || !resumoEl || selectPlano.options.length === 0) return;

  const opt = selectPlano.options[selectPlano.selectedIndex];
  const label = opt.textContent || "Plano";
  const tipo = opt.getAttribute("data-tipo");
  const unit = parseFloat(opt.getAttribute("data-unit")) || 10;
  const minFunc = CONFIG_BARBEARIA?.minimoFuncionarios || 5;
  const qtd = Math.max(minFunc, parseInt(qtdInput.value, 10) || minFunc);

  const total = (unit * qtd).toFixed(2).replace(".", ",");
  const unitFmt = unit.toFixed(2).replace(".", ",");
  const obs = tipo === "estreia" ? "1 uso por CNPJ." : `Calculado para ${qtd} colaboradores.`;

  resumoEl.innerHTML = `
    <strong style="color: var(--gold);">${label.split("—")[0].trim()}:</strong> R$ ${total} (${qtd} × R$ ${unitFmt}/funcionário)<br>
    <span style="color: var(--text-muted);">${obs}</span>
  `;
}

document.getElementById("plano_selecionado")?.addEventListener("change", atualizarEstimativaPlano);

async function carregarPlanosPublicos() {
  const grid = document.getElementById("grid-planos-publico");
  const selectPlano = document.getElementById("plano_selecionado");
  const selectAgPlano = document.getElementById("ag_plano");

  let planos = [];
  const { data, error } = await supabaseClient
    .from("planos_corporativos")
    .select("*")
    .eq("ativo", true)
    .order("ordem", { ascending: true });

  if (!error && data && data.length > 0) {
    planos = [...data].sort((a, b) => {
      const aEstreia = a.tipo === "estreia" || /estreia/i.test(a.nome || "") ? 0 : 1;
      const bEstreia = b.tipo === "estreia" || /estreia/i.test(b.nome || "") ? 0 : 1;
      if (aEstreia !== bEstreia) return aEstreia - bEstreia;
      return (a.ordem ?? 99) - (b.ordem ?? 99);
    });
  } else {
    planos = [
      {
        id: "estreia",
        tipo: "estreia",
        badge: "ESTREIA",
        nome: "Plano Estreia",
        subtitulo: "R$ 10 por funcionário (1 uso por CNPJ).",
        valor_corte: 10,
        valor_corte_barba: null,
        beneficios: "3 datas previamente agendadas na empresa;Encerrado após a realização das 3 datas;1 uso do Plano Estreia por CNPJ;Zero trabalho extra para o RH ou gestão"
      },
      {
        id: "essencial",
        tipo: "essencial",
        badge: "ESSENCIAL",
        nome: "Plano Essencial",
        subtitulo: "R$ 30 corte ou R$ 45 corte e barba por pessoa.",
        valor_corte: 30,
        valor_corte_barba: 45,
        beneficios: "R$ 30 por corte ou R$ 45 por corte e barba;Pagamento total ao final do pacote;Atendimento na empresa (mín. 5 colab.);Zero trabalho extra para o RH ou gestão"
      }
    ];
  }

  if (grid) grid.innerHTML = "";
  if (selectPlano) selectPlano.innerHTML = "";
  if (selectAgPlano) selectAgPlano.innerHTML = "";

  planos.forEach((p, idx) => {
    const vCorte = Number(p.valor_corte).toFixed(0);
    const temCombo = p.valor_corte_barba && Number(p.valor_corte_barba) > 0;
    const vCombo = temCombo ? Number(p.valor_corte_barba).toFixed(0) : null;

    if (selectPlano) {
      if (temCombo) {
        const optC = document.createElement("option");
        optC.value = `${p.nome} — Corte (R$ ${vCorte}/pessoa)`;
        optC.setAttribute("data-tipo", p.tipo);
        optC.setAttribute("data-unit", p.valor_corte);
        optC.textContent = optC.value;
        selectPlano.appendChild(optC);

        const optCB = document.createElement("option");
        optCB.value = `${p.nome} — Corte e Barba (R$ ${vCombo}/pessoa)`;
        optCB.setAttribute("data-tipo", p.tipo);
        optCB.setAttribute("data-unit", p.valor_corte_barba);
        optCB.textContent = optCB.value;
        selectPlano.appendChild(optCB);
      } else {
        const optU = document.createElement("option");
        optU.value = `${p.nome} — R$ ${vCorte} por funcionário`;
        optU.setAttribute("data-tipo", p.tipo);
        optU.setAttribute("data-unit", p.valor_corte);
        optU.textContent = optU.value;
        selectPlano.appendChild(optU);
      }
    }

    if (selectAgPlano) {
      if (temCombo) {
        const optC = document.createElement("option");
        optC.value = `${p.nome} — Corte (R$ ${vCorte}/pessoa)`;
        optC.setAttribute("data-tipo", p.tipo);
        optC.setAttribute("data-unit", p.valor_corte);
        optC.textContent = optC.value;
        selectAgPlano.appendChild(optC);

        const optCB = document.createElement("option");
        optCB.value = `${p.nome} — Corte e Barba (R$ ${vCombo}/pessoa)`;
        optCB.setAttribute("data-tipo", p.tipo);
        optCB.setAttribute("data-unit", p.valor_corte_barba);
        optCB.textContent = optCB.value;
        selectAgPlano.appendChild(optCB);
      } else {
        const optU = document.createElement("option");
        optU.value = `${p.nome} — R$ ${vCorte} por funcionário`;
        optU.setAttribute("data-tipo", p.tipo);
        optU.setAttribute("data-unit", p.valor_corte);
        optU.textContent = optU.value;
        selectAgPlano.appendChild(optU);
      }
    }

    if (grid) {
      const itensHtml = (p.beneficios || "")
        .split(";")
        .filter((i) => i.trim() !== "")
        .map((item) => `<li><span>${item.trim()}</span></li>`)
        .join("");

      const caixasPreco = temCombo
        ? `
          <div class="plan-promo-boxes">
            <div class="promo-mini-box">
              <span class="mini-label">Corte</span>
              <strong>R$ ${vCorte}</strong>
              <small>POR PESSOA</small>
            </div>
            <div class="promo-mini-box">
              <span class="mini-label">Corte e Barba</span>
              <strong>R$ ${vCombo}</strong>
              <small>POR PESSOA</small>
            </div>
          </div>
        `
        : `
          <div class="plan-promo-boxes" style="grid-template-columns: 1fr;">
            <div class="promo-mini-box">
              <strong>R$ ${vCorte}</strong>
              <small>POR FUNCIONÁRIO</small>
            </div>
          </div>
        `;

      const card = document.createElement("div");
      card.className = "plan-card recommended";
      card.innerHTML = `
        <span class="plan-badge">${p.badge}</span>
        <h3>${p.nome}</h3>
        <p class="plan-subtitle">${p.subtitulo}</p>
        ${caixasPreco}
        <button type="button" class="btn-plan" data-plan-idx="${idx}" data-tipo-plano="${p.tipo}">Escolher ${p.nome.replace(/^Plano\s+/i, "")}</button>
        <div class="plan-features-title">Como funciona o ${p.nome}:</div>
        <ul class="plan-features" style="grid-template-columns: 1fr;">${itensHtml}</ul>
      `;
      grid.appendChild(card);
    }
  });

  document.querySelectorAll(".btn-plan[data-plan-idx]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const tipo = btn.getAttribute("data-tipo-plano");
      document.querySelector('[data-tab="tab-empresa"]').click();
      if (tipo === "estreia" && cnpjJaUsouEstreia) {
        avisoEstreiaUsado?.classList.remove("hidden");
        selecionarPlanoPorTipo("essencial");
      } else {
        selecionarPlanoPorTipo(tipo);
      }
      document.getElementById("nome_empresa")?.focus();
    });
  });

  sincronizarBloqueioEstreiaNaSelect();
  atualizarEstimativaPlano();

  if (typeof atualizarResumoAgendamento === "function") {
    atualizarResumoAgendamento();
  }
}

carregarPlanosPublicos();

// Validação em tempo real da quantidade mínima de funcionários
const inputQtd = document.getElementById("qtd_funcionarios");
const alertaIndividual = document.getElementById("alerta-individual");
const btnSubmitEmpresa = document.getElementById("btn-submit-empresa");

inputQtd.addEventListener("input", () => {
  const qtd = parseInt(inputQtd.value, 10);
  const minFunc = CONFIG_BARBEARIA?.minimoFuncionarios || 5;
  if (!isNaN(qtd) && qtd < minFunc) {
    alertaIndividual.classList.remove("hidden");
    btnSubmitEmpresa.disabled = true;
    btnSubmitEmpresa.style.opacity = "0.5";
  } else {
    alertaIndividual.classList.add("hidden");
    btnSubmitEmpresa.disabled = false;
    btnSubmitEmpresa.style.opacity = "1";
  }
  atualizarEstimativaPlano();
});

// Envio do Formulário de Cadastro da Empresa
const formEmpresa = document.getElementById("form-empresa");
const msgEmpresa = document.getElementById("msg-empresa");

formEmpresa.addEventListener("submit", async (e) => {
  e.preventDefault();
  msgEmpresa.classList.add("hidden");

  const nomeEmpresa = document.getElementById("nome_empresa").value.trim();
  const cnpjRaw = document.getElementById("cnpj_empresa").value.trim();
  const cnpjLimpo = cnpjRaw.replace(/\D/g, "");
  const enderecoEmpresa = document.getElementById("endereco_empresa").value.trim();
  const qtdFuncionarios = parseInt(document.getElementById("qtd_funcionarios").value, 10);
  const contatoWhatsapp = document.getElementById("contato_whatsapp").value.replace(/\D/g, "");
  const nomeResponsavel = document.getElementById("nome_responsavel").value.trim();
  const selectPlano = document.getElementById("plano_selecionado");
  const planoSelecionado = selectPlano.value;
  const tipoEscolhido = selectPlano.options[selectPlano.selectedIndex]?.getAttribute("data-tipo");
  const dataVisita = document.getElementById("emp_data_agendamento")?.value || "";
  const horaVisita = document.getElementById("emp_hora_agendamento")?.value || "";
  const minFunc = CONFIG_BARBEARIA?.minimoFuncionarios || 5;

  if (qtdFuncionarios < minFunc) {
    alertaIndividual.classList.remove("hidden");
    return;
  }

  if (!validarCNPJ(cnpjRaw)) {
    msgEmpresa.textContent = "CNPJ inválido. Confira os números digitados.";
    msgEmpresa.className = "feedback-msg error";
    msgEmpresa.classList.remove("hidden");
    return;
  }

  if (!dataVisita || !horaVisita) {
    msgEmpresa.textContent = "Selecione a data e o horário da 1ª visita.";
    msgEmpresa.className = "feedback-msg error";
    msgEmpresa.classList.remove("hidden");
    return;
  }

  btnSubmitEmpresa.disabled = true;
  btnSubmitEmpresa.textContent = "Verificando CNPJ e enviando...";

  const { data: usoEstreia } = await supabaseClient.rpc("verificar_uso_plano_estreia", {
    p_cnpj: cnpjLimpo
  });

  if (tipoEscolhido === "estreia" && usoEstreia?.ja_usou_estreia) {
    cnpjJaUsouEstreia = true;
    sincronizarBloqueioEstreiaNaSelect();
    avisoEstreiaUsado?.classList.remove("hidden");
    btnSubmitEmpresa.disabled = false;
    btnSubmitEmpresa.textContent = "Solicitar Plano de Fidelização";
    msgEmpresa.textContent = "Este CNPJ já utilizou o Plano Estreia. Alteramos para o Plano Essencial para prosseguir.";
    msgEmpresa.className = "feedback-msg error";
    msgEmpresa.classList.remove("hidden");
    return;
  }

  const isEstreia = tipoEscolhido === "estreia";
  const dataHorarioVisitaISO = `${dataVisita}T${horaVisita}:00-03:00`;
  const [anoV, mesV, diaV] = dataVisita.split("-");

  const { data: empresaCriada, error } = await supabaseClient
    .from("empresas_parceiras")
    .insert([
      {
        nome_empresa: nomeEmpresa,
        cnpj: cnpjRaw,
        endereco: enderecoEmpresa,
        aceitou_divulgacao: false,
        qtd_funcionarios: qtdFuncionarios,
        nome_responsavel: nomeResponsavel,
        contato_whatsapp: contatoWhatsapp,
        plano_escolhido: planoSelecionado,
        data_horario_preferencial: dataHorarioVisitaISO,
        ciclo_cobranca: isEstreia ? "primeiro_mes" : "recorrente_fixo",
        usou_plano_estreia: isEstreia,
        data_uso_estreia: isEstreia ? new Date().toISOString() : null,
        status: "pendente"
      }
    ])
    .select()
    .single();

  btnSubmitEmpresa.disabled = false;
  btnSubmitEmpresa.textContent = "Solicitar Plano de Fidelização";

  if (error || !empresaCriada) {
    console.error("Erro ao cadastrar empresa:", error);
    msgEmpresa.textContent = error?.message?.includes("idx_empresas_cnpj_unico")
      ? "Este CNPJ já está cadastrado no sistema."
      : "Erro ao enviar solicitação. Verifique os dados e tente novamente.";
    msgEmpresa.className = "feedback-msg error";
    msgEmpresa.classList.remove("hidden");
    return;
  }

  const baseUrl = window.location.href.substring(0, window.location.href.lastIndexOf("/") + 1);
  const linkEquipe = `${baseUrl}equipe.html?empresa=${empresaCriada.id}`;
  const textoGrupoEquipe = encodeURIComponent(
    `Pessoal! Agendamos a *Teran Barbearia* aqui na *${nomeEmpresa}* para o dia *${diaV}/${mesV}/${anoV} às ${horaVisita}*.\n` +
    `São *${qtdFuncionarios} vagas* disponíveis. Preencha seu nome, WhatsApp e escolha seu serviço neste link:\n${linkEquipe}`
  );
  const linkZapEquipe = `https://wa.me/?text=${textoGrupoEquipe}`;

  const textoZap = encodeURIComponent(
    `Olá! Cadastrei a empresa *${nomeEmpresa}* (CNPJ: ${cnpjRaw} | ${qtdFuncionarios} funcionários) no *${planoSelecionado}*.\n` +
    `📅 *Data/Hora da 1ª Visita:* ${diaV}/${mesV}/${anoV} às ${horaVisita}\n` +
    `📍 *Endereço:* ${enderecoEmpresa}`
  );
  const linkZap = `https://wa.me/${CONFIG_BARBEARIA.whatsapp}?text=${textoZap}`;

  msgEmpresa.innerHTML = `
    <strong>Solicitação enviada com sucesso!</strong><br>
    1. Avise a barbearia para agilizar a liberação:<br>
    <a href="${linkZap}" target="_blank" class="btn-redirect" style="margin: 8px 0 14px; display: inline-block;">Avisar Barbearia no WhatsApp ↗</a><br>
    <div style="padding: 12px; background: #fdf8ec; border: 1px solid #e2c887; border-radius: 10px; color: #0f172a;">
      <strong>2. Link para os ${qtdFuncionarios} funcionários escolherem o serviço:</strong><br>
      <input type="text" value="${linkEquipe}" readonly onclick="this.select()" style="width: 100%; margin: 8px 0; padding: 8px; border-radius: 8px; border: 1px solid #cbd5e1; font-size: 0.82rem;" />
      <div style="display: flex; gap: 8px; flex-wrap: wrap;">
        <button type="button" onclick="navigator.clipboard.writeText('${linkEquipe}'); this.textContent='Link Copiado!';" class="btn-plan" style="padding: 8px 12px; font-size: 0.82rem;">Copiar Link</button>
        <a href="${linkZapEquipe}" target="_blank" class="btn-redirect" style="padding: 8px 12px; font-size: 0.82rem;">Enviar no Grupo da Equipe ↗</a>
      </div>
    </div>
  `;
  msgEmpresa.className = "feedback-msg success";
  msgEmpresa.classList.remove("hidden");
  formEmpresa.reset();
  inputQtd.value = minFunc;
  cnpjJaUsouEstreia = false;
  avisoEstreiaUsado?.classList.add("hidden");
  sincronizarBloqueioEstreiaNaSelect();
  atualizarEstimativaPlano();
});

// Carrossel de Fotos: arrastar com o mouse e navegação por setas
const carrosselFotos = document.getElementById("carrossel-fotos");
const btnPrevFotos = document.getElementById("btn-prev-fotos");
const btnNextFotos = document.getElementById("btn-next-fotos");

if (carrosselFotos) {
  let isDown = false;
  let startX = 0;
  let scrollLeft = 0;

  carrosselFotos.addEventListener("mousedown", (e) => {
    isDown = true;
    carrosselFotos.classList.add("dragging");
    startX = e.pageX - carrosselFotos.offsetLeft;
    scrollLeft = carrosselFotos.scrollLeft;
  });

  carrosselFotos.addEventListener("mouseleave", () => {
    isDown = false;
    carrosselFotos.classList.remove("dragging");
  });

  carrosselFotos.addEventListener("mouseup", () => {
    isDown = false;
    carrosselFotos.classList.remove("dragging");
  });

  carrosselFotos.addEventListener("mousemove", (e) => {
    if (!isDown) return;
    e.preventDefault();
    const x = e.pageX - carrosselFotos.offsetLeft;
    const walk = (x - startX) * 1.6;
    carrosselFotos.scrollLeft = scrollLeft - walk;
  });

  btnPrevFotos?.addEventListener("click", () => {
    carrosselFotos.scrollBy({ left: -280, behavior: "smooth" });
  });

  btnNextFotos?.addEventListener("click", () => {
    carrosselFotos.scrollBy({ left: 280, behavior: "smooth" });
  });
}