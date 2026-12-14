let dadosAgendamentoValidado = null;

// Máscara de CNPJ na aba de agendamento
const inputAgCnpj = document.getElementById("ag_cnpj");
if (inputAgCnpj) {
  inputAgCnpj.addEventListener("input", (e) => {
    let v = e.target.value.replace(/\D/g, "").slice(0, 14);
    v = v.replace(/^(\d{2})(\d)/, "$1.$2");
    v = v.replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3");
    v = v.replace(/\.(\d{3})(\d)/, ".$1/$2");
    v = v.replace(/(\d{4})(\d)/, "$1-$2");
    e.target.value = v;
  });
}

// Calendário Flatpickr em Português (dd/mm/aaaa) para Agendamento e Cadastro da Empresa
if (typeof flatpickr !== "undefined") {
  flatpickr("#data_agendamento, #emp_data_agendamento", {
    locale: "pt",
    dateFormat: "Y-m-d",
    altInput: true,
    altFormat: "d/m/Y",
    minDate: "today",
    disableMobile: true
  });
}

// Carrega horários dinâmicos (de 1 em 1 hora) nos dois selects
async function carregarHorariosDisponiveis() {
  const selectHora = document.getElementById("hora_agendamento");
  const selectEmpHora = document.getElementById("emp_hora_agendamento");
  if (!selectHora && !selectEmpHora) return;

  const { data } = await supabaseClient
    .from("config_horarios")
    .select("*")
    .eq("id", 1)
    .single();

  const inicio = data ? data.hora_abertura : 9;
  const fim = data ? data.hora_fechamento : 19;

  [selectHora, selectEmpHora].forEach((sel) => {
    if (!sel) return;
    sel.innerHTML = '<option value="">Selecione...</option>';
    for (let h = inicio; h <= fim; h++) {
      const horaFmt = `${String(h).padStart(2, "0")}:00`;
      const opt = document.createElement("option");
      opt.value = horaFmt;
      opt.textContent = horaFmt;
      sel.appendChild(opt);
    }
  });
}

carregarHorariosDisponiveis();

// Atualiza estimativa em tempo real na caixa dourada da aba de agendamento
function atualizarResumoAgendamento() {
  const selectAg = document.getElementById("ag_plano");
  const qtdInput = document.getElementById("ag_qtd_funcionarios");
  const resumoEl = document.getElementById("resumo-agendamento");
  if (!selectAg || !qtdInput || !resumoEl || selectAg.options.length === 0) return;

  const opt = selectAg.options[selectAg.selectedIndex];
  const unit = parseFloat(opt.getAttribute("data-unit"));
  if (!opt.value || isNaN(unit)) {
    resumoEl.innerHTML = `<span style="color: var(--text-muted);">Calculando estimativa da visita...</span>`;
    return;
  }

  const label = opt.textContent || "Plano";
  const tipo = opt.getAttribute("data-tipo");
  const minFunc = CONFIG_BARBEARIA?.minimoFuncionarios || 5;
  const qtd = Math.max(minFunc, parseInt(qtdInput.value, 10) || minFunc);
  const total = (unit * qtd).toFixed(2).replace(".", ",");
  const unitFormatado = unit.toFixed(2).replace(".", ",");
  const obs = tipo === "estreia"
    ? "Chance única: 1 uso por CNPJ."
    : `Calculado para ${qtd} atendimentos na data.`;

  resumoEl.innerHTML = `
    <strong style="color: var(--gold);">${label.split("—")[0].trim()}:</strong> R$ ${total} (${qtd} × R$ ${unitFormatado}/atendimento)<br>
    <span style="color: var(--text-muted);">${obs}</span>
  `;
}

document.getElementById("ag_plano")?.addEventListener("change", atualizarResumoAgendamento);
document.getElementById("ag_qtd_funcionarios")?.addEventListener("input", atualizarResumoAgendamento);
atualizarResumoAgendamento();

// Validar CNPJ e calcular estimativa da data no pacote
const btnVerificarPreco = document.getElementById("btn-verificar-preco");
const btnConfirmarAgendamento = document.getElementById("btn-confirmar-agendamento");
const boxPreco = document.getElementById("box-preco");
const msgAgendamento = document.getElementById("msg-agendamento");

