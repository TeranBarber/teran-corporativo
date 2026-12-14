
let dadosAgendamentoValidado = null;

// Máscara de CNPJ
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

// Calendário Flatpickr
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

// Carregar horários disponíveis
async function carregarHorariosDisponiveis() {
  const selectHora = document.getElementById("hora_agendamento");
  const selectEmpHora = document.getElementById("emp_hora_agendamento");

  if (!selectHora && !selectEmpHora) return;

  const { data, error } = await supabaseClient
    .from("config_horarios")
    .select("*")
    .eq("id", 1)
    .single();

  if (error) {
    console.error("Erro ao carregar horários:", error);
  }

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

// Elementos do formulário
const btnVerificarPreco = document.getElementById("btn-verificar-preco");
const btnConfirmarAgendamento = document.getElementById("btn-confirmar-agendamento");
const boxPreco = document.getElementById("box-preco");
const msgAgendamento = document.getElementById("msg-agendamento");

// Mensagem de erro
function mostrarErroAgendamento(mensagem) {
  if (!msgAgendamento) return;

  msgAgendamento.textContent = mensagem;
  msgAgendamento.className = "feedback-msg error";
  msgAgendamento.classList.remove("hidden");
}

// Mensagem de sucesso
function mostrarSucessoAgendamento(html) {
  if (!msgAgendamento) return;

  msgAgendamento.innerHTML = html;
  msgAgendamento.className = "feedback-msg success";
  msgAgendamento.classList.remove("hidden");
}

// Validar CNPJ e dados da empresa
btnVerificarPreco?.addEventListener("click", async () => {
  msgAgendamento?.classList.add("hidden");
  boxPreco?.classList.add("hidden");
  btnConfirmarAgendamento?.classList.add("hidden");

  dadosAgendamentoValidado = null;

  const cnpj = document.getElementById("ag_cnpj")?.value.trim() || "";
  const cnpjLimpo = cnpj.replace(/\D/g, "");

  const minFunc = CONFIG_BARBEARIA?.minimoFuncionarios || 5;

  const qtd = parseInt(
    document.getElementById("ag_qtd_funcionarios")?.value,
    10
  ) || 0;

  const responsavel =
    document.getElementById("ag_responsavel")?.value.trim() || "";

  const whatsapp = (
    document.getElementById("func_whatsapp")?.value || ""
  ).replace(/\D/g, "");

  if (
    cnpjLimpo.length !== 14 ||
    !responsavel ||
    !whatsapp ||
    qtd < minFunc
  ) {
    mostrarErroAgendamento(
      `Preencha um CNPJ válido, o nome do responsável, WhatsApp e mínimo de ${minFunc} atendimentos.`
    );
    return;
  }

  btnVerificarPreco.disabled = true;
  btnVerificarPreco.textContent = "Validando CNPJ...";

  try {
    let { data: empresa, error: errEmp } = await supabaseClient
      .from("empresas_parceiras")
      .select(`
        id,
        nome_empresa,
        endereco,
        cnpj,
        status,
        usou_plano_estreia,
        plano_escolhido
      `)
      .eq("cnpj", cnpjLimpo)
      .maybeSingle();

    let empresaInfo = empresa;

    // Fallback para CNPJ salvo formatado
    if (!empresaInfo && !errEmp) {
      const resultado = await supabaseClient
        .from("empresas_parceiras")
        .select(`
          id,
          nome_empresa,
          endereco,
          cnpj,
          status,
          usou_plano_estreia,
          plano_escolhido
        `)
        .eq("cnpj", cnpj)
        .maybeSingle();

      empresaInfo = resultado.data;
      errEmp = resultado.error;
    }

    if (errEmp) {
      console.error("Erro ao consultar empresa:", errEmp);
      mostrarErroAgendamento(
        "Não foi possível consultar o cadastro da empresa. Tente novamente."
      );
      return;
    }

    if (!empresaInfo) {
      mostrarErroAgendamento(
        "CNPJ não encontrado no cadastro corporativo. Faça o cadastro da empresa primeiro."
      );
      return;
    }

    if (empresaInfo.status && empresaInfo.status !== "ativa") {
      mostrarErroAgendamento(
        "Esta empresa ainda não está ativa no painel. Aguarde a aprovação ou fale conosco no WhatsApp."
      );
      return;
    }

    const planoDescricao = "Escolhido por cada funcionário";

    dadosAgendamentoValidado = {
      empresa_id: empresaInfo.id,
      nome_empresa: empresaInfo.nome_empresa,
      endereco: empresaInfo.endereco || "Endereço a confirmar",
      cnpj: cnpj,
      qtd_funcionarios: qtd,
      responsavel: responsavel,
      whatsapp: whatsapp,
      plano: planoDescricao
    };

    const badgeRegra = document.getElementById("badge-regra");
    const valorCalculadoEl = document.getElementById("valor-calculado");
    const detalheEmpresaEl = document.getElementById("detalhe-empresa");

    if (badgeRegra) {
      badgeRegra.textContent =
        "Plano escolhido por cada funcionário";

      badgeRegra.style.background = "#059669";
    }

    if (valorCalculadoEl) {
      valorCalculadoEl.textContent = `${qtd} vagas previstas`;
    }

    if (detalheEmpresaEl) {
      detalheEmpresaEl.innerHTML = `
        Empresa: <strong>${empresaInfo.nome_empresa}</strong>
        • Cada colaborador escolhe o plano/serviço no link da equipe
        <br>
        📍 Local: ${empresaInfo.endereco || "Endereço a confirmar"}
      `;
    }

    boxPreco?.classList.remove("hidden");
    btnConfirmarAgendamento?.classList.remove("hidden");

  } catch (erro) {
    console.error("Erro na validação:", erro);

    mostrarErroAgendamento(
      "Ocorreu um erro ao validar a empresa. Tente novamente."
    );

  } finally {
    btnVerificarPreco.disabled = false;
    btnVerificarPreco.textContent = "Verificar Data do Pacote";
  }
});

// Confirmar agendamento pelo Supabase
document.getElementById("form-agendamento")?.addEventListener(
  "submit",
  async (e) => {
    e.preventDefault();

    if (!dadosAgendamentoValidado) {
      alert("Clique em 'Verificar Data do Pacote' antes de confirmar.");
      return;
    }

    const dataStr =
      document.getElementById("data_agendamento")?.value || "";

    const horaStr =
      document.getElementById("hora_agendamento")?.value || "";

    if (!dataStr || !horaStr) {
      alert("Selecione a data e o horário da visita.");
      return;
    }

    const dataHorarioISO = `${dataStr}T${horaStr}:00-03:00`;

    btnConfirmarAgendamento.disabled = true;
    btnConfirmarAgendamento.textContent = "Registrando visita...";

    try {
      // Chama a função segura do Supabase.
      // Ela abre ou recupera o ciclo e registra o agendamento.
      const { data: resultado, error } = await supabaseClient.rpc(
        "registrar_agendamento_corporativo",
        {
          p_empresa_id: dadosAgendamentoValidado.empresa_id,
          p_responsavel: dadosAgendamentoValidado.responsavel,
          p_whatsapp: dadosAgendamentoValidado.whatsapp,
          p_qtd_funcionarios: dadosAgendamentoValidado.qtd_funcionarios,
          p_data_horario: dataHorarioISO
        }
      );

      if (error) {
        console.error("Erro ao registrar agendamento:", error);
        throw new Error(error.message || "Não foi possível registrar.");
      }

      if (!resultado || !resultado.sucesso || !resultado.agendamento_id) {
        throw new Error(
          "O Supabase não confirmou o registro do agendamento."
        );
      }

      const numeroVisita = resultado.numero_visita;
      const limiteVisitas = resultado.limite_visitas;
      const agendamentoId = resultado.agendamento_id;

      const [ano, mes, dia] = dataStr.split("-");

      // Mensagem para a barbearia
      const textoZap = encodeURIComponent(
        `Olá! Gostaria de confirmar a *Data ${numeroVisita}/${limiteVisitas}* do Pacote Corporativo da *${dadosAgendamentoValidado.nome_empresa}* (CNPJ: ${dadosAgendamentoValidado.cnpj}):\n\n` +
        `👤 *Responsável:* ${dadosAgendamentoValidado.responsavel}\n` +
        `👥 *Vagas previstas:* ${dadosAgendamentoValidado.qtd_funcionarios}\n` +
        `✂️ *Plano / Serviço:* Escolhido por cada funcionário\n` +
        `📅 *Data/Hora:* ${dia}/${mes}/${ano} às ${horaStr}\n` +
        `📍 *Endereço:* ${dadosAgendamentoValidado.endereco}`
      );

      // Link para o WhatsApp da barbearia
      window.open(
        `https://wa.me/${CONFIG_BARBEARIA.whatsapp}?text=${textoZap}`,
        "_blank"
      );

      // Link individual da equipe
      const baseUrl = window.location.href.substring(
        0,
        window.location.href.lastIndexOf("/") + 1
      );

      const linkEquipeVisita =
        `${baseUrl}equipe.html?empresa=${dadosAgendamentoValidado.empresa_id}&visita=${agendamentoId}`;

      const textoGrupoVisita = encodeURIComponent(
        `Pessoal! Confirmamos a *Data ${numeroVisita}/${limiteVisitas}* da Teran Barbearia aqui na *${dadosAgendamentoValidado.nome_empresa}* em *${dia}/${mes}/${ano} às ${horaStr}*.\n` +
        `São *${dadosAgendamentoValidado.qtd_funcionarios} vagas*. Garanta sua vaga, escolha seu plano e gere seu QR Code pelo link:\n${linkEquipeVisita}`
      );

      const resumoPacoteMsg =
        `Data ${numeroVisita}/${limiteVisitas} agendada com sucesso! ` +
        `A visita só será contabilizada quando o atendimento for concluído pelo administrador.`;

      mostrarSucessoAgendamento(`
        <strong>${resumoPacoteMsg}</strong>

        <div style="
          margin-top: 10px;
          padding: 12px;
          background: #fdf8ec;
          border: 1px solid #e2c887;
          border-radius: 10px;
          color: #0f172a;
        ">
          <strong>
            Link para os ${dadosAgendamentoValidado.qtd_funcionarios}
            funcionários escolherem o plano e gerarem o QR Code:
          </strong>

          <input
            type="text"
            value="${linkEquipeVisita}"
            readonly
            onclick="this.select()"
            style="
              width: 100%;
              margin: 8px 0;
              padding: 8px;
              border-radius: 8px;
              border: 1px solid #cbd5e1;
              font-size: 0.82rem;
            "
          />

          <div style="display: flex; gap: 8px; flex-wrap: wrap;">
            <button
              type="button"
              onclick="navigator.clipboard.writeText('${linkEquipeVisita}').then(() => { this.textContent='Link Copiado!'; })"
              class="btn-plan"
              style="padding: 8px 12px; font-size: 0.82rem;"
            >
              Copiar Link
            </button>

            <a
              href="https://wa.me/?text=${textoGrupoVisita}"
              target="_blank"
              rel="noopener noreferrer"
              class="btn-redirect"
              style="padding: 8px 12px; font-size: 0.82rem;"
            >
              Enviar no Grupo da Equipe ↗
            </a>
          </div>
        </div>
      `);

      // Limpa os dados validados para exigir nova verificação
      dadosAgendamentoValidado = null;

      boxPreco?.classList.add("hidden");
      btnConfirmarAgendamento?.classList.add("hidden");

    } catch (erro) {
      console.error("Erro ao confirmar agendamento:", erro);

      mostrarErroAgendamento(
        "Erro ao registrar agendamento: " +
        (erro.message || "Tente novamente.")
      );

    } finally {
      btnConfirmarAgendamento.disabled = false;
      btnConfirmarAgendamento.textContent = "Confirmar Data no WhatsApp";
    }
  }
);
