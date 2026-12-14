const params = new URLSearchParams(window.location.search);
const empresaId = params.get("empresa");
const visitaId = params.get("visita");

const loadingEl = document.getElementById("loading-equipe");
const erroLinkEl = document.getElementById("erro-link-equipe");
const conteudoEl = document.getElementById("conteudo-equipe");

const tituloEmpresaEl = document.getElementById("titulo-empresa-equipe");
const badgePlanoEl = document.getElementById("badge-plano-equipe");
const textoVagasEl = document.getElementById("texto-vagas-restantes");
const contadorVagasEl = document.getElementById("contador-vagas");
const barraProgressoEl = document.getElementById("barra-progresso-vagas");
const infoDataLocalEl = document.getElementById("info-data-local");
const avisoLotadoEl = document.getElementById("aviso-lotado");

const formInscricao = document.getElementById("form-inscricao-funcionario");
const selectServico = document.getElementById("func_servico_inscricao");
const inputZap = document.getElementById("func_zap_inscricao");
const btnEnviar = document.getElementById("btn-enviar-inscricao");
const msgInscricao = document.getElementById("msg-inscricao-funcionario");

const areaQrEl = document.getElementById("area-qrcode-funcionario");
const qrcodeCanvasEl = document.getElementById("qrcode-canvas");
const resumoQrEl = document.getElementById("resumo-qr-funcionario");

let dadosEmpresaAtual = null;
let dadosVisitaAtual = null;
let limiteVagasAtual = 5;

inputZap?.addEventListener("input", (e) => {
  let v = e.target.value.replace(/\D/g, "").slice(0, 11);
  if (v.length > 6) {
    v = v.replace(/^(\d{2})(\d{5})(\d{0,4})/, "($1) $2-$3");
  } else if (v.length > 2) {
    v = v.replace(/^(\d{2})(\d{0,5})/, "($1) $2");
  }
  e.target.value = v;
});

function formatarDataHoraBR(isoStr) {
  if (!isoStr) return "A confirmar com o RH";
  const dt = new Date(isoStr);
  if (isNaN(dt.getTime())) return "A confirmar com o RH";
  return dt.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
}

async function carregarOpcoesServico(empresa) {
  selectServico.innerHTML = '<option value="">Selecione seu plano / serviço...</option>';

  const isEstreia =
    empresa.usou_plano_estreia === true ||
    /estreia/i.test(empresa.plano_escolhido || "");

  let { data: planos } = await supabaseClient
    .from("planos_corporativos")
    .select("*")
    .eq("ativo", true)
    .order("ordem", { ascending: true });

  if (!planos || planos.length === 0) {
    planos = [
      {
        nome: isEstreia ? "Plano Estreia" : "Plano Essencial",
        tipo: isEstreia ? "estreia" : "essencial",
        valor_corte: isEstreia ? 10 : 30,
        valor_corte_barba: isEstreia ? null : 45
      }
    ];
  }

  // Se o CNPJ já usou o plano de estreia, oculta planos do tipo "estreia"
  const planosDisponiveis = isEstreia
    ? planos.filter((p) => p.tipo !== "estreia" && !/estreia/i.test(p.nome || ""))
    : planos;

  const listaFinal = planosDisponiveis.length > 0 ? planosDisponiveis : planos;

  listaFinal.forEach((plano) => {
    const nomePlano = plano.nome || "Plano Corporativo";
    const valorCorte = Number(plano.valor_corte) || 0;
    const vCorteFmt = valorCorte.toFixed(2).replace(".", ",");
    const temCombo = plano.valor_corte_barba && Number(plano.valor_corte_barba) > 0;

    if (temCombo) {
      const optCorte = document.createElement("option");
      optCorte.value = `${nomePlano} — Corte (R$ ${vCorteFmt})`;
      optCorte.setAttribute("data-valor", String(valorCorte));
      optCorte.textContent = optCorte.value;
      selectServico.appendChild(optCorte);

      const valorCombo = Number(plano.valor_corte_barba);
      const vComboFmt = valorCombo.toFixed(2).replace(".", ",");
      const optCombo = document.createElement("option");
      optCombo.value = `${nomePlano} — Corte e Barba (R$ ${vComboFmt})`;
      optCombo.setAttribute("data-valor", String(valorCombo));
      optCombo.textContent = optCombo.value;
      selectServico.appendChild(optCombo);
    } else {
      const optUnico = document.createElement("option");
      optUnico.value = `${nomePlano} — R$ ${vCorteFmt}`;
      optUnico.setAttribute("data-valor", String(valorCorte));
      optUnico.textContent = optUnico.value;
      selectServico.appendChild(optUnico);
    }
  });
}

async function atualizarContagemVagas() {
  let query = supabaseClient
    .from("inscricoes_funcionarios")
    .select("id", { count: "exact", head: true })
    .eq("empresa_id", empresaId);

  if (visitaId) {
    query = query.eq("agendamento_id", visitaId);
  } else {
    query = query.is("agendamento_id", null);
  }

  const { count } = await query;
  const inscritos = count || 0;
  const restantes = Math.max(0, limiteVagasAtual - inscritos);
  const pct = Math.min(100, Math.round((inscritos / limiteVagasAtual) * 100));

  contadorVagasEl.textContent = `${inscritos} / ${limiteVagasAtual} vagas`;
  barraProgressoEl.style.width = `${pct}%`;

  if (restantes === 0) {
    textoVagasEl.textContent = "Vagas esgotadas para esta visita";
    avisoLotadoEl.classList.remove("hidden");
    formInscricao.classList.add("hidden");
  } else {
    textoVagasEl.textContent = `Restam ${restantes} de ${limiteVagasAtual} vagas disponíveis`;
    avisoLotadoEl.classList.add("hidden");
    formInscricao.classList.remove("hidden");
  }
}