btnVerificarPreco.addEventListener("click", async () => {
  msgAgendamento.classList.add("hidden");
  boxPreco.classList.add("hidden");
  btnConfirmarAgendamento.classList.add("hidden");

  const cnpj = document.getElementById("ag_cnpj").value.trim();
  const cnpjLimpo = cnpj.replace(/\D/g, "");
  const qtd = parseInt(document.getElementById("ag_qtd_funcionarios").value, 10) || 0;
  const responsavel = document.getElementById("ag_responsavel").value.trim();
  const whatsapp = document.getElementById("func_whatsapp").value.replace(/\D/g, "");
  const selectPlano = document.getElementById("ag_plano");

  if (cnpjLimpo.length !== 14 || !responsavel || !whatsapp || qtd < 5) {
    msgAgendamento.textContent = "Preencha um CNPJ válido, o nome do responsável, WhatsApp e mínimo de 5 atendimentos.";
    msgAgendamento.className = "feedback-msg error";
    msgAgendamento.classList.remove("hidden");
    return;
  }

  btnVerificarPreco.disabled = true;
  btnVerificarPreco.textContent = "Validando CNPJ...";

  const { data: empresa, error: errEmp } = await supabaseClient
    .from("empresas_parceiras")
    .select("id, nome_empresa, endereco, cnpj, status, usou_plano_estreia, visitas_realizadas, datas_agendadas_limite, pacote_encerrado")
    .eq("cnpj", cnpjLimpo)
    .maybeSingle();

  let empresaInfo = empresa;

  // Fallback caso o CNPJ esteja salvo formatado (XX.XXX.XXX/XXXX-XX) no banco
  if (!empresaInfo && !errEmp) {
    const { data: empresaFmt } = await supabaseClient
      .from("empresas_parceiras")
      .select("id, nome_empresa, endereco, cnpj, status, usou_plano_estreia, visitas_realizadas, datas_agendadas_limite, pacote_encerrado")
      .eq("cnpj", cnpj)
      .maybeSingle();
    empresaInfo = empresaFmt;
  }

  if (errEmp || !empresaInfo) {
    btnVerificarPreco.disabled = false;
    btnVerificarPreco.textContent = "Agendar Serviço";
    msgAgendamento.textContent = "CNPJ não encontrado no cadastro corporativo. Faça o cadastro da empresa primeiro.";
    msgAgendamento.className = "feedback-msg error";
    msgAgendamento.classList.remove("hidden");
    return;
  }

  if (empresaInfo.status && empresaInfo.status !== "ativa") {
    btnVerificarPreco.disabled = false;
    btnVerificarPreco.textContent = "Agendar Serviço";
    msgAgendamento.textContent = "Esta empresa ainda não está ativa no painel. Aguarde a aprovação ou fale conosco no WhatsApp.";
    msgAgendamento.className = "feedback-msg error";
    msgAgendamento.classList.remove("hidden");
    return;
  }

  const opt = selectPlano.options[selectPlano.selectedIndex];
  const tipoPlanoAg = (opt.getAttribute("data-tipo") || "").toLowerCase();
  const isEstreiaSelecionado = tipoPlanoAg === "estreia" || /estreia/i.test(opt.value || "");

  if (isEstreiaSelecionado) {
    let jaUsouEstreia = Boolean(empresaInfo.usou_plano_estreia);

    if (!jaUsouEstreia) {
      const { data: usoEstreia } = await supabaseClient.rpc("verificar_uso_plano_estreia", {
        p_cnpj: cnpjLimpo
      });
      jaUsouEstreia = Boolean(usoEstreia?.ja_usou_estreia);
    }

    if (jaUsouEstreia) {
      btnVerificarPreco.disabled = false;
      btnVerificarPreco.textContent = "Agendar Serviço";
      msgAgendamento.textContent = "O Plano Estreia já foi utilizado para este CNPJ (promoção válida apenas uma vez). Escolha o Plano Essencial ou outro plano disponível para continuar agendando.";
      msgAgendamento.className = "feedback-msg error";
      msgAgendamento.classList.remove("hidden");
      return;
    }
  }

  btnVerificarPreco.disabled = false;
  btnVerificarPreco.textContent = "Agendar Serviço";
  atualizarResumoAgendamento();

  const limiteVisitas = empresaInfo.datas_agendadas_limite || 3;
  const cicloAnteriorEncerrado =
    Boolean(empresaInfo.pacote_encerrado) || (empresaInfo.visitas_realizadas || 0) >= limiteVisitas;

  // Se o ciclo anterior foi encerrado e agora está agendando outro plano, recomeça a contagem em 1
  const visitaAtual = cicloAnteriorEncerrado ? 1 : (empresaInfo.visitas_realizadas || 0) + 1;

  const valorUnitario = parseFloat(opt.getAttribute("data-unit")) || 30;
  const valorEstimadoData = valorUnitario * qtd;
  const valorOriginalData = valorUnitario * qtd;

  dadosAgendamentoValidado = {
    empresa_id: empresaInfo.id,
    nome_empresa: empresaInfo.nome_empresa,
    endereco: empresaInfo.endereco || "Endereço a confirmar",
    cnpj: cnpj,
    qtd_funcionarios: qtd,
    responsavel: responsavel,
    whatsapp: whatsapp,
    plano: opt.value,
    is_estreia: isEstreiaSelecionado,
    valor_unitario: valorUnitario,
    valor_original: valorOriginalData,
    valor_final: valorEstimadoData,
    numero_visita: visitaAtual,
    limite_visitas: limiteVisitas
  };

  const badgeRegra = document.getElementById("badge-regra");
  const valorCalculadoEl = document.getElementById("valor-calculado");
  const detalheEmpresaEl = document.getElementById("detalhe-empresa");

  badgeRegra.textContent = `Data ${visitaAtual} de ${limiteVisitas} • Pagamento ao Final do Pacote`;
  badgeRegra.style.background = "#059669";

  valorCalculadoEl.textContent = `R$ ${valorEstimadoData.toFixed(2).replace(".", ",")}`;
  detalheEmpresaEl.innerHTML = `Empresa: <strong>${empresaInfo.nome_empresa}</strong> (${qtd} × R$ ${valorUnitario.toFixed(2).replace(".", ",")}) • Fechamento ao final das ${limiteVisitas} datas<br>📍 Local: ${empresaInfo.endereco || "Endereço a confirmar"}`;

  boxPreco.classList.remove("hidden");
  btnConfirmarAgendamento.classList.remove("hidden");
});

// Salvar agendamento no Supabase, atualizar contagem das 3 datas e abrir WhatsApp
document.getElementById("form-agendamento").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!dadosAgendamentoValidado) {
    alert("Clique em 'Agendar Serviço' antes de confirmar.");
    return;
  }

  const dataStr = document.getElementById("data_agendamento").value;
  const horaStr = document.getElementById("hora_agendamento").value;

  if (!dataStr || !horaStr) {
    alert("Selecione a data e o horário da visita.");
    return;
  }

  const dataHorarioISO = `${dataStr}T${horaStr}:00-03:00`;

  btnConfirmarAgendamento.disabled = true;
  btnConfirmarAgendamento.textContent = "Registrando visita...";

  
const valorFinalSeguro = Number.isFinite(Number(dadosAgendamentoValidado.valor_final))
  ? Number(dadosAgendamentoValidado.valor_final)
  : 0;

const valorOriginalSeguro = Number.isFinite(Number(dadosAgendamentoValidado.valor_original))
  ? Number(dadosAgendamentoValidado.valor_original)
  : valorFinalSeguro;

const { data: agendamentoCriado, error } = await supabaseClient
  .from("agendamentos_corporativos")
  .insert([
    {
      empresa_id: dadosAgendamentoValidado.empresa_id,
      funcionario_nome: dadosAgendamentoValidado.responsavel,
      funcionario_whatsapp: dadosAgendamentoValidado.whatsapp,
      servico: dadosAgendamentoValidado.plano,
      qtd_funcionarios: dadosAgendamentoValidado.qtd_funcionarios,
      plano_selecionado: dadosAgendamentoValidado.plano,
      data_horario: dataHorarioISO,
      regra_aplicada: "fidelizacao_3_datas",
      numero_visita: dadosAgendamentoValidado.numero_visita,
      valor_original: valorOriginalSeguro,
      valor_final: valorFinalSeguro
    }
  ])
  .select()
  .single();


  if (error || !agendamentoCriado) {
    btnConfirmarAgendamento.disabled = false;
    btnConfirmarAgendamento.textContent = "Confirmar Data no WhatsApp";
    console.error("Erro ao agendar:", error);
    msgAgendamento.textContent = "Erro ao registrar agendamento: " + (error?.message || "Tente novamente.");
    msgAgendamento.className = "feedback-msg error";
    msgAgendamento.classList.remove("hidden");
    return;
  }

  const novaContagem = dadosAgendamentoValidado.numero_visita;
  const encerrado = novaContagem >= dadosAgendamentoValidado.limite_visitas;

  const updateEmpresaPayload = {
    visitas_realizadas: novaContagem,
    pacote_encerrado: encerrado
  };

  if (dadosAgendamentoValidado.is_estreia) {
    updateEmpresaPayload.usou_plano_estreia = true;
    updateEmpresaPayload.data_uso_estreia = new Date().toISOString();
  }

  await supabaseClient
    .from("empresas_parceiras")
    .update(updateEmpresaPayload)
    .eq("id", dadosAgendamentoValidado.empresa_id);

  btnConfirmarAgendamento.disabled = false;
  btnConfirmarAgendamento.textContent = "Confirmar Data no WhatsApp";

  const [ano, mes, dia] = dataStr.split("-");
  const textoZap = encodeURIComponent(
    `Olá! Gostaria de confirmar a *Data ${novaContagem}/${dadosAgendamentoValidado.limite_visitas}* do Pacote de Fidelização da *${dadosAgendamentoValidado.nome_empresa}* (CNPJ: ${dadosAgendamentoValidado.cnpj}):\n\n` +
    `👤 *Responsável:* ${dadosAgendamentoValidado.responsavel}\n` +
    `👥 *Atendimentos previstos:* ${dadosAgendamentoValidado.qtd_funcionarios}\n` +
    `✂️ *Plano / Modalidade:* ${dadosAgendamentoValidado.plano}\n` +
    `📅 *Data/Hora:* ${dia}/${mes}/${ano} às ${horaStr}\n` +
    `📍 *Endereço:* ${dadosAgendamentoValidado.endereco}\n` +
    `💰 *Estimativa da data:* R$ ${dadosAgendamentoValidado.valor_final.toFixed(2).replace(".", ",")} (pagamento ao final do pacote)`
  );

  window.open(`https://wa.me/${CONFIG_BARBEARIA.whatsapp}?text=${textoZap}`, "_blank");

  const baseUrl = window.location.href.substring(0, window.location.href.lastIndexOf("/") + 1);
  const linkEquipeVisita = `${baseUrl}equipe.html?empresa=${dadosAgendamentoValidado.empresa_id}&visita=${agendamentoCriado.id}`;
  const textoGrupoVisita = encodeURIComponent(
    `Pessoal! Confirmamos a *Data ${novaContagem}/${dadosAgendamentoValidado.limite_visitas}* da Teran Barbearia aqui na *${dadosAgendamentoValidado.nome_empresa}* em *${dia}/${mes}/${ano} às ${horaStr}*.\n` +
    `São *${dadosAgendamentoValidado.qtd_funcionarios} vagas*. Garanta sua vaga e escolha o serviço pelo link:\n${linkEquipeVisita}`
  );

  const resumoPacoteMsg = encerrado
    ? "3ª e última data do Pacote de Fidelização registrada! O pacote será encerrado após a visita para fechamento total."
    : `Data ${novaContagem}/${dadosAgendamentoValidado.limite_visitas} registrada com sucesso! Conclua o envio no WhatsApp.`;

  msgAgendamento.innerHTML = `
    <strong>${resumoPacoteMsg}</strong><br>
    <div style="margin-top: 10px; padding: 12px; background: #fdf8ec; border: 1px solid #e2c887; border-radius: 10px; color: #0f172a;">
      <strong>Link para os ${dadosAgendamentoValidado.qtd_funcionarios} funcionários escolherem o serviço:</strong><br>
      <input type="text" value="${linkEquipeVisita}" readonly onclick="this.select()" style="width: 100%; margin: 8px 0; padding: 8px; border-radius: 8px; border: 1px solid #cbd5e1; font-size: 0.82rem;" />
      <div style="display: flex; gap: 8px; flex-wrap: wrap;">
        <button type="button" onclick="navigator.clipboard.writeText('${linkEquipeVisita}'); this.textContent='Link Copiado!';" class="btn-plan" style="padding: 8px 12px; font-size: 0.82rem;">Copiar Link</button>
        <a href="https://wa.me/?text=${textoGrupoVisita}" target="_blank" class="btn-redirect" style="padding: 8px 12px; font-size: 0.82rem;">Enviar no Grupo da Equipe ↗</a>
      </div>
    </div>
  `;
  msgAgendamento.className = "feedback-msg success";
  msgAgendamento.classList.remove("hidden");
  dadosAgendamentoValidado = null;
  boxPreco.classList.add("hidden");
  btnConfirmarAgendamento.classList.add("hidden");
  atualizarResumoAgendamento();
});