function renderizarQrCodeInscricao(inscricaoCriada) {
  if (!areaQrEl || !qrcodeCanvasEl) return;

  const baseUrl = window.location.href.substring(0, window.location.href.lastIndexOf("/") + 1);
  const urlCheckin = `${baseUrl}checkin.html?inscricao=${encodeURIComponent(inscricaoCriada.id)}`;

  qrcodeCanvasEl.innerHTML = "";
  if (typeof QRCode !== "undefined") {
    new QRCode(qrcodeCanvasEl, {
      text: urlCheckin,
      width: 210,
      height: 210,
      correctLevel: QRCode.CorrectLevel.M
    });
  }

  const valorFmt = (Number(inscricaoCriada.valor_servico) || 0).toFixed(2).replace(".", ",");
  resumoQrEl.innerHTML = `
    <strong>Funcionário:</strong> ${inscricaoCriada.nome_funcionario}<br>
    <strong>Empresa:</strong> ${dadosEmpresaAtual?.nome_empresa || ""}<br>
    <strong>Plano / Serviço:</strong> ${inscricaoCriada.servico_escolhido} (R$ ${valorFmt})
  `;
  areaQrEl.classList.remove("hidden");
}

async function inicializarPaginaEquipe() {
  if (!empresaId) {
    loadingEl.classList.add("hidden");
    erroLinkEl.textContent = "Link inválido ou incompleto. Solicite o link correto ao responsável da sua empresa.";
    erroLinkEl.classList.remove("hidden");
    return;
  }

  const { data: empresa, error: errEmp } = await supabaseClient
    .from("empresas_parceiras")
    .select("*")
    .eq("id", empresaId)
    .single();

  if (errEmp || !empresa) {
    loadingEl.classList.add("hidden");
    erroLinkEl.textContent = "Empresa não encontrada. Verifique o link enviado pelo responsável.";
    erroLinkEl.classList.remove("hidden");
    return;
  }

  dadosEmpresaAtual = empresa;
  limiteVagasAtual = empresa.qtd_funcionarios || 5;
  let dataHorarioRef = empresa.data_horario_preferencial;

  if (visitaId) {
    const { data: visita } = await supabaseClient
      .from("agendamentos_corporativos")
      .select("*")
      .eq("id", visitaId)
      .single();

    if (visita) {
      dadosVisitaAtual = visita;
      limiteVagasAtual = visita.qtd_funcionarios || limiteVagasAtual;
      dataHorarioRef = visita.data_horario || dataHorarioRef;
    }
  }

  tituloEmpresaEl.textContent = empresa.nome_empresa;
  badgePlanoEl.textContent = empresa.usou_plano_estreia ? "PLANO ESTREIA" : "PLANO CORPORATIVO";
  infoDataLocalEl.innerHTML = `
    📅 <strong>Data e Horário:</strong> ${formatarDataHoraBR(dataHorarioRef)}<br>
    📍 <strong>Local:</strong> ${empresa.endereco}
  `;

  await carregarOpcoesServico(empresa);
  await atualizarContagemVagas();

  loadingEl.classList.add("hidden");
  conteudoEl.classList.remove("hidden");
}

formInscricao?.addEventListener("submit", async (e) => {
  e.preventDefault();
  msgInscricao.classList.add("hidden");

  const nome = document.getElementById("func_nome_inscricao").value.trim();
  const whatsappLimpo = inputZap.value.replace(/\D/g, "");
  const opt = selectServico.options[selectServico.selectedIndex];
  const servico = opt?.value || "";
  const valor = parseFloat(opt?.getAttribute("data-valor")) || 0;

  if (nome.length < 3 || whatsappLimpo.length < 10 || !servico) {
    msgInscricao.textContent = "Preencha seu nome completo, WhatsApp com DDD e escolha um plano/serviço.";
    msgInscricao.className = "feedback-msg error";
    msgInscricao.classList.remove("hidden");
    return;
  }

  btnEnviar.disabled = true;
  btnEnviar.textContent = "Confirmando vaga e gerando QR Code...";

  const { data: inscricaoId, error } = await supabaseClient
  .rpc("cadastrar_funcionario_corporativo", {
    p_empresa_id: empresaId,
    p_agendamento_id: visitaId || null,
    p_nome: nome,
    p_whatsapp: whatsappLimpo,
    p_servico: servico,
    p_valor: valor
  });

const inscricaoCriada = inscricaoId
  ? {
      id: inscricaoId,
      nome_funcionario: nome,
      servico_escolhido: servico,
      valor_servico: valor
    }
  : null;

  btnEnviar.disabled = false;
  btnEnviar.textContent = "Confirmar Minha Vaga e Gerar QR Code";

  if (error || !inscricaoCriada) {
    console.error("Erro na inscrição:", error);
    msgInscricao.textContent = error?.message?.includes("idx_inscricao_unica_celular")
      ? "Este número de WhatsApp já está inscrito nesta visita."
      : "Não foi possível registrar sua vaga. Tente novamente.";
    msgInscricao.className = "feedback-msg error";
    msgInscricao.classList.remove("hidden");
    return;
  }

  formInscricao.reset();
  await atualizarContagemVagas();

  msgInscricao.innerHTML = `
    <strong>Vaga confirmada com sucesso, ${nome}!</strong><br>
    Plano / Serviço escolhido: <strong>${servico}</strong>.
  `;
  msgInscricao.className = "feedback-msg success";
  msgInscricao.classList.remove("hidden");

  renderizarQrCodeInscricao(inscricaoCriada);
});

inicializarPaginaEquipe();