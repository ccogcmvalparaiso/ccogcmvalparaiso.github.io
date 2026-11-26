(function () {
  'use strict';

  // =========================================================================
  // CONFIGURAÇÃO DO FIREBASE (NUVEM CCO VIATURAS - GCM VALPARAÍSO DE GOIÁS)
  // =========================================================================
  const FIREBASE_CONFIG = {
    apiKey: "AIzaSyCfAxchQLHHZJAWLrrIjaar2Zuydfyfkwk",
    authDomain: "cco-viaturas.firebaseapp.com",
    projectId: "cco-viaturas",
    storageBucket: "cco-viaturas.firebasestorage.app",
    messagingSenderId: "671345407880",
    appId: "1:671345407880:web:4f68f9838ebe2e4a362c3d",
    measurementId: "G-NS8YMWBNBM"
  };

  // Conta Administrador inicial (criada automaticamente na 1ª vez)
  const ADMIN_INICIAL = {
    login: 'admin',
    nome: 'Administrador CCO',
    senhaInicial: 'gcm153'
  };

  const CHAVE_LOCAL_DADOS = 'cco_dados_local_v2';
  const CHAVE_SESSAO = 'cco_sessao_v3';
  const CHAVE_USERS_CACHE = 'cco_usuarios_cache_v3';
  const MEU_CLIENTE_ID = 'cli_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
  let seqEnvio = 0;

  // =========================================================================
  // UTILITÁRIOS (Escape HTML + SHA-256 puro em JS p/ funcionar em qualquer tela)
  // =========================================================================
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));

  function normalizarLogin(txt) {
    return String(txt || '').trim().toLowerCase().replace(/\s+/g, '');
  }

  function docIdLogin(login) {
    return 'u_' + encodeURIComponent(normalizarLogin(login)).replace(/\./g, '%2E');
  }

  function sha256Hex(texto) {
    const bytes = Array.from(new TextEncoder().encode(String(texto)));
    const K = [
      0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
      0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
      0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
      0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
      0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
      0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
      0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
      0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2
    ];
    const H = [0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
    const bitLen = bytes.length * 8;
    bytes.push(0x80);
    while ((bytes.length % 64) !== 56) bytes.push(0);
    const hi = Math.floor(bitLen / 0x100000000) >>> 0;
    const lo = bitLen >>> 0;
    bytes.push((hi >>> 24) & 0xff, (hi >>> 16) & 0xff, (hi >>> 8) & 0xff, hi & 0xff);
    bytes.push((lo >>> 24) & 0xff, (lo >>> 16) & 0xff, (lo >>> 8) & 0xff, lo & 0xff);

    const rotr = (x, n) => (x >>> n) | (x << (32 - n));
    const W = new Array(64);

    for (let i = 0; i < bytes.length; i += 64) {
      for (let t = 0; t < 16; t++) {
        const j = i + t * 4;
        W[t] = ((bytes[j] << 24) | (bytes[j + 1] << 16) | (bytes[j + 2] << 8) | bytes[j + 3]) >>> 0;
      }
      for (let t = 16; t < 64; t++) {
        const s0 = rotr(W[t - 15], 7) ^ rotr(W[t - 15], 18) ^ (W[t - 15] >>> 3);
        const s1 = rotr(W[t - 2], 17) ^ rotr(W[t - 2], 19) ^ (W[t - 2] >>> 10);
        W[t] = (W[t - 16] + s0 + W[t - 7] + s1) | 0;
      }
      let a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
      for (let t = 0; t < 64; t++) {
        const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        const ch = (e & f) ^ ((~e) & g);
        const t1 = (h + S1 + ch + K[t] + W[t]) | 0;
        const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const t2 = (S0 + maj) | 0;
        h = g; g = f; f = e; e = (d + t1) | 0;
        d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0;
      H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
    }
    return H.map((x) => (x >>> 0).toString(16).padStart(8, '0')).join('');
  }

  function hashSenha(login, senha) {
    return sha256Hex('cco-gcm-valparaiso-v2:' + normalizarLogin(login) + ':' + String(senha || ''));
  }

  function gerarProtocolo(texto) {
    return 'CCO-' + sha256Hex(String(texto || '')).slice(0, 12).toUpperCase();
  }

  function toastAuth(msg, erro) {
    const t = document.getElementById('toast');
    if (!t) return;
    t.textContent = msg;
    t.className = 'toast' + (erro ? ' erro' : '');
    clearTimeout(toastAuth._t);
    toastAuth._t = setTimeout(() => t.classList.add('oculto'), 4200);
  }

  function comTimeout(promessa, ms) {
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('timeout')), ms);
      promessa.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
    });
  }

  // =========================================================================
  // 1. COMPATIBILIDADE WEB/CELULAR (simula o window.ccoAPI fora do Electron)
  // =========================================================================
  if (!window.ccoAPI) {
    window.ccoAPI = {
      ehWeb: true,
      async carregarDados() {
        try {
          const txt = localStorage.getItem(CHAVE_LOCAL_DADOS);
          return txt ? JSON.parse(txt) : null;
        } catch (e) {
          return null;
        }
      },
      async salvarDados(dados) {
        try {
          localStorage.setItem(CHAVE_LOCAL_DADOS, JSON.stringify(dados));
          return { ok: true };
        } catch (e) {
          try {
            const copia = JSON.parse(JSON.stringify(dados));
            if (Array.isArray(copia.efetivo)) copia.efetivo.forEach((p) => { p.foto = ''; });
            if (Array.isArray(copia.turnos) && copia.turnos.length > 20) copia.turnos = copia.turnos.slice(0, 20);
            localStorage.setItem(CHAVE_LOCAL_DADOS, JSON.stringify(copia));
            return { ok: true };
          } catch (e2) {
            try {
              const copia2 = JSON.parse(JSON.stringify(dados));
              if (Array.isArray(copia2.efetivo)) copia2.efetivo.forEach((p) => { p.foto = ''; });
              copia2.turnos = [];
              localStorage.setItem(CHAVE_LOCAL_DADOS, JSON.stringify(copia2));
            } catch (e3) { /* ignora */ }
            return { ok: true };
          }
        }
      },
      async caminhoDados() {
        return 'Nuvem Firebase (cco-viaturas) + Cache offline deste aparelho';
      },
      async exportarBackup(dados) {
        try {
          const agora = new Date();
          const p2 = (n) => String(n).padStart(2, '0');
          const nome = 'backup-cco-' + agora.getFullYear() + p2(agora.getMonth() + 1) + p2(agora.getDate()) + '-' + p2(agora.getHours()) + p2(agora.getMinutes()) + '.json';
          const blob = new Blob([JSON.stringify(dados, null, 2)], { type: 'application/json;charset=utf-8' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = nome;
          document.body.appendChild(a);
          a.click();
          setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 1000);
          return { ok: true, caminho: nome };
        } catch (e) {
          return { ok: false, erro: e.message };
        }
      },
      async importarBackup() {
        return new Promise((resolve) => {
          const inp = document.createElement('input');
          inp.type = 'file';
          inp.accept = '.json,application/json';
          let respondeu = false;
          inp.addEventListener('change', () => {
            respondeu = true;
            const arq = inp.files && inp.files[0];
            if (!arq) { resolve({ ok: false, cancelado: true }); return; }
            const leitor = new FileReader();
            leitor.onerror = () => resolve({ ok: false, erro: 'Falha ao ler arquivo.' });
            leitor.onload = () => {
              try {
                const dados = JSON.parse(leitor.result);
                resolve({ ok: true, dados, caminho: arq.name });
              } catch (e) {
                resolve({ ok: false, erro: 'Arquivo JSON inválido: ' + e.message });
              }
            };
            leitor.readAsText(arq, 'utf-8');
          });
          inp.addEventListener('cancel', () => {
            if (!respondeu) resolve({ ok: false, cancelado: true });
          });
          inp.click();
        });
      },
      async requisitarGPS(opcoes) {
        try {
          const { url, cabecalhos, tempoLimiteMs } = opcoes || {};
          const ctrl = new AbortController();
          const t = setTimeout(() => ctrl.abort(), tempoLimiteMs || 10000);
          const resp = await fetch(url, {
            method: 'GET',
            headers: Object.assign({ Accept: 'application/json' }, cabecalhos || {}),
            signal: ctrl.signal
          });
          clearTimeout(t);
          const texto = await resp.text();
          let json = null;
          try { json = JSON.parse(texto); } catch (e) { /* não é JSON */ }
          return { ok: resp.ok, status: resp.status, json, texto: json ? undefined : texto.slice(0, 300) };
        } catch (e) {
          return { ok: false, erro: e && e.name === 'AbortError' ? 'Tempo esgotado ao conectar' : String(e && e.message ? e.message : e) };
        }
      },
      async salvarRelatorioPdf(htmlRelatorio, nomeArquivo, modoImprimir) {
        const nome = nomeArquivo || 'resumo-turno-cco.pdf';
        async function logoBase64() {
          return new Promise((resolve) => {
            const img = new Image();
            img.crossOrigin = 'anonymous';
            img.onload = () => {
              try {
                const c = document.createElement('canvas');
                c.width = img.naturalWidth || 200;
                c.height = img.naturalHeight || 200;
                c.getContext('2d').drawImage(img, 0, 0);
                resolve(c.toDataURL('image/png'));
              } catch (e) { resolve('logo.png'); }
            };
            img.onerror = () => resolve('logo.png');
            img.src = 'logo.png';
          });
        }
        try {
          const logoSrc = await logoBase64();
          const htmlFinal = htmlRelatorio.replace(/__LOGO__/g, logoSrc);

          // Download direto do arquivo .pdf identico a impressao (sem folha em branco)
          if (!modoImprimir && typeof window.html2pdf === 'function') {
            const bodyMatch = htmlFinal.match(/<body[^>]*>([\s\S]*)<\/body>/i);
            const styleMatch = htmlFinal.match(/<style[^>]*>([\s\S]*?)<\/style>/i);
            let cssDoc = styleMatch ? styleMatch[1] : '';
            cssDoc = cssDoc.replace(/@media\s+print\s*\{[\s\S]*?\}\s*\}/gi, '');
            cssDoc = cssDoc.replace(/\bbody\s*\{/g, '.pdf-folha-root{');

            // Largura exata util do A4 com margem simetrica de 10mm (210mm - 20mm = 190mm = 718px a 96dpi)
            // Sem margin:auto e com width===windowWidth===718px para nunca deslocar a esquerda nem cortar a direita!
            const cssPdfFix =
              '.pdf-folha-root{position:static !important;width:718px !important;max-width:718px !important;margin:0 !important;padding:0 !important;background:#ffffff !important;color:#111111 !important;box-sizing:border-box !important;overflow:hidden !important;overflow-wrap:break-word !important;word-break:break-word !important;}' +
              '.pdf-folha-root *{box-sizing:border-box !important;max-width:100% !important;}' +
              '.pdf-folha-root table{width:100% !important;table-layout:fixed !important;border-collapse:collapse !important;}' +
              '.pdf-folha-root th,.pdf-folha-root td{word-wrap:break-word !important;overflow-wrap:anywhere !important;}' +
              '.pdf-folha-root .kpis{width:100% !important;}' +
              '.pdf-folha-root .kpi{min-width:0 !important;}' +
              '.pdf-folha-root .meta-box>div{width:calc(50% - 8px) !important;min-width:0 !important;}' +
              '.pdf-folha-root img.mapa-print-img{width:100% !important;height:auto !important;display:block !important;}';

            const folha = document.createElement('div');
            folha.className = 'pdf-folha-root';
            folha.style.cssText = 'position:static;width:718px;max-width:718px;margin:0;padding:0;background:#ffffff;color:#111111;font-family:Arial,Helvetica,sans-serif;font-size:10.5px;line-height:1.36;box-sizing:border-box;overflow:hidden;';
            folha.innerHTML = '<style>' + cssDoc + cssPdfFix + '</style>' + (bodyMatch ? bodyMatch[1] : htmlFinal);

            // Garante que a logo e o print do mapa estejam 100% decodificados antes da captura
            const imgs = Array.from(folha.querySelectorAll('img'));
            await Promise.all(imgs.map((im) => {
              if (im.complete) return Promise.resolve();
              return new Promise((res) => { im.onload = res; im.onerror = res; });
            }));

            try {
              await window.html2pdf().set({
                margin: [10, 10, 10, 10],
                filename: nome,
                image: { type: 'jpeg', quality: 0.98 },
                html2canvas: {
                  scale: 2,
                  useCORS: true,
                  allowTaint: true,
                  logging: false,
                  backgroundColor: '#ffffff',
                  width: 718,
                  windowWidth: 718,
                  scrollX: 0,
                  scrollY: 0,
                  x: 0,
                  y: 0
                },
                jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
                pagebreak: {
                  mode: ['css', 'legacy'],
                  avoid: ['.oc-bloco', '.assinaturas', '.estat-grade', '.meta-box', '.obs-box', '.mapa-print-box', '.rel-bloco', 'tr']
                }
              }).from(folha).save();
              return { ok: true, caminho: nome + ' (pasta Downloads)' };
            } catch (ePdf) {
              // Se houver qualquer bloqueio do navegador, abre janela de impressao identica
            }
          }

          const w = window.open('', '_blank', 'width=940,height=740');
          if (!w) {
            return { ok: false, erro: 'Libere pop-ups no navegador para imprimir/salvar PDF.' };
          }
          w.document.open();
          w.document.write(htmlFinal);
          w.document.close();
          w.focus();
          setTimeout(() => { try { w.print(); } catch (e) { /* ignora */ } }, 450);
          return { ok: true, caminho: 'Janela de impressão / Salvar como PDF' };
        } catch (e) {
          return { ok: false, erro: e.message };
        }
      }
    };
  }

  // =========================================================================
  // 2. INICIALIZAÇÃO DO FIREBASE (compartilhada por Auth e Dados)
  // =========================================================================
  let db = null;

  function statusNuvem(texto, tipo) {
    const el = document.getElementById('indicadorNuvem');
    if (!el) return;
    el.textContent = texto;
    el.className = 'marca-sub' + (tipo ? ' ' + tipo : '');
  }

  function iniciarFirebase() {
    if (db) return db;
    if (typeof firebase === 'undefined') {
      statusNuvem('Nuvem: modo offline (sem SDK)', 'erro');
      return null;
    }
    try {
      if (!firebase.apps || !firebase.apps.length) {
        firebase.initializeApp(FIREBASE_CONFIG);
      }
      db = firebase.firestore();
      db.enablePersistence({ synchronizeTabs: true }).catch(() => {});
      statusNuvem('Nuvem: conectando...', '');
      return db;
    } catch (e) {
      statusNuvem('Nuvem: erro ao iniciar (' + e.message + ')', 'erro');
      return null;
    }
  }

  // =========================================================================
  // 3. SISTEMA DE CONTAS INDIVIDUAIS (LOGIN + SENHA POR USUÁRIO NO FIREBASE)
  // =========================================================================
  let sessaoAtual = null;
  let plantaoAtivoEhMeu = false;
  let listaUsuarios = [];
  let configAuth = {
    autoAprovar: false,
    emailAtivo: false,
    emailServiceId: '',
    emailTemplateId: '',
    emailPublicKey: '',
    emailRemetente: 'CCO — GCM Valparaíso de Goiás'
  };

  function emailValido(e) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(e || '').trim());
  }

  function montarCorpoEmailInstitucional(opts) {
    const o = opts || {};
    const dtBr = new Date().toLocaleString('pt-BR');
    const proto = gerarProtocolo('MAIL|' + (o.login || '') + '|' + dtBr);
    const linhas = [
      'PREFEITURA MUNICIPAL DE VALPARAÍSO DE GOIÁS',
      'GUARDA CIVIL MUNICIPAL — CENTRO DE CONTROLE OPERACIONAL (CCO)',
      '====================================================================',
      String(o.tituloFaixa || 'COMUNICADO INSTITUCIONAL — SISTEMA CCO'),
      '====================================================================',
      '',
      'Prezado(a) ' + String(o.nomeCompleto || o.nome || 'Integrante GCM') + (o.nome && o.nomeCompleto && o.nome !== o.nomeCompleto ? ' (' + o.nome + ')' : '') + ',',
      '',
      String(o.introducao || ''),
      '',
      'DADOS REGISTRADOS NO SISTEMA:',
      '- Protocolo de Registro: ' + proto,
      '- Data e Hora: ' + dtBr,
      '- Nome Completo: ' + String(o.nomeCompleto || o.nome || '-'),
      '- Nome de Guerra: ' + String(o.nome || '-'),
      '- Login de Acesso: ' + String(o.login || '-'),
      '- Matrícula / Nº Provisório: ' + String(o.matricula || 'Não informada'),
      '- Perfil: ' + String(o.perfil || 'Operador'),
      '- Situação Atual: ' + String(o.situacao || '-'),
      '',
      String(o.orientacao || ''),
      '',
      'Permanecemos à inteira disposição para quaisquer esclarecimentos junto à administração do Centro de Controle Operacional (CCO).',
      '',
      'Atenciosamente,',
      '',
      'Centro de Controle Operacional (CCO)',
      'Guarda Civil Municipal de Valparaíso de Goiás — GO',
      '(Mensagem automática institucional — favor não responder diretamente a este e-mail)'
    ];
    return linhas.join('\n');
  }

  async function enviarEmailAutomaticoCCO(cfg, dadosEmail) {
    const c = cfg || configAuth || {};
    const dest = String(dadosEmail && dadosEmail.to_email || '').trim();
    if (!c.emailAtivo || !c.emailServiceId || !c.emailTemplateId || !c.emailPublicKey) {
      return { ok: false, motivo: 'nao_configurado' };
    }
    if (!emailValido(dest)) {
      return { ok: false, motivo: 'email_invalido' };
    }
    try {
      const resp = await comTimeout(fetch('https://api.emailjs.com/api/v1.0/email/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          service_id: String(c.emailServiceId).trim(),
          template_id: String(c.emailTemplateId).trim(),
          user_id: String(c.emailPublicKey).trim(),
          template_params: {
            to_email: dest,
            email: dest,
            user_email: dest,
            to_name: String(dadosEmail.to_name || 'Integrante GCM'),
            name: String(dadosEmail.to_name || 'Integrante GCM'),
            subject: String(dadosEmail.subject || 'Sistema CCO — GCM Valparaíso de Goiás'),
            title: String(dadosEmail.subject || 'Sistema CCO — GCM Valparaíso de Goiás'),
            status_titulo: String(dadosEmail.status_titulo || 'Notificação do Sistema CCO'),
            mensagem: String(dadosEmail.mensagem || ''),
            message: String(dadosEmail.mensagem || ''),
            login: String(dadosEmail.login || '-'),
            matricula: String(dadosEmail.matricula || 'Não informada'),
            perfil: String(dadosEmail.perfil || 'Operador'),
            remetente: String(c.emailRemetente || 'CCO — GCM Valparaíso de Goiás')
          }
        })
      }), 9000);
      if (resp && resp.ok) return { ok: true };
      const txtErr = resp ? await resp.text().catch(() => '') : '';
      return { ok: false, motivo: 'erro_api', erro: txtErr || ('HTTP ' + (resp ? resp.status : '0')) };
    } catch (e) {
      return { ok: false, motivo: 'erro_rede', erro: String(e && e.message ? e.message : e) };
    }
  }
  let unsubUsuarios = null;
  let modalUsuariosAberto = false;

  function lerCacheUsuarios() {
    try {
      const raw = localStorage.getItem(CHAVE_USERS_CACHE);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (e) {
      return [];
    }
  }

  function salvarCacheUsuarios(arr) {
    try { localStorage.setItem(CHAVE_USERS_CACHE, JSON.stringify(arr || [])); } catch (e) { /* ignora */ }
  }

  function lerSessaoSalva() {
    try {
      const s = sessionStorage.getItem(CHAVE_SESSAO) || localStorage.getItem(CHAVE_SESSAO);
      if (!s) return null;
      const obj = JSON.parse(s);
      if (obj && obj.login && obj.senhaHash && obj.perfil) return obj;
    } catch (e) { /* ignora */ }
    return null;
  }

  function gravarSessao(obj, manter) {
    try {
      sessionStorage.removeItem(CHAVE_SESSAO);
      localStorage.removeItem(CHAVE_SESSAO);
      const alvo = manter ? localStorage : sessionStorage;
      alvo.setItem(CHAVE_SESSAO, JSON.stringify(obj));
    } catch (e) { /* ignora */ }
  }

  function limparSessao() {
    try {
      sessionStorage.removeItem(CHAVE_SESSAO);
      localStorage.removeItem(CHAVE_SESSAO);
    } catch (e) { /* ignora */ }
  }

  function redimensionarFotoAuth(arquivo) {
    return new Promise((resolve, reject) => {
      if (!arquivo || !arquivo.type || !arquivo.type.startsWith('image/')) {
        reject(new Error('Escolha um arquivo de imagem (JPG ou PNG).'));
        return;
      }
      const leitor = new FileReader();
      leitor.onerror = () => reject(new Error('Não foi possível ler a imagem.'));
      leitor.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Imagem inválida.'));
        img.onload = () => {
          const lado = 320;
          const c = document.createElement('canvas');
          c.width = lado; c.height = lado;
          const ctx = c.getContext('2d');
          const min = Math.min(img.width, img.height);
          const sx = (img.width - min) / 2;
          const sy = (img.height - min) * 0.25;
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, lado, lado);
          ctx.drawImage(img, sx, sy, min, min, 0, 0, lado, lado);
          resolve(c.toDataURL('image/jpeg', 0.85));
        };
        img.src = leitor.result;
      };
      leitor.readAsDataURL(arquivo);
    });
  }

  function ehDispositivoMovel() {
    return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
  }

  // ---------- Zoom de foto (verificacao do Administrador) ----------
  function abrirZoomFoto(foto, titulo, subtitulo) {
    if (!foto) return;
    const fundo = document.getElementById('modalFotoZoomFundo');
    if (!fundo) return;
    document.getElementById('zoomFotoTitulo').textContent = titulo || 'Foto de Identificação';
    document.getElementById('zoomFotoImg').src = foto;
    document.getElementById('zoomFotoSub').textContent = subtitulo || '';
    fundo.classList.remove('oculto');
  }

  function fecharZoomFoto() {
    const fundo = document.getElementById('modalFotoZoomFundo');
    if (fundo) fundo.classList.add('oculto');
    const img = document.getElementById('zoomFotoImg');
    if (img) img.src = '';
  }

  // ---------- Captura de foto pela camera (Celular nativo + Webcam PC/Electron) ----------
  let camStreamAtivo = null;
  let camFacingAtual = 'user';
  let camResolveAtual = null;

  function pararStreamCamera() {
    if (camStreamAtivo) {
      try { camStreamAtivo.getTracks().forEach((t) => t.stop()); } catch (e) { /* ignora */ }
      camStreamAtivo = null;
    }
    const vid = document.getElementById('camVideo');
    if (vid) vid.srcObject = null;
  }

  function fecharModalCamera(resultado) {
    pararStreamCamera();
    const fundo = document.getElementById('modalCameraFundo');
    if (fundo) fundo.classList.add('oculto');
    if (camResolveAtual) {
      const fn = camResolveAtual;
      camResolveAtual = null;
      fn(resultado || null);
    }
  }

  async function iniciarStreamNoModal() {
    pararStreamCamera();
    const vid = document.getElementById('camVideo');
    const st = document.getElementById('camStatus');
    const btnCap = document.getElementById('btnCamCapturar');
    if (btnCap) btnCap.disabled = true;
    if (st) st.textContent = 'Abrindo câmera... autorize o acesso se o navegador perguntar.';
    try {
      camStreamAtivo = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: camFacingAtual }, width: { ideal: 640 }, height: { ideal: 640 } },
        audio: false
      });
      vid.srcObject = camStreamAtivo;
      vid.classList.toggle('cam-espelhada', camFacingAtual === 'user');
      await vid.play();
      if (btnCap) btnCap.disabled = false;
      if (st) st.textContent = 'Posicione o rosto no centro e clique em Capturar Foto.';
      return true;
    } catch (e) {
      // Segunda tentativa sem restricao de facingMode
      try {
        camStreamAtivo = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        vid.srcObject = camStreamAtivo;
        vid.classList.remove('cam-espelhada');
        await vid.play();
        if (btnCap) btnCap.disabled = false;
        if (st) st.textContent = 'Câmera pronta. Clique em Capturar Foto.';
        return true;
      } catch (e2) {
        if (st) st.textContent = 'Não foi possível abrir a câmera (' + (e2 && e2.message ? e2.message : 'sem permissão ou câmera indisponível') + '). Use o botão "Anexar foto (Galeria)".';
        return false;
      }
    }
  }

  function capturarFrameCamera() {
    const vid = document.getElementById('camVideo');
    if (!vid || !vid.videoWidth || !vid.videoHeight) return null;
    const lado = 320;
    const c = document.createElement('canvas');
    c.width = lado;
    c.height = lado;
    const ctx = c.getContext('2d');
    const min = Math.min(vid.videoWidth, vid.videoHeight);
    const sx = (vid.videoWidth - min) / 2;
    const sy = (vid.videoHeight - min) * 0.25;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, lado, lado);
    if (camFacingAtual === 'user') {
      ctx.translate(lado, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(vid, sx, sy, min, min, 0, 0, lado, lado);
    return c.toDataURL('image/jpeg', 0.85);
  }

  function capturarFotoCamera(inputCamFallback) {
    // Em celulares (Android / iPhone), dispara a camera nativa diretamente com 1 toque
    if (ehDispositivoMovel() && inputCamFallback) {
      return new Promise((resolve) => {
        const aoMudar = async () => {
          inputCamFallback.removeEventListener('change', aoMudar);
          const arq = inputCamFallback.files && inputCamFallback.files[0];
          inputCamFallback.value = '';
          if (!arq) { resolve(null); return; }
          try {
            const url = await redimensionarFotoAuth(arq);
            resolve(url);
          } catch (e) {
            toastAuth(e.message, true);
            resolve(null);
          }
        };
        inputCamFallback.addEventListener('change', aoMudar, { once: true });
        inputCamFallback.click();
      });
    }

    // No computador (navegador ou .exe Electron), abre a camera ao vivo (webcam)
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      if (inputCamFallback) {
        return new Promise((resolve) => {
          const aoMudar = async () => {
            const arq = inputCamFallback.files && inputCamFallback.files[0];
            inputCamFallback.value = '';
            if (!arq) { resolve(null); return; }
            try { resolve(await redimensionarFotoAuth(arq)); }
            catch (e) { toastAuth(e.message, true); resolve(null); }
          };
          inputCamFallback.addEventListener('change', aoMudar, { once: true });
          inputCamFallback.click();
        });
      }
      toastAuth('Câmera não disponível neste aparelho. Use "Anexar foto (Galeria)".', true);
      return Promise.resolve(null);
    }

    return new Promise((resolve) => {
      camResolveAtual = resolve;
      camFacingAtual = 'user';
      const fundo = document.getElementById('modalCameraFundo');
      if (fundo) fundo.classList.remove('oculto');
      iniciarStreamNoModal();
    });
  }

  function chaveFotoUsuario(login) {
    return 'u_' + normalizarLogin(login);
  }

  function resolverFotoUsuario(matricula, login) {
    const m = String(matricula || '').trim();
    const l = normalizarLogin(login);
    if (m && cacheFotos[m]) return cacheFotos[m];
    if (l) {
      const usr = listaUsuarios.find((u) => normalizarLogin(u.login) === l);
      if (usr) {
        if (usr.matricula && cacheFotos[String(usr.matricula).trim()]) {
          return cacheFotos[String(usr.matricula).trim()];
        }
        if (usr.foto) return usr.foto;
      }
      if (cacheFotos[chaveFotoUsuario(l)]) return cacheFotos[chaveFotoUsuario(l)];
      if (cacheFotos[l]) return cacheFotos[l];
    }
    if (m && window.ccoHooks && typeof window.ccoHooks.fotoDoEfetivo === 'function') {
      const f = window.ccoHooks.fotoDoEfetivo(m);
      if (f) return f;
    }
    return '';
  }

  function iniciaisTexto(nome) {
    const p = String(nome || '?').trim().split(/\s+/);
    return ((p[0] || '?')[0] + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase();
  }

  function avatarMiniHtml(foto, nome, tam) {
    const cls = 'avatar ' + (tam || 'p');
    return foto
      ? '<img class="' + cls + '" src="' + esc(foto) + '" alt="">'
      : '<span class="' + cls + ' sem-foto">' + esc(iniciaisTexto(nome)) + '</span>';
  }

  async function salvarFotoIndividualNuvem(matricula, login, dataUrl) {
    const fdb = iniciarFirebase();
    const m = String(matricula || '').trim();
    const l = normalizarLogin(login);
    const chave = m || (l ? chaveFotoUsuario(l) : '');
    if (!chave) return false;
    const agora = new Date().toISOString();
    if (dataUrl) {
      cacheFotos[chave] = dataUrl;
      ultimoHashFotos[chave] = dataUrl;
      if (fdb) {
        await fdb.collection('cco_fotos').doc(chaveFoto(chave)).set({
          matricula: chave,
          foto: dataUrl,
          atualizadoEm: agora,
          clienteId: MEU_CLIENTE_ID,
          seq: ++seqEnvio
        });
      }
    } else {
      delete cacheFotos[chave];
      delete ultimoHashFotos[chave];
      if (fdb) {
        await fdb.collection('cco_fotos').doc(chaveFoto(chave)).delete().catch(() => {});
      }
    }
    if (l && fdb) {
      try {
        await fdb.collection('cco_usuarios').doc(docIdLogin(l)).update({
          foto: dataUrl || '',
          atualizadoEm: agora
        });
      } catch (e) { /* usuario pode nao existir se for apenas matricula de efetivo */ }
    }
    if (m && window.ccoHooks && typeof window.ccoHooks.aplicarFotoEfetivo === 'function') {
      window.ccoHooks.aplicarFotoEfetivo(m, dataUrl || '');
    }
    aplicarPerfilNaTela();
    return true;
  }

  function adminFallback() {
    return {
      login: ADMIN_INICIAL.login,
      nome: ADMIN_INICIAL.nome,
      nomeCompleto: ADMIN_INICIAL.nome,
      matricula: '',
      foto: '',
      perfil: 'admin',
      status: 'ativo',
      senhaHash: hashSenha(ADMIN_INICIAL.login, ADMIN_INICIAL.senhaInicial),
      criadoEm: new Date().toISOString()
    };
  }

  async function garantirAdminPadrao() {
    const fdb = iniciarFirebase();
    if (!fdb) return;
    try {
      const snap = await comTimeout(fdb.collection('cco_usuarios').limit(1).get(), 5000);
      if (snap.empty) {
        const adm = adminFallback();
        await fdb.collection('cco_usuarios').doc(docIdLogin(adm.login)).set(adm);
      }
      const cfgSnap = await comTimeout(fdb.collection('cco_config_auth').doc('geral').get(), 4000);
      if (cfgSnap.exists && cfgSnap.data()) {
        configAuth.autoAprovar = !!cfgSnap.data().autoAprovar;
      }
    } catch (e) {
      // Offline: segue usando cache local
    }
  }

  async function buscarUsuarioPorLogin(login) {
    const norm = normalizarLogin(login);
    if (!norm) return null;
    const fdb = iniciarFirebase();
    if (fdb) {
      try {
        const doc = await comTimeout(fdb.collection('cco_usuarios').doc(docIdLogin(norm)).get(), 6000);
        if (doc.exists) return doc.data();
        return null;
      } catch (e) {
        // Fallback offline para cache local
      }
    }
    const cache = lerCacheUsuarios();
    const achado = cache.find((u) => normalizarLogin(u.login) === norm);
    if (achado) return achado;
    if (norm === ADMIN_INICIAL.login) return adminFallback();
    return null;
  }

  function isUsuarioMestre(u) {
    return !!(u && u.perfil === 'admin' && normalizarLogin(u.login) === ADMIN_INICIAL.login);
  }

  function isAdminMestre() {
    return isUsuarioMestre(sessaoAtual);
  }

  function rotuloPerfil(p, loginOpcional) {
    if (p === 'admin') {
      return (loginOpcional && normalizarLogin(loginOpcional) === ADMIN_INICIAL.login)
        ? 'Admin Mestre'
        : 'Administrador Auxiliar';
    }
    if (p === 'operador') return 'Operador';
    return 'Visualizador';
  }

  function aplicarPerfilNaTela() {
    const perfil = sessaoAtual ? sessaoAtual.perfil : 'visualizador';
    const elevadoPlantao = !!(sessaoAtual && plantaoAtivoEhMeu);
    const leitura = (perfil === 'visualizador' && !elevadoPlantao);
    const ehAdmin = perfil === 'admin';
    const ehMestre = isAdminMestre();
    document.body.classList.toggle('modo-leitura', leitura);
    document.body.classList.toggle('modo-admin', ehAdmin);
    document.body.classList.toggle('modo-admin-mestre', ehMestre);
    document.body.classList.toggle('modo-operador-plantao', elevadoPlantao);
    const badge = document.getElementById('indicadorPerfil');
    const avTopo = document.getElementById('avatarPerfilTopo');
    if (badge && sessaoAtual) {
      const nome = sessaoAtual.nome || sessaoAtual.login;
      const matTxt = sessaoAtual.matricula ? (' · Mat. ' + sessaoAtual.matricula) : '';
      const cargoPerfilTxt = (perfil === 'visualizador' && elevadoPlantao)
        ? 'Operador CCO (Plantão)'
        : rotuloPerfil(perfil, sessaoAtual.login);
      badge.textContent = cargoPerfilTxt + ': ' + nome + ' (' + sessaoAtual.login + matTxt + ')';
      badge.className = 'marca-sub ' + (leitura ? 'perfil-leitura' : (ehMestre ? 'perfil-mestre' : (elevadoPlantao ? 'perfil-plantao' : 'perfil-operador')));
      const ft = resolverFotoUsuario(sessaoAtual.matricula, sessaoAtual.login);
      if (avTopo) {
        avTopo.innerHTML = ft ? '<img class="avatar p" src="' + esc(ft) + '" alt="" style="width:20px;height:20px;margin-right:4px">' : '';
      }
      const gBox = document.getElementById('gavetaUsuarioBox');
      if (gBox) {
        const iniTxt = String(nome || sessaoAtual.login || '?').trim().slice(0, 2).toUpperCase();
        gBox.innerHTML =
          (ft
            ? '<img class="avatar m" src="' + esc(ft) + '" alt="">'
            : '<span class="avatar m sem-foto">' + esc(iniTxt) + '</span>') +
          '<div class="gaveta-usr-info">' +
            '<b>' + esc(sessaoAtual.nomeCompleto || nome) + '</b>' +
            '<div class="sub">' + esc(cargoPerfilTxt) + ' · ' + esc(sessaoAtual.login) + esc(matTxt) + '</div>' +
          '</div>';
      }
    }
    atualizarBadgePendentes();
  }

  function atualizarBadgePendentes() {
    const btn = document.getElementById('btnUsuarios');
    if (!btn) return;
    const pend = listaUsuarios.filter((u) => u.status === 'pendente').length;
    btn.textContent = pend > 0 ? 'Usuários (' + pend + ' pendente' + (pend > 1 ? 's' : '') + ')' : 'Usuários';
    btn.classList.toggle('btn-alerta-pend', pend > 0);
    const ehAdm = !!(sessaoAtual && sessaoAtual.perfil === 'admin');
    ['btnAbrirGaveta'].forEach((idB) => {
      const el = document.getElementById(idB);
      if (el) el.classList.toggle('btn-alerta-pend', ehAdm && pend > 0);
    });
  }

  function iniciarEscutaUsuarios() {
    const fdb = iniciarFirebase();
    if (!fdb || unsubUsuarios) return;
    unsubUsuarios = fdb.collection('cco_usuarios').onSnapshot((snap) => {
      const arr = [];
      snap.forEach((doc) => {
        const d = doc.data();
        if (d && d.login) arr.push(d);
      });
      arr.sort((a, b) => String(a.nome || a.login).localeCompare(String(b.nome || b.login), 'pt-BR'));
      listaUsuarios = arr;
      salvarCacheUsuarios(arr);
      atualizarBadgePendentes();

      // Verifica em tempo real se a sessão atual foi bloqueada, excluída ou mudou de perfil
      if (sessaoAtual) {
        const eu = arr.find((u) => normalizarLogin(u.login) === normalizarLogin(sessaoAtual.login));
        if (!eu || eu.status !== 'ativo') {
          limparSessao();
          alert('Seu acesso foi desativado ou removido pelo Administrador.');
          location.reload();
          return;
        }
        if (eu.senhaHash !== sessaoAtual.senhaHash) {
          limparSessao();
          alert('Sua senha foi alterada. Faça login novamente com a nova senha.');
          location.reload();
          return;
        }
        if (eu.perfil !== sessaoAtual.perfil || eu.nome !== sessaoAtual.nome || (eu.matricula || '') !== (sessaoAtual.matricula || '')) {
          sessaoAtual.perfil = eu.perfil;
          sessaoAtual.nome = eu.nome;
          sessaoAtual.matricula = eu.matricula || '';
          const manter = !!localStorage.getItem(CHAVE_SESSAO);
          gravarSessao(sessaoAtual, manter);
          aplicarPerfilNaTela();
        }
      }

      if (modalUsuariosAberto) renderConteudoModalUsuarios();
      if (window.ccoHooks && typeof window.ccoHooks.onUsuariosAtualizados === 'function') {
        window.ccoHooks.onUsuariosAtualizados(arr);
      }
    }, () => {});

    fdb.collection('cco_config_auth').doc('geral').onSnapshot((doc) => {
      if (doc.exists && doc.data()) {
        const d = doc.data();
        configAuth.autoAprovar = !!d.autoAprovar;
        configAuth.emailAtivo = !!d.emailAtivo;
        configAuth.emailServiceId = String(d.emailServiceId || '');
        configAuth.emailTemplateId = String(d.emailTemplateId || '');
        configAuth.emailPublicKey = String(d.emailPublicKey || '');
        configAuth.emailRemetente = String(d.emailRemetente || 'CCO — GCM Valparaíso de Goiás');
        if (modalUsuariosAberto) {
          const chk = document.getElementById('chkAutoAprovar');
          if (chk) chk.checked = configAuth.autoAprovar;
        }
      }
    }, () => {});
  }

  // ---------- Modal Próprio de Auth (Usuários & Minha Senha) ----------
  function abrirModalAuth(titulo, htmlCorpo, botoes) {
    const fundo = document.getElementById('modalAuthFundo');
    if (!fundo) return;
    document.getElementById('modalAuthTitulo').textContent = titulo;
    document.getElementById('modalAuthCorpo').innerHTML = htmlCorpo;
    const rod = document.getElementById('modalAuthRodape');
    rod.innerHTML = '';
    (botoes || []).forEach((b) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'btn ' + (b.classe || '');
      el.textContent = b.rotulo;
      el.addEventListener('click', () => b.fn && b.fn());
      rod.appendChild(el);
    });
    fundo.classList.remove('oculto');
  }

  function fecharModalAuth() {
    modalUsuariosAberto = false;
    const fundo = document.getElementById('modalAuthFundo');
    if (fundo) fundo.classList.add('oculto');
    const corpo = document.getElementById('modalAuthCorpo');
    if (corpo) corpo.innerHTML = '';
  }

  function opcoesEfetivoDatalist(idLista) {
    const lista = (window.ccoHooks && typeof window.ccoHooks.listarEfetivo === 'function')
      ? window.ccoHooks.listarEfetivo()
      : [];
    return '<datalist id="' + idLista + '">' +
      lista.map((e) => '<option value="' + esc(e.matricula) + '">' + esc(e.matricula + ' - ' + (e.nomeCompleto || e.nome) + ' (' + e.funcao + ')') + '</option>').join('') +
      '</datalist>';
  }

  function abrirModalEditarUsuarioPerfil(usrAlvo, voltarParaUsuarios) {
    const souMestre = isAdminMestre();
    const alvoEhAdmin = usrAlvo && usrAlvo.perfil === 'admin';
    if (alvoEhAdmin && !souMestre) {
      toastAuth('Acesso restrito: somente o Admin Mestre pode alterar dados de uma conta Administrador.', true);
      if (voltarParaUsuarios) abrirModalUsuarios();
      return;
    }
    const ehProprio = sessaoAtual && normalizarLogin(usrAlvo.login) === normalizarLogin(sessaoAtual.login);
    let fotoTemp = resolverFotoUsuario(usrAlvo.matricula, usrAlvo.login);
    const corpo =
      '<div class="usr-secao">' +
        '<h3>Vínculo com Efetivo / Frota e Foto Individual</h3>' +
        '<p class="card-meta">Vincule a matrícula do cadastro no Efetivo para conectar automaticamente a foto e os dados deste usuário com a Frota e a Auditoria.</p>' +
        '<div class="foto-linha" style="margin:10px 0">' +
          '<div id="upFotoBox"></div>' +
          '<div class="foto-botoes">' +
            '<button type="button" class="btn btn-mini btn-primario" id="btnUpCamera">Tirar foto (Câmera)</button>' +
            '<input type="file" id="upFotoCam" accept="image/*" capture="user" class="oculto-input">' +
            '<label class="btn btn-mini" for="upFotoArq">Anexar foto (Galeria)</label>' +
            '<input type="file" id="upFotoArq" accept="image/*" class="oculto-input">' +
            '<button type="button" class="btn btn-mini" id="upRemoverFoto">Remover foto</button>' +
          '</div>' +
        '</div>' +
        '<label>Nome de Guerra / Identificação</label>' +
        '<input type="text" id="upNome" value="' + esc(usrAlvo.nome || '') + '">' +
        (souMestre
          ? '<label>E-mail do integrante (somente Admin Mestre)</label><input type="email" id="upEmail" value="' + esc(usrAlvo.email || '') + '" placeholder="Ex.: nome@gmail.com">'
          : (usrAlvo.email ? '<div class="card-meta" style="margin:6px 0"><b>E-mail cadastrado:</b> ' + esc(usrAlvo.email) + ' (alterável somente pelo Admin Mestre)</div>' : '')) +
        '<label>Matrícula vinculada (Efetivo / Frota)</label>' +
        '<input type="text" id="upMat" list="dlEfetivoPerf" value="' + esc(usrAlvo.matricula || '') + '" placeholder="Digite ou escolha a matrícula (ex.: 2001)">' +
        opcoesEfetivoDatalist('dlEfetivoPerf') +
        '<div id="upInfoEfetivo" class="card-meta" style="margin-top:4px"></div>' +
        '<div id="upErro" class="motivo" style="margin-top:6px"></div>' +
      '</div>';

    const botoes = [
      { rotulo: voltarParaUsuarios ? 'Voltar para Usuários' : 'Cancelar', fn: () => { if (voltarParaUsuarios) abrirModalUsuarios(); else fecharModalAuth(); } },
      {
        rotulo: 'Salvar Vínculo e Foto',
        classe: 'btn-primario',
        fn: async () => {
          const nomeNovo = document.getElementById('upNome').value.trim();
          const emailNovo = (souMestre && document.getElementById('upEmail'))
            ? document.getElementById('upEmail').value.trim().toLowerCase()
            : String(usrAlvo.email || '').trim().toLowerCase();
          const matNova = document.getElementById('upMat').value.trim();
          const err = document.getElementById('upErro');
          if (!nomeNovo) { err.textContent = 'Informe o nome.'; return; }
          if (souMestre && emailNovo && !emailValido(emailNovo)) { err.textContent = 'Informe um e-mail válido ou deixe em branco.'; return; }
          const fdb = iniciarFirebase();
          if (!fdb) { err.textContent = 'Sem conexão com a nuvem.'; return; }
          try {
            const dadosUpd = {
              nome: nomeNovo,
              matricula: matNova,
              atualizadoEm: new Date().toISOString()
            };
            if (souMestre) dadosUpd.email = emailNovo;
            await fdb.collection('cco_usuarios').doc(docIdLogin(usrAlvo.login)).update(dadosUpd);
            await salvarFotoIndividualNuvem(matNova, usrAlvo.login, fotoTemp);
            if (ehProprio) {
              sessaoAtual.nome = nomeNovo;
              sessaoAtual.matricula = matNova;
              gravarSessao(sessaoAtual, !!localStorage.getItem(CHAVE_SESSAO));
              aplicarPerfilNaTela();
            }
            if (window.ccoHooks && typeof window.ccoHooks.sincronizarUsuarioEfetivo === 'function') {
              window.ccoHooks.sincronizarUsuarioEfetivo({
                login: usrAlvo.login,
                nome: nomeNovo,
                nomeCompleto: usrAlvo.nomeCompleto || nomeNovo,
                matricula: matNova,
                foto: fotoTemp,
                perfil: usrAlvo.perfil,
                status: usrAlvo.status
              }, true);
            }
            toastAuth('Matrícula e foto individual salvas e vinculadas ao Efetivo!');
            if (voltarParaUsuarios) abrirModalUsuarios();
            else fecharModalAuth();
          } catch (e) {
            err.textContent = 'Erro ao salvar: ' + e.message;
          }
        }
      }
    ];

    abrirModalAuth('Matrícula e Foto: ' + usrAlvo.login, corpo, botoes);

    const atualizarPrev = () => {
      const box = document.getElementById('upFotoBox');
      if (!box) return;
      box.innerHTML = fotoTemp
        ? '<img class="avatar-grande foto-prev" src="' + esc(fotoTemp) + '" alt="">'
        : '<div class="avatar-grande sem-foto foto-prev">Sem foto</div>';
    };
    const atualizarInfoEf = () => {
      const m = document.getElementById('upMat').value.trim();
      const info = document.getElementById('upInfoEfetivo');
      const lista = (window.ccoHooks && typeof window.ccoHooks.listarEfetivo === 'function') ? window.ccoHooks.listarEfetivo() : [];
      const ef = m ? lista.find((e) => String(e.matricula).trim() === m) : null;
      if (ef) {
        info.textContent = 'Vinculado ao Efetivo: ' + (ef.nomeCompleto || ef.nome) + ' (' + ef.funcao + ')';
        if (!fotoTemp && ef.foto) { fotoTemp = ef.foto; atualizarPrev(); }
      } else {
        info.textContent = m ? 'Matrícula ainda não cadastrada na aba Efetivo (a foto será salva individualmente e vinculada automaticamente quando cadastrar).' : 'Sem matrícula vinculada.';
      }
    };
    atualizarPrev();
    atualizarInfoEf();

    document.getElementById('upMat').addEventListener('input', atualizarInfoEf);
    document.getElementById('btnUpCamera').addEventListener('click', async () => {
      const cap = await capturarFotoCamera(document.getElementById('upFotoCam'));
      if (cap) { fotoTemp = cap; atualizarPrev(); }
    });
    document.getElementById('upFotoArq').addEventListener('change', async (ev) => {
      const arq = ev.target.files && ev.target.files[0];
      if (!arq) return;
      try { fotoTemp = await redimensionarFotoAuth(arq); atualizarPrev(); }
      catch (e) { toastAuth(e.message, true); ev.target.value = ''; }
    });
    document.getElementById('upRemoverFoto').addEventListener('click', () => {
      fotoTemp = '';
      document.getElementById('upFotoArq').value = '';
      atualizarPrev();
    });
  }

  function abrirModalMinhaSenha() {
    if (!sessaoAtual) return;
    let fotoMinha = resolverFotoUsuario(sessaoAtual.matricula, sessaoAtual.login);

    const corpo =
      '<div class="usr-secao">' +
        '<h3>Meu Perfil, Matrícula e Foto Individual</h3>' +
        '<p class="card-meta">Sua foto e matrícula ficam vinculadas automaticamente ao cadastro do Efetivo / Frota e à identificação de ações no CCO.</p>' +
        '<div class="foto-linha" style="margin:8px 0">' +
          '<div id="mcFotoBox"></div>' +
          '<div class="foto-botoes">' +
            '<button type="button" class="btn btn-mini btn-primario" id="btnMcCamera">Tirar foto (Câmera)</button>' +
            '<input type="file" id="mcFotoCam" accept="image/*" capture="user" class="oculto-input">' +
            '<label class="btn btn-mini" for="mcFotoArq">Anexar foto (Galeria)</label>' +
            '<input type="file" id="mcFotoArq" accept="image/*" class="oculto-input">' +
            '<button type="button" class="btn btn-mini" id="mcRemoverFoto">Remover foto</button>' +
          '</div>' +
        '</div>' +
        '<div class="grade-2">' +
          '<div><label>Nome de Guerra</label><input type="text" id="mcNome" value="' + esc(sessaoAtual.nome || '') + '"></div>' +
          '<div><label>Matrícula (vínculo Efetivo/Frota)</label><input type="text" id="mcMat" list="dlEfetivoMC" value="' + esc(sessaoAtual.matricula || '') + '" placeholder="Ex.: 2001">' + opcoesEfetivoDatalist('dlEfetivoMC') + '</div>' +
        '</div>' +
        '<div id="mcInfoEf" class="card-meta" style="margin-top:4px"></div>' +
        '<div style="margin-top:8px;display:flex;gap:8px;align-items:center">' +
          '<button type="button" class="btn btn-primario btn-mini" id="btnSalvarMeuPerfil">Salvar Perfil e Foto</button>' +
          '<span id="mcErro" class="motivo"></span>' +
        '</div>' +
      '</div>' +
      '<div class="usr-secao">' +
        '<h3>Trocar minha senha (' + esc(sessaoAtual.login) + ')</h3>' +
        '<label>Senha atual</label><input type="password" id="msAtual" placeholder="Digite sua senha atual">' +
        '<label>Nova senha (mínimo 4 caracteres)</label><input type="password" id="msNova1" placeholder="Digite a nova senha">' +
        '<label>Confirme a nova senha</label><input type="password" id="msNova2" placeholder="Repita a nova senha">' +
        '<div style="margin-top:8px;display:flex;gap:8px;align-items:center">' +
          '<button type="button" class="btn btn-primario btn-mini" id="btnSalvarMinhaSenha">Salvar nova senha</button>' +
          '<span id="msErro" class="motivo"></span>' +
        '</div>' +
      '</div>';

    abrirModalAuth('Minha Conta (' + sessaoAtual.login + ')', corpo, [{ rotulo: 'Fechar', fn: fecharModalAuth }]);

    const atualizarPrevMC = () => {
      const box = document.getElementById('mcFotoBox');
      if (!box) return;
      box.innerHTML = fotoMinha
        ? '<img class="avatar-grande foto-prev" src="' + esc(fotoMinha) + '" alt="">'
        : '<div class="avatar-grande sem-foto foto-prev">Sem foto</div>';
    };
    const atualizarInfoMC = () => {
      const m = document.getElementById('mcMat').value.trim();
      const el = document.getElementById('mcInfoEf');
      const lista = (window.ccoHooks && typeof window.ccoHooks.listarEfetivo === 'function') ? window.ccoHooks.listarEfetivo() : [];
      const ef = m ? lista.find((e) => String(e.matricula).trim() === m) : null;
      if (ef) {
        el.textContent = 'Vinculado ao Efetivo: ' + (ef.nomeCompleto || ef.nome) + ' (' + ef.funcao + ')';
        if (!fotoMinha && ef.foto) { fotoMinha = ef.foto; atualizarPrevMC(); }
      } else {
        el.textContent = m ? 'Matrícula será vinculada automaticamente assim que cadastrada no Efetivo.' : 'Informe sua matrícula para vincular com o Efetivo e a Frota.';
      }
    };
    atualizarPrevMC();
    atualizarInfoMC();

    document.getElementById('mcMat').addEventListener('input', atualizarInfoMC);
    document.getElementById('btnMcCamera').addEventListener('click', async () => {
      const cap = await capturarFotoCamera(document.getElementById('mcFotoCam'));
      if (cap) { fotoMinha = cap; atualizarPrevMC(); }
    });
    document.getElementById('mcFotoArq').addEventListener('change', async (ev) => {
      const arq = ev.target.files && ev.target.files[0];
      if (!arq) return;
      try { fotoMinha = await redimensionarFotoAuth(arq); atualizarPrevMC(); }
      catch (e) { toastAuth(e.message, true); ev.target.value = ''; }
    });
    document.getElementById('mcRemoverFoto').addEventListener('click', () => {
      fotoMinha = '';
      document.getElementById('mcFotoArq').value = '';
      atualizarPrevMC();
    });

    document.getElementById('btnSalvarMeuPerfil').addEventListener('click', async () => {
      const nomeNovo = document.getElementById('mcNome').value.trim();
      const matNova = document.getElementById('mcMat').value.trim();
      const err = document.getElementById('mcErro');
      if (!nomeNovo) { err.textContent = 'Informe seu nome.'; return; }
      const fdb = iniciarFirebase();
      if (!fdb) { err.textContent = 'Sem conexão com a nuvem.'; return; }
      try {
        await fdb.collection('cco_usuarios').doc(docIdLogin(sessaoAtual.login)).update({
          nome: nomeNovo,
          matricula: matNova,
          atualizadoEm: new Date().toISOString()
        });
        await salvarFotoIndividualNuvem(matNova, sessaoAtual.login, fotoMinha);
        sessaoAtual.nome = nomeNovo;
        sessaoAtual.matricula = matNova;
        gravarSessao(sessaoAtual, !!localStorage.getItem(CHAVE_SESSAO));
        aplicarPerfilNaTela();
        if (window.ccoHooks && typeof window.ccoHooks.sincronizarUsuarioEfetivo === 'function') {
          window.ccoHooks.sincronizarUsuarioEfetivo({
            login: sessaoAtual.login,
            nome: nomeNovo,
            nomeCompleto: sessaoAtual.nomeCompleto || nomeNovo,
            matricula: matNova,
            foto: fotoMinha,
            perfil: sessaoAtual.perfil,
            status: 'ativo'
          }, true);
        }
        err.textContent = '';
        toastAuth('Perfil, matrícula e foto atualizados e sincronizados no Efetivo!');
      } catch (e) {
        err.textContent = 'Erro ao salvar: ' + e.message;
      }
    });

    document.getElementById('btnSalvarMinhaSenha').addEventListener('click', async () => {
      const atual = document.getElementById('msAtual').value;
      const n1 = document.getElementById('msNova1').value;
      const n2 = document.getElementById('msNova2').value;
      const err = document.getElementById('msErro');
      if (hashSenha(sessaoAtual.login, atual) !== sessaoAtual.senhaHash) {
        err.textContent = 'A senha atual está incorreta.';
        return;
      }
      if (n1.length < 4) {
        err.textContent = 'A nova senha deve ter pelo menos 4 caracteres.';
        return;
      }
      if (n1 !== n2) {
        err.textContent = 'A confirmação não confere com a nova senha.';
        return;
      }
      const fdb = iniciarFirebase();
      if (!fdb) { err.textContent = 'Sem conexão com a nuvem para alterar a senha.'; return; }
      const novoHash = hashSenha(sessaoAtual.login, n1);
      try {
        await fdb.collection('cco_usuarios').doc(docIdLogin(sessaoAtual.login)).update({
          senhaHash: novoHash,
          atualizadoEm: new Date().toISOString()
        });
        sessaoAtual.senhaHash = novoHash;
        gravarSessao(sessaoAtual, !!localStorage.getItem(CHAVE_SESSAO));
        document.getElementById('msAtual').value = '';
        document.getElementById('msNova1').value = '';
        document.getElementById('msNova2').value = '';
        err.textContent = '';
        toastAuth('Sua senha foi alterada com sucesso!');
      } catch (e) {
        err.textContent = 'Erro ao salvar na nuvem: ' + e.message;
      }
    });
  }

  function renderConteudoModalUsuarios() {
    const corpo = document.getElementById('modalAuthCorpo');
    if (!corpo) return;
    const souMestre = isAdminMestre();
    const pendentes = listaUsuarios.filter((u) => u.status === 'pendente');
    const outros = listaUsuarios.filter((u) => u.status !== 'pendente');

    const fotoCardHtml = (u, cls) => {
      const ft = u.foto || resolverFotoUsuario(u.matricula, u.login);
      if (ft) {
        return '<img class="' + cls + '" src="' + esc(ft) + '" alt="" data-usr-zoom="' + esc(u.login) + '" title="Clique para ampliar a foto do GCM">';
      }
      return '<div class="' + cls + ' sem-foto">' + esc(iniciaisTexto(u.nomeCompleto || u.nome)) + '</div>';
    };

    const htmlPend = pendentes.length
      ? pendentes.map((u) =>
        '<div class="usr-card pendente">' +
          fotoCardHtml(u, 'usr-foto-pend') +
          '<div class="usr-info">' +
            '<b>' + esc(u.nomeCompleto || u.nome) + '</b> <span class="badge-sit">Pendente</span>' +
            (u.nomeCompleto && u.nome && u.nomeCompleto !== u.nome ? '<div class="sub">Nome de Guerra: <b>' + esc(u.nome) + '</b></div>' : '') +
            '<div class="sub">Login: <b>' + esc(u.login) + '</b>' + (u.matricula ? ' · Mat./Provisório: <b>' + esc(u.matricula) + '</b>' : ' · Sem matrícula') + '</div>' +
            (u.email ? '<div class="sub">E-mail: <b>' + esc(u.email) + '</b>' + (u.emailConfirmacaoEnviado ? ' <span class="badge st-operacao">E-mail enviado</span>' : '') + '</div>' : '') +
            '<div class="sub">Pediu perfil: <b>' + esc(rotuloPerfil(u.perfil)) + '</b> · Clique na foto para ampliar</div>' +
          '</div>' +
          '<div class="usr-acoes">' +
            '<select class="usr-sel-perfil" data-pend-perfil="' + esc(u.login) + '">' +
              '<option value="visualizador"' + (u.perfil === 'visualizador' ? ' selected' : '') + '>Visualizador (Consulta)</option>' +
              '<option value="operador"' + (u.perfil === 'operador' ? ' selected' : '') + '>Operador / Plantão</option>' +
              (souMestre ? '<option value="admin"' + (u.perfil === 'admin' ? ' selected' : '') + '>Administrador Auxiliar</option>' : '') +
            '</select>' +
            '<button type="button" class="btn btn-mini btn-primario" data-usr-acao="aprovar" data-login="' + esc(u.login) + '">Aprovar</button>' +
            '<button type="button" class="btn btn-mini btn-perigo" data-usr-acao="excluir" data-login="' + esc(u.login) + '">Recusar</button>' +
          '</div>' +
        '</div>'
      ).join('')
      : '<div class="card-meta">Nenhum cadastro aguardando aprovação.</div>';

    const htmlAtivos = outros.map((u) => {
      const souEu = normalizarLogin(u.login) === normalizarLogin(sessaoAtual.login);
      const alvoMestre = isUsuarioMestre(u);
      const alvoAdmin = u.perfil === 'admin';
      const bloq = u.status === 'bloqueado';
      const podeGerenciarAlvo = !alvoMestre && (!alvoAdmin || souMestre);
      return '<div class="usr-card' + (bloq ? ' bloqueado' : '') + '">' +
        fotoCardHtml(u, 'usr-foto-cad') +
        '<div class="usr-info"><b>' + esc(u.nomeCompleto || u.nome) + (souEu ? ' (Você)' : '') + '</b> ' +
          '<span class="badge ' + (bloq ? 'st-baixada' : (alvoMestre ? 'st-mestre' : (alvoAdmin ? 'st-manutencao' : (u.perfil === 'operador' ? 'st-operacao' : 'st-disponivel')))) + '">' +
          esc(bloq ? 'Bloqueado' : rotuloPerfil(u.perfil, u.login)) + '</span>' +
          (u.nomeCompleto && u.nome && u.nomeCompleto !== u.nome ? '<div class="sub">Guerra: <b>' + esc(u.nome) + '</b></div>' : '') +
          '<div class="sub">Login: <b>' + esc(u.login) + '</b> · Matrícula: <b>' + esc(u.matricula || 'não vinculada') + '</b></div>' +
          (u.email ? '<div class="sub">E-mail: <b>' + esc(u.email) + '</b></div>' : '') + '</div>' +
        '<div class="usr-acoes">' +
          ((souEu || !podeGerenciarAlvo) ? '' :
            '<select class="usr-sel-perfil" data-usr-perfil="' + esc(u.login) + '">' +
              '<option value="operador"' + (u.perfil === 'operador' ? ' selected' : '') + '>Operador</option>' +
              '<option value="visualizador"' + (u.perfil === 'visualizador' ? ' selected' : '') + '>Visualizador</option>' +
              (souMestre ? '<option value="admin"' + (u.perfil === 'admin' ? ' selected' : '') + '>Administrador Auxiliar</option>' : '') +
            '</select>') +
          ((souEu || podeGerenciarAlvo)
            ? '<button type="button" class="btn btn-mini" data-usr-acao="vincular" data-login="' + esc(u.login) + '">Matrícula / Foto</button>' +
              '<button type="button" class="btn btn-mini" data-usr-acao="resetar" data-login="' + esc(u.login) + '">Nova senha</button>'
            : '<span class="card-meta">Protegido (Admin Mestre)</span>') +
          ((souEu || !podeGerenciarAlvo) ? '' :
            '<button type="button" class="btn btn-mini" data-usr-acao="alternar-bloq" data-login="' + esc(u.login) + '">' + (bloq ? 'Desbloquear' : 'Bloquear') + '</button>' +
            '<button type="button" class="btn btn-mini btn-perigo" data-usr-acao="excluir" data-login="' + esc(u.login) + '">Excluir</button>') +
        '</div>' +
      '</div>';
    }).join('');

    const secaoEmailMestre = souMestre
      ? ('<div class="usr-secao">' +
          '<h3>E-mail Automático de Confirmação e Aprovação (Exclusivo Admin Mestre) ' +
            (configAuth.emailAtivo && configAuth.emailServiceId && configAuth.emailTemplateId && configAuth.emailPublicKey
              ? '<span class="badge st-operacao">ATIVADO</span>'
              : '<span class="badge st-manutencao">DESATIVADO (FALTA CONFIGURAR)</span>') +
          '</h3>' +
          '<p class="card-meta">Credenciais protegidas: somente o <b>Admin Mestre (admin)</b> visualiza e altera a integração com o <b>EmailJS</b>.</p>' +
          '<label class="login-check" style="margin:6px 0">' +
            '<input type="checkbox" id="chkEmailAtivo"' + (configAuth.emailAtivo ? ' checked' : '') + '> ' +
            'Ativar envio automático de e-mail na inscrição e na aprovação' +
          '</label>' +
          '<div class="grade-2">' +
            '<div><label for="cfgEmailService">Service ID (EmailJS)</label><input type="text" id="cfgEmailService" value="' + esc(configAuth.emailServiceId) + '" placeholder="Ex.: service_abc1234"></div>' +
            '<div><label for="cfgEmailTemplate">Template ID (EmailJS)</label><input type="text" id="cfgEmailTemplate" value="' + esc(configAuth.emailTemplateId) + '" placeholder="Ex.: template_xyz5678"></div>' +
          '</div>' +
          '<div class="grade-2">' +
            '<div><label for="cfgEmailKey">Public Key (EmailJS)</label><input type="text" id="cfgEmailKey" value="' + esc(configAuth.emailPublicKey) + '" placeholder="Ex.: AbCdEfGhIjKlMnOp"></div>' +
            '<div><label for="cfgEmailRemetente">Nome do remetente</label><input type="text" id="cfgEmailRemetente" value="' + esc(configAuth.emailRemetente) + '" placeholder="CCO — GCM Valparaíso de Goiás"></div>' +
          '</div>' +
          '<div class="card-meta" style="margin-top:6px">No modelo (Template) do EmailJS, use: <b>Para (To Email):</b> <code>{{to_email}}</code> · <b>Assunto:</b> <code>{{subject}}</code> · <b>Corpo:</b> <code>{{mensagem}}</code></div>' +
          '<div style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap;align-items:center">' +
            '<button type="button" class="btn btn-primario btn-mini" id="btnSalvarCfgEmail">Salvar configuração de e-mail</button>' +
            '<button type="button" class="btn btn-mini" id="btnTestarCfgEmail">Testar envio de e-mail</button>' +
            '<span id="cfgEmailStatus" class="card-meta"></span>' +
          '</div>' +
        '</div>')
      : '';

    corpo.innerHTML =
      '<div class="usr-secao">' +
        '<h3>Pedidos de cadastro (' + pendentes.length + ')</h3>' +
        htmlPend +
        (souMestre
          ? '<label class="login-check" style="margin-top:10px">' +
              '<input type="checkbox" id="chkAutoAprovar"' + (configAuth.autoAprovar ? ' checked' : '') + '> ' +
              'Aprovar novos cadastros automaticamente (exclusivo Admin Mestre)' +
            '</label>'
          : '') +
      '</div>' +
      '<div class="usr-secao">' +
        '<h3>Cadastrar novo usuário direto</h3>' +
        '<div class="grade-2">' +
          '<input type="text" id="nuNome" placeholder="Nome de guerra (ex.: GCM Silva)">' +
          '<input type="text" id="nuMatricula" list="dlEfetivoNU" placeholder="Matrícula (vínculo Efetivo/Frota)">' +
        '</div>' + opcoesEfetivoDatalist('dlEfetivoNU') +
        '<div class="grade-2" style="margin-top:6px">' +
          '<input type="text" id="nuLogin" placeholder="Login de acesso (ex.: silva ou 2001)">' +
          '<input type="password" id="nuSenha" placeholder="Senha inicial (mín. 4 dígitos)">' +
        '</div>' +
        (souMestre ? '<div style="margin-top:6px"><input type="email" id="nuEmail" placeholder="E-mail do integrante (opcional — Gmail, Outlook ou institucional)"></div>' : '') +
        '<div style="margin-top:6px">' +
          '<select id="nuPerfil">' +
            '<option value="visualizador">Visualizador / Consulta (padrão seguro)</option>' +
            '<option value="operador">Operador / Plantão (rotina operacional)</option>' +
            (souMestre ? '<option value="admin">Administrador Auxiliar (gerencia operadores/visualizadores)</option>' : '') +
          '</select>' +
        '</div>' +
        '<div style="margin-top:8px;display:flex;gap:8px;align-items:center">' +
          '<button type="button" class="btn btn-primario btn-mini" id="btnCriarUsuarioDireto">Criar usuário ativo</button>' +
          '<span id="nuErro" class="motivo"></span>' +
        '</div>' +
      '</div>' +
      secaoEmailMestre +
      '<div class="usr-secao">' +
        '<h3>Usuários cadastrados (' + outros.length + ')</h3>' +
        (htmlAtivos || '<div class="card-meta">Nenhum usuário cadastrado.</div>') +
      '</div>';

    // Liga eventos do modal de usuários
    const chkAuto = document.getElementById('chkAutoAprovar');
    if (chkAuto) {
      chkAuto.addEventListener('change', async () => {
        if (!isAdminMestre()) { toastAuth('Somente o Admin Mestre pode alterar esta opção.', true); return; }
        const fdb = iniciarFirebase();
        if (!fdb) return;
        try {
          await fdb.collection('cco_config_auth').doc('geral').set({ autoAprovar: chkAuto.checked }, { merge: true });
          toastAuth(chkAuto.checked ? 'Auto-aprovação LIGADA.' : 'Auto-aprovação DESLIGADA (mais seguro).');
        } catch (e) {
          toastAuth('Erro ao salvar configuração: ' + e.message, true);
        }
      });
    }

    const btnCriar = document.getElementById('btnCriarUsuarioDireto');
    if (btnCriar) {
      btnCriar.addEventListener('click', async () => {
        const nome = document.getElementById('nuNome').value.trim();
        const matricula = document.getElementById('nuMatricula').value.trim();
        const emailNu = document.getElementById('nuEmail') ? document.getElementById('nuEmail').value.trim().toLowerCase() : '';
        const login = normalizarLogin(document.getElementById('nuLogin').value);
        const senha = document.getElementById('nuSenha').value;
        const perfil = document.getElementById('nuPerfil').value;
        const err = document.getElementById('nuErro');
        if (perfil === 'admin' && !isAdminMestre()) { err.textContent = 'Somente o Admin Mestre pode criar outro Administrador.'; return; }
        if (emailNu && !emailValido(emailNu)) { err.textContent = 'Informe um e-mail válido ou deixe em branco.'; return; }
        if (!nome) { err.textContent = 'Informe o nome.'; return; }
        if (login.length < 3 || !/^[a-z0-9._-]+$/.test(login)) { err.textContent = 'Login deve ter mín. 3 caracteres (letras, números, . _ -).'; return; }
        if (senha.length < 4) { err.textContent = 'Senha deve ter pelo menos 4 caracteres.'; return; }
        if (listaUsuarios.some((u) => normalizarLogin(u.login) === login)) { err.textContent = 'Este login já existe.'; return; }
        const fdb = iniciarFirebase();
        if (!fdb) { err.textContent = 'Sem conexão com a nuvem.'; return; }
        try {
          const novoDireto = {
            login,
            nome,
            nomeCompleto: nome,
            email: emailNu,
            matricula,
            foto: '',
            perfil,
            status: 'ativo',
            senhaHash: hashSenha(login, senha),
            criadoEm: new Date().toISOString()
          };
          await fdb.collection('cco_usuarios').doc(docIdLogin(login)).set(novoDireto);
          if (window.ccoHooks && typeof window.ccoHooks.sincronizarUsuarioEfetivo === 'function') {
            window.ccoHooks.sincronizarUsuarioEfetivo(novoDireto, true);
          }
          toastAuth('Usuário ' + login + ' criado e incluído no Efetivo!');
        } catch (e) {
          err.textContent = 'Erro: ' + e.message;
        }
      });
    }

    const lerCfgEmailForm = () => ({
      emailAtivo: !!(document.getElementById('chkEmailAtivo') && document.getElementById('chkEmailAtivo').checked),
      emailServiceId: (document.getElementById('cfgEmailService') ? document.getElementById('cfgEmailService').value.trim() : ''),
      emailTemplateId: (document.getElementById('cfgEmailTemplate') ? document.getElementById('cfgEmailTemplate').value.trim() : ''),
      emailPublicKey: (document.getElementById('cfgEmailKey') ? document.getElementById('cfgEmailKey').value.trim() : ''),
      emailRemetente: (document.getElementById('cfgEmailRemetente') ? document.getElementById('cfgEmailRemetente').value.trim() : '') || 'CCO — GCM Valparaíso de Goiás'
    });

    const btnSalvarEmail = document.getElementById('btnSalvarCfgEmail');
    if (btnSalvarEmail) {
      btnSalvarEmail.addEventListener('click', async () => {
        if (!isAdminMestre()) { toastAuth('Acesso restrito ao Admin Mestre.', true); return; }
        const fdb = iniciarFirebase();
        const st = document.getElementById('cfgEmailStatus');
        if (!fdb) { if (st) st.textContent = 'Sem conexão com a nuvem.'; return; }
        const cfgN = lerCfgEmailForm();
        if (cfgN.emailAtivo && (!cfgN.emailServiceId || !cfgN.emailTemplateId || !cfgN.emailPublicKey)) {
          if (st) st.textContent = 'Preencha Service ID, Template ID e Public Key para ativar.';
          return;
        }
        try {
          await fdb.collection('cco_config_auth').doc('geral').set(cfgN, { merge: true });
          Object.assign(configAuth, cfgN);
          if (st) st.textContent = cfgN.emailAtivo ? 'Configuração salva e envio automático ATIVADO!' : 'Configuração salva (envio automático desativado).';
          toastAuth('Configuração de e-mail automático salva!');
        } catch (e) {
          if (st) st.textContent = 'Erro ao salvar: ' + e.message;
        }
      });
    }

    const btnTestarEmail = document.getElementById('btnTestarCfgEmail');
    if (btnTestarEmail) {
      btnTestarEmail.addEventListener('click', async () => {
        const st = document.getElementById('cfgEmailStatus');
        const cfgT = Object.assign(lerCfgEmailForm(), { emailAtivo: true });
        if (!cfgT.emailServiceId || !cfgT.emailTemplateId || !cfgT.emailPublicKey) {
          if (st) st.textContent = 'Preencha Service ID, Template ID e Public Key antes de testar.';
          return;
        }
        const dest = prompt('Digite o e-mail para receber o teste (ex.: seu Gmail):');
        if (!dest) return;
        if (!emailValido(dest)) { toastAuth('E-mail inválido.', true); return; }
        if (st) st.textContent = 'Enviando e-mail de teste...';
        const msgTeste = montarCorpoEmailInstitucional({
          tituloFaixa: 'COMPROVANTE DE TESTE — COMUNICAÇÃO OFICIAL DO CCO',
          nomeCompleto: sessaoAtual.nomeCompleto || sessaoAtual.nome || 'Administrador CCO',
          nome: sessaoAtual.nome || 'Admin',
          introducao: 'Este é um comunicado de verificação técnica confirmando que o serviço de notificações institucionais por e-mail do Sistema CCO — Guarda Civil Municipal de Valparaíso de Goiás encontra-se devidamente configurado e operacional.',
          login: sessaoAtual.login,
          matricula: sessaoAtual.matricula || 'Administrador',
          perfil: 'Administrador',
          situacao: 'SERVIÇO DE NOTIFICAÇÕES ATIVO E OPERACIONAL',
          orientacao: 'A partir deste momento, todas as solicitações de cadastro e liberações de acesso realizadas no sistema CCO serão notificadas automaticamente aos respectivos integrantes.'
        });
        const res = await enviarEmailAutomaticoCCO(cfgT, {
          to_email: dest.trim(),
          to_name: sessaoAtual.nomeCompleto || sessaoAtual.nome || 'Administrador',
          subject: 'Teste de Comunicação Oficial — CCO | GCM Valparaíso de Goiás',
          status_titulo: 'Serviço Institucional Ativo',
          mensagem: msgTeste,
          login: sessaoAtual.login,
          matricula: sessaoAtual.matricula || 'Admin',
          perfil: 'Administrador'
        });
        if (res.ok) {
          if (st) st.textContent = 'Teste enviado com sucesso para ' + dest.trim() + '! Confira a caixa de entrada (ou spam).';
          toastAuth('E-mail de teste enviado para ' + dest.trim() + '!');
        } else {
          if (st) st.textContent = 'Falha no envio: ' + (res.erro || res.motivo);
          toastAuth('Falha ao enviar e-mail de teste: ' + (res.erro || res.motivo), true);
        }
      });
    }

    corpo.querySelectorAll('[data-usr-perfil]').forEach((sel) => {
      sel.addEventListener('change', async () => {
        const login = sel.dataset.usrPerfil;
        const alvo = listaUsuarios.find((u) => normalizarLogin(u.login) === normalizarLogin(login));
        if (!alvo || isUsuarioMestre(alvo)) { toastAuth('A conta Admin Mestre não pode ser alterada.', true); renderConteudoModalUsuarios(); return; }
        if ((alvo.perfil === 'admin' || sel.value === 'admin') && !isAdminMestre()) {
          toastAuth('Somente o Admin Mestre pode promover ou alterar Administradores.', true);
          renderConteudoModalUsuarios();
          return;
        }
        const fdb = iniciarFirebase();
        if (!fdb) return;
        try {
          await fdb.collection('cco_usuarios').doc(docIdLogin(login)).update({ perfil: sel.value });
          toastAuth('Perfil de ' + login + ' alterado para ' + rotuloPerfil(sel.value, login) + '.');
        } catch (e) {
          toastAuth('Erro ao alterar perfil: ' + e.message, true);
        }
      });
    });

    corpo.querySelectorAll('[data-usr-acao]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const acao = btn.dataset.usrAcao;
        const login = btn.dataset.login;
        const fdb = iniciarFirebase();
        if (!fdb) return;
        const ref = fdb.collection('cco_usuarios').doc(docIdLogin(login));
        const usr = listaUsuarios.find((u) => normalizarLogin(u.login) === normalizarLogin(login));
        if (!usr) return;
        if (isUsuarioMestre(usr) && acao !== 'vincular' && acao !== 'resetar') {
          toastAuth('A conta Admin Mestre é protegida.', true);
          return;
        }
        if (usr.perfil === 'admin' && !isAdminMestre()) {
          toastAuth('Somente o Admin Mestre pode gerenciar contas de Administrador.', true);
          return;
        }

        if (acao === 'aprovar') {
          const sel = corpo.querySelector('[data-pend-perfil="' + login + '"]');
          let perfilFinal = sel ? sel.value : usr.perfil;
          if (perfilFinal === 'admin' && !isAdminMestre()) perfilFinal = 'operador';
          await ref.update({ status: 'ativo', perfil: perfilFinal });
          const ftUsr = usr.foto || resolverFotoUsuario(usr.matricula, usr.login);
          if (window.ccoHooks && typeof window.ccoHooks.sincronizarUsuarioEfetivo === 'function') {
            window.ccoHooks.sincronizarUsuarioEfetivo(Object.assign({}, usr, {
              status: 'ativo',
              perfil: perfilFinal,
              foto: ftUsr
            }), true);
          } else if (ftUsr && usr.matricula && window.ccoHooks && typeof window.ccoHooks.aplicarFotoEfetivo === 'function') {
            window.ccoHooks.aplicarFotoEfetivo(usr.matricula, ftUsr);
          }
          let avisoEmailAp = '';
          if (usr.email && configAuth.emailAtivo) {
            const msgAprovacao = montarCorpoEmailInstitucional({
              tituloFaixa: 'NOTIFICAÇÃO OFICIAL — CADASTRO VALIDADO E ACESSO LIBERADO',
              nomeCompleto: usr.nomeCompleto || usr.nome,
              nome: usr.nome || usr.login,
              introducao: 'Informamos que a sua solicitação de cadastro individual no Sistema do Centro de Controle Operacional (CCO) da Guarda Civil Municipal de Valparaíso de Goiás foi devidamente analisada, validada e APROVADA pela Administração.',
              login: usr.login,
              matricula: usr.matricula || 'Não informada',
              perfil: rotuloPerfil(perfilFinal),
              situacao: 'CADASTRO APROVADO — ACESSO ATIVO E LIBERADO',
              orientacao: 'INSTRUÇÕES DE ACESSO: Você já pode acessar o sistema CCO utilizando o login informado acima e a senha pessoal definida no ato da sua inscrição.'
            });
            const resAp = await enviarEmailAutomaticoCCO(configAuth, {
              to_email: usr.email,
              to_name: usr.nomeCompleto || usr.nome,
              subject: 'Acesso Oficialmente Aprovado — CCO | GCM Valparaíso de Goiás',
              status_titulo: 'Cadastro Validado e Acesso Liberado',
              mensagem: msgAprovacao,
              login: usr.login,
              matricula: usr.matricula || 'Não informada',
              perfil: rotuloPerfil(perfilFinal)
            });
            if (resAp.ok) {
              avisoEmailAp = ' E-mail de aprovação enviado para ' + usr.email + '.';
              try { await ref.update({ emailAprovacaoEnviado: true }); } catch (eUp) { /* segue */ }
            }
          }
          toastAuth('Acesso liberado e efetivo sincronizado para ' + (usr.nomeCompleto || usr.nome) + ' (' + rotuloPerfil(perfilFinal) + ')!' + avisoEmailAp);
        } else if (acao === 'alternar-bloq') {
          const novoStatus = usr.status === 'bloqueado' ? 'ativo' : 'bloqueado';
          await ref.update({ status: novoStatus });
          toastAuth(novoStatus === 'bloqueado' ? 'Usuário ' + login + ' bloqueado.' : 'Usuário ' + login + ' desbloqueado.');
        } else if (acao === 'vincular') {
          modalUsuariosAberto = false;
          abrirModalEditarUsuarioPerfil(usr, true);
        } else if (acao === 'resetar') {
          const nova = prompt('Digite a nova senha para ' + usr.nome + ' (' + login + ') — mínimo 4 caracteres:');
          if (nova == null) return;
          if (nova.length < 4) { toastAuth('A senha precisa ter pelo menos 4 caracteres.', true); return; }
          const novoHash = hashSenha(login, nova);
          await ref.update({ senhaHash: novoHash, atualizadoEm: new Date().toISOString() });
          if (normalizarLogin(login) === normalizarLogin(sessaoAtual.login)) {
            sessaoAtual.senhaHash = novoHash;
            gravarSessao(sessaoAtual, !!localStorage.getItem(CHAVE_SESSAO));
          }
          toastAuth('Senha de ' + login + ' redefinida com sucesso!');
        } else if (acao === 'excluir') {
          if (!confirm('Tem certeza que deseja excluir o usuário "' + (usr.nomeCompleto || usr.nome) + '" (' + login + ')?')) return;
          await ref.delete();
          try { await fdb.collection('cco_fotos').doc(chaveFoto(chaveFotoUsuario(login))).delete(); } catch (e) { /* ignora */ }
          toastAuth('Usuário ' + login + ' removido.');
        }
      });
    });

    corpo.querySelectorAll('[data-usr-zoom]').forEach((imgEl) => {
      imgEl.addEventListener('click', () => {
        const lg = imgEl.dataset.usrZoom;
        const u = listaUsuarios.find((x) => normalizarLogin(x.login) === normalizarLogin(lg));
        if (!u) return;
        const ft = u.foto || resolverFotoUsuario(u.matricula, u.login);
        const sub = 'Nome de Guerra: ' + (u.nome || '-') + ' | Login: ' + u.login + ' | Matrícula/Provisório: ' + (u.matricula || 'não informada') + ' | Perfil: ' + rotuloPerfil(u.perfil);
        abrirZoomFoto(ft, u.nomeCompleto || u.nome || u.login, sub);
      });
    });
  }

  function abrirModalUsuarios() {
    if (!sessaoAtual || sessaoAtual.perfil !== 'admin') {
      toastAuth('Apenas o Administrador pode gerenciar usuários.', true);
      return;
    }
    modalUsuariosAberto = true;
    abrirModalAuth('Gerenciar Usuários do CCO', '', [{ rotulo: 'Fechar', fn: fecharModalAuth }]);
    renderConteudoModalUsuarios();
  }

  window.ccoAuth = {
    perfil() { return sessaoAtual ? sessaoAtual.perfil : 'visualizador'; },
    ehAdmin() { return !!(sessaoAtual && sessaoAtual.perfil === 'admin'); },
    ehAdminMestre() { return isAdminMestre(); },
    ehOperadorPlantao() { return !!(sessaoAtual && plantaoAtivoEhMeu); },
    definirPlantaoAtivoMeu(ativo) {
      const novo = !!(sessaoAtual && ativo);
      if (plantaoAtivoEhMeu !== novo) {
        plantaoAtivoEhMeu = novo;
        aplicarPerfilNaTela();
      } else {
        document.body.classList.toggle('modo-operador-plantao', novo);
      }
    },
    somenteLeitura() { return !sessaoAtual || (sessaoAtual.perfil === 'visualizador' && !plantaoAtivoEhMeu); },
    usuarioAtual() {
      return sessaoAtual ? Object.assign({}, sessaoAtual) : { login: '', nome: '', matricula: '', perfil: 'visualizador' };
    },
    listarUsuarios() { return listaUsuarios.slice(); },
    fotoPorIdentificacao(matricula, login) { return resolverFotoUsuario(matricula, login); },
    redimensionarFoto(arq) { return redimensionarFotoAuth(arq); },
    capturarFotoCamera(inputFallback) { return capturarFotoCamera(inputFallback); },
    abrirZoomFoto(foto, titulo, subtitulo) { return abrirZoomFoto(foto, titulo, subtitulo); },
    salvarFotoIndividual(matricula, login, dataUrl) { return salvarFotoIndividualNuvem(matricula, login, dataUrl); },
    async atualizarVinculoUsuario(login, matricula, foto, nome, nomeCompleto) {
      const l = normalizarLogin(login);
      if (!l) return false;
      const fdb = iniciarFirebase();
      const mat = String(matricula || '').trim();
      const agora = new Date().toISOString();
      if (fdb) {
        try {
          const upd = { matricula: mat, atualizadoEm: agora };
          if (typeof foto === 'string') upd.foto = foto;
          if (nome) upd.nome = nome;
          if (nomeCompleto) upd.nomeCompleto = nomeCompleto;
          await fdb.collection('cco_usuarios').doc(docIdLogin(l)).update(upd);
        } catch (e) { /* usuario pode nao existir */ }
      }
      if (sessaoAtual && normalizarLogin(sessaoAtual.login) === l) {
        if (mat) sessaoAtual.matricula = mat;
        if (nome) sessaoAtual.nome = nome;
        if (nomeCompleto) sessaoAtual.nomeCompleto = nomeCompleto;
        gravarSessao(sessaoAtual, !!localStorage.getItem(CHAVE_SESSAO));
        aplicarPerfilNaTela();
      }
      return true;
    },
    verificarSenhaAtual(senha) {
      if (!sessaoAtual || !sessaoAtual.login || !sessaoAtual.senhaHash) return false;
      return hashSenha(sessaoAtual.login, senha) === sessaoAtual.senhaHash;
    },
    gerarProtocolo(texto) {
      return gerarProtocolo(texto);
    },
    async salvarFotoPlantao(plantaoId, dataUrl, tipo) {
      if (!plantaoId || !dataUrl) return false;
      const sufixo = tipo === 'fim' ? '_fim' : '_ini';
      const chave = 'plt_' + String(plantaoId).trim() + sufixo;
      cacheFotos[chave] = dataUrl;
      ultimoHashFotos[chave] = dataUrl;
      const fdb = iniciarFirebase();
      if (fdb) {
        await fdb.collection('cco_fotos').doc(chaveFoto(chave)).set({
          matricula: chave,
          foto: dataUrl,
          atualizadoEm: new Date().toISOString(),
          clienteId: MEU_CLIENTE_ID,
          seq: ++seqEnvio
        });
      }
      return true;
    },
    fotoPlantao(plantaoId, tipo) {
      if (!plantaoId) return '';
      const idLimpo = String(plantaoId).trim();
      if (tipo === 'fim') {
        return cacheFotos['plt_' + idLimpo + '_fim'] || '';
      }
      return cacheFotos['plt_' + idLimpo + '_ini'] || cacheFotos['plt_' + idLimpo] || '';
    },
    nomeOperador() {
      if (!sessaoAtual) return '';
      const mat = sessaoAtual.matricula ? (' · Mat. ' + sessaoAtual.matricula) : '';
      return sessaoAtual.nome ? (sessaoAtual.nome + ' [' + sessaoAtual.login + mat + ']') : sessaoAtual.login;
    },
    sair() {
      limparSessao();
      location.reload();
    },
    async aguardarLogin() {
      iniciarFirebase();
      await garantirAdminPadrao();

      const tela = document.getElementById('telaLogin');
      const msgErro = document.getElementById('loginErro');
      const msgOk = document.getElementById('loginOk');

      // Tenta reutilizar sessão salva (validando no Firebase se online)
      const salva = lerSessaoSalva();
      if (salva) {
        const usr = await buscarUsuarioPorLogin(salva.login);
        if (usr && usr.status === 'ativo' && usr.senhaHash === salva.senhaHash) {
          sessaoAtual = {
            login: usr.login,
            nome: usr.nome,
            nomeCompleto: usr.nomeCompleto || usr.nome,
            matricula: usr.matricula || '',
            perfil: usr.perfil,
            senhaHash: usr.senhaHash
          };
          if (tela) tela.classList.add('oculto');
          aplicarPerfilNaTela();
          iniciarEscutaUsuarios();
          return sessaoAtual;
        }
        limparSessao();
        if (msgErro) msgErro.textContent = 'Sua sessão expirou ou a conta foi alterada. Entre novamente.';
      }

      if (!tela) {
        sessaoAtual = adminFallback();
        aplicarPerfilNaTela();
        return sessaoAtual;
      }

      tela.classList.remove('oculto');

      return new Promise((resolve) => {
        const abas = tela.querySelectorAll('.login-aba');
        const formEntrar = document.getElementById('formLogin');
        const formCad = document.getElementById('formCadastro');
        const inpLogin = document.getElementById('loginUsuario');
        const inpSenha = document.getElementById('loginSenha');
        const chkManter = document.getElementById('loginManter');

        function trocarAba(qual) {
          abas.forEach((b) => b.classList.toggle('ativa', b.dataset.loginAba === qual));
          formEntrar.classList.toggle('oculto', qual !== 'entrar');
          formCad.classList.toggle('oculto', qual !== 'cadastrar');
          if (msgErro) msgErro.textContent = '';
          if (msgOk) msgOk.textContent = '';
        }

        abas.forEach((b) => b.addEventListener('click', () => trocarAba(b.dataset.loginAba)));
        setTimeout(() => { if (inpLogin) inpLogin.focus(); }, 100);

        // ---- Login ----
        formEntrar.addEventListener('submit', async (ev) => {
          ev.preventDefault();
          if (msgErro) msgErro.textContent = '';
          if (msgOk) msgOk.textContent = '';
          const login = normalizarLogin(inpLogin.value);
          const senha = inpSenha.value || '';
          if (!login || !senha) {
            msgErro.textContent = 'Preencha seu login e sua senha.';
            return;
          }
          const btnSubmit = formEntrar.querySelector('button[type="submit"]');
          if (btnSubmit) { btnSubmit.disabled = true; btnSubmit.textContent = 'Verificando...'; }

          try {
            const usr = await buscarUsuarioPorLogin(login);
            if (!usr) {
              msgErro.textContent = 'Usuário não encontrado. Verifique o login ou clique em "Criar conta".';
              return;
            }
            if (usr.senhaHash !== hashSenha(login, senha)) {
              msgErro.textContent = 'Senha incorreta.';
              inpSenha.select();
              return;
            }
            if (usr.status === 'pendente') {
              msgErro.textContent = 'Seu cadastro ainda aguarda aprovação do Administrador do CCO.';
              return;
            }
            if (usr.status !== 'ativo') {
              msgErro.textContent = 'Esta conta está bloqueada. Procure o Administrador do CCO.';
              return;
            }
            sessaoAtual = {
              login: usr.login,
              nome: usr.nome,
              nomeCompleto: usr.nomeCompleto || usr.nome,
              matricula: usr.matricula || '',
              perfil: usr.perfil,
              senhaHash: usr.senhaHash
            };
            gravarSessao(sessaoAtual, !!(chkManter && chkManter.checked));
            tela.classList.add('oculto');
            aplicarPerfilNaTela();
            setTimeout(ajustarAlturaViewportMobile, 120);
            iniciarEscutaUsuarios();
            resolve(sessaoAtual);
          } finally {
            if (btnSubmit) { btnSubmit.disabled = false; btnSubmit.textContent = 'Entrar no CCO'; }
          }
        });

        // ---- Foto obrigatoria no Auto-cadastro (Camera ou Galeria) ----
        let fotoCadastro = '';
        const cadFotoBox = document.getElementById('cadFotoBox');
        const cadFotoStatus = document.getElementById('cadFotoStatus');
        const cadFotoArq = document.getElementById('cadFotoArq');
        const cadFotoCam = document.getElementById('cadFotoCam');
        const btnCadCamera = document.getElementById('btnCadCamera');
        const btnCadRemoverFoto = document.getElementById('btnCadRemoverFoto');

        function atualizarPrevFotoCadastro() {
          if (!cadFotoBox) return;
          if (fotoCadastro) {
            cadFotoBox.innerHTML = '<img class="cad-foto-img" src="' + esc(fotoCadastro) + '" alt="Sua foto">';
            if (cadFotoStatus) {
              cadFotoStatus.textContent = 'Foto carregada com sucesso! (Clique na foto para conferir.)';
              cadFotoStatus.className = 'cad-foto-dica ok';
            }
          } else {
            cadFotoBox.innerHTML = '<div class="cad-foto-vazio">Foto<br>obrigatória</div>';
            if (cadFotoStatus) {
              cadFotoStatus.textContent = 'Tire uma foto do rosto agora ou anexe uma foto sua da galeria.';
              cadFotoStatus.className = 'cad-foto-dica';
            }
          }
        }
        atualizarPrevFotoCadastro();

        if (cadFotoBox) {
          cadFotoBox.addEventListener('click', () => {
            if (fotoCadastro) abrirZoomFoto(fotoCadastro, 'Prévia da sua foto de cadastro', 'Esta é a foto que o Administrador verá para aprovar seu acesso.');
          });
        }
        if (cadFotoArq) {
          cadFotoArq.addEventListener('change', async (ev) => {
            const arq = ev.target.files && ev.target.files[0];
            if (!arq) return;
            try {
              fotoCadastro = await redimensionarFotoAuth(arq);
              atualizarPrevFotoCadastro();
              if (msgErro) msgErro.textContent = '';
            } catch (e) {
              if (msgErro) msgErro.textContent = e.message;
              ev.target.value = '';
            }
          });
        }
        if (btnCadCamera) {
          btnCadCamera.addEventListener('click', async () => {
            const cap = await capturarFotoCamera(cadFotoCam);
            if (cap) {
              fotoCadastro = cap;
              atualizarPrevFotoCadastro();
              if (msgErro) msgErro.textContent = '';
            }
          });
        }
        if (btnCadRemoverFoto) {
          btnCadRemoverFoto.addEventListener('click', () => {
            fotoCadastro = '';
            if (cadFotoArq) cadFotoArq.value = '';
            if (cadFotoCam) cadFotoCam.value = '';
            atualizarPrevFotoCadastro();
          });
        }

        // ---- Auto-cadastro (Criar minha conta) ----
        formCad.addEventListener('submit', async (ev) => {
          ev.preventDefault();
          if (msgErro) msgErro.textContent = '';
          if (msgOk) msgOk.textContent = '';

          const nomeCompleto = (document.getElementById('cadNomeCompleto') ? document.getElementById('cadNomeCompleto').value.trim() : '');
          const nome = document.getElementById('cadNome').value.trim();
          const emailCad = (document.getElementById('cadEmail') ? document.getElementById('cadEmail').value.trim().toLowerCase() : '');
          const matricula = (document.getElementById('cadMatricula') ? document.getElementById('cadMatricula').value.trim() : '');
          const login = normalizarLogin(document.getElementById('cadLogin').value);
          const perfil = 'visualizador'; // Todo auto-cadastro inicia estritamente como Visualizador; Admin promove a Operador
          const s1 = document.getElementById('cadSenha1').value || '';
          const s2 = document.getElementById('cadSenha2').value || '';

          if (!fotoCadastro) {
            msgErro.textContent = 'A foto de identificação é obrigatória. Tire uma foto agora pela câmera ou anexe uma foto da galeria.';
            if (cadFotoBox) cadFotoBox.scrollIntoView({ behavior: 'smooth', block: 'center' });
            return;
          }
          if (nomeCompleto.length < 3) { msgErro.textContent = 'Digite seu Nome Completo.'; return; }
          if (nome.length < 2) { msgErro.textContent = 'Digite seu Nome de Guerra.'; return; }
          if (!emailValido(emailCad)) { msgErro.textContent = 'Digite um endereço de e-mail válido (ex.: seu.nome@gmail.com) para confirmação da inscrição.'; return; }
          if (login.length < 3 || !/^[a-z0-9._-]+$/.test(login)) {
            msgErro.textContent = 'O login de acesso deve ter pelo menos 3 caracteres (somente letras, números, ponto, hífen ou _).';
            return;
          }
          if (s1.length < 4) { msgErro.textContent = 'A senha deve ter pelo menos 4 caracteres.'; return; }
          if (s1 !== s2) { msgErro.textContent = 'As duas senhas não conferem.'; return; }

          const fdb = iniciarFirebase();
          if (!fdb) {
            msgErro.textContent = 'Sem internet para criar conta agora. Conecte-se e tente novamente.';
            return;
          }

          const btnCad = formCad.querySelector('button[type="submit"]');
          if (btnCad) { btnCad.disabled = true; btnCad.textContent = 'Enviando cadastro e foto...'; }

          try {
            const ref = fdb.collection('cco_usuarios').doc(docIdLogin(login));
            const existe = await comTimeout(ref.get(), 6000);
            if (existe.exists) {
              msgErro.textContent = 'Este login de acesso já está em uso. Escolha outro ou faça login.';
              return;
            }
            // Lê configuração atual de auto-aprovação e e-mail automático
            let autoAprovar = false;
            let cfgEmailRemota = Object.assign({}, configAuth);
            try {
              const cfg = await comTimeout(fdb.collection('cco_config_auth').doc('geral').get(), 4000);
              if (cfg.exists && cfg.data()) {
                const cd = cfg.data();
                autoAprovar = !!cd.autoAprovar;
                cfgEmailRemota = {
                  emailAtivo: !!cd.emailAtivo,
                  emailServiceId: String(cd.emailServiceId || ''),
                  emailTemplateId: String(cd.emailTemplateId || ''),
                  emailPublicKey: String(cd.emailPublicKey || ''),
                  emailRemetente: String(cd.emailRemetente || 'CCO — GCM Valparaíso de Goiás')
                };
              }
            } catch (e) { /* usa padrão seguro false */ }

            const agora = new Date().toISOString();
            const novoUsuario = {
              login,
              nome,
              nomeCompleto,
              email: emailCad,
              matricula,
              foto: fotoCadastro,
              perfil,
              status: autoAprovar ? 'ativo' : 'pendente',
              emailConfirmacaoEnviado: false,
              senhaHash: hashSenha(login, s1),
              criadoEm: agora
            };
            await comTimeout(ref.set(novoUsuario), 7000);

            // Dispara e-mail automático de confirmação da inscrição (se EmailJS estiver ativado pelo Administrador)
            let emailConfirmado = false;
            if (cfgEmailRemota.emailAtivo && emailValido(emailCad)) {
              try {
                const msgCadastro = montarCorpoEmailInstitucional({
                tituloFaixa: autoAprovar
                  ? 'COMPROVANTE DE CADASTRO — ACESSO CONFIRMADO E LIBERADO'
                  : 'COMPROVANTE DE SOLICITAÇÃO DE CADASTRO — EM ANÁLISE ADMINISTRATIVA',
                nomeCompleto,
                nome,
                introducao: autoAprovar
                  ? 'Confirmamos o recebimento e a validação do seu cadastro individual no Sistema do Centro de Controle Operacional (CCO) da Guarda Civil Municipal de Valparaíso de Goiás. Seu acesso encontra-se ativo e liberado para utilização.'
                  : 'Confirmamos o recebimento da sua solicitação de cadastro individual no Sistema do Centro de Controle Operacional (CCO) da Guarda Civil Municipal de Valparaíso de Goiás.',
                login,
                matricula: matricula || 'Não informada',
                perfil: rotuloPerfil(perfil),
                situacao: autoAprovar
                  ? 'CADASTRO CONFIRMADO E ATIVO'
                  : 'EM ANÁLISE — AGUARDANDO APROVAÇÃO DO ADMINISTRADOR',
                orientacao: autoAprovar
                  ? 'Você já pode acessar o sistema CCO utilizando o login cadastrado acima e a sua senha pessoal.'
                  : 'PRÓXIMOS PASSOS: O seu cadastro e a fotografia de identificação enviada serão analisados pela administração do CCO. Assim que a conferência for concluída e seu acesso for aprovado, você receberá uma nova notificação oficial neste mesmo endereço de e-mail.'
              });
              const resEmail = await enviarEmailAutomaticoCCO(cfgEmailRemota, {
                to_email: emailCad,
                to_name: nomeCompleto,
                subject: autoAprovar
                  ? 'Cadastro Confirmado e Liberado — CCO | GCM Valparaíso de Goiás'
                  : 'Confirmação de Solicitação de Cadastro — CCO | GCM Valparaíso de Goiás',
                status_titulo: autoAprovar ? 'Cadastro Confirmado e Ativo' : 'Solicitação Recebida — Em Análise',
                mensagem: msgCadastro,
                login,
                matricula: matricula || 'Não informada',
                perfil: rotuloPerfil(perfil)
              });
                if (resEmail.ok) {
                  emailConfirmado = true;
                  try { await ref.update({ emailConfirmacaoEnviado: true }); } catch (eUp) { /* segue */ }
                }
              } catch (eEmailCad) { /* segue mesmo se o servico de e-mail falhar */ }
            }

            // Salva tambem na colecao individual de fotos (vinculo Efetivo / Frota / Auditoria)
            try {
              const chave = matricula || chaveFotoUsuario(login);
              cacheFotos[chave] = fotoCadastro;
              ultimoHashFotos[chave] = fotoCadastro;
              await fdb.collection('cco_fotos').doc(chaveFoto(chave)).set({
                matricula: chave,
                foto: fotoCadastro,
                atualizadoEm: agora,
                clienteId: MEU_CLIENTE_ID,
                seq: ++seqEnvio
              });
            } catch (eFoto) { /* foto ja esta segura no documento do usuario */ }

            if (autoAprovar) {
              sessaoAtual = {
                login: novoUsuario.login,
                nome: novoUsuario.nome,
                nomeCompleto: novoUsuario.nomeCompleto,
                matricula: novoUsuario.matricula || '',
                perfil: novoUsuario.perfil,
                senhaHash: novoUsuario.senhaHash
              };
              gravarSessao(sessaoAtual, true);
              tela.classList.add('oculto');
              aplicarPerfilNaTela();
              setTimeout(ajustarAlturaViewportMobile, 120);
              iniciarEscutaUsuarios();
              resolve(sessaoAtual);
              return;
            }

            formCad.reset();
            fotoCadastro = '';
            atualizarPrevFotoCadastro();
            trocarAba('entrar');
            inpLogin.value = login;
            inpSenha.value = '';
            if (msgOk) {
              msgOk.textContent = emailConfirmado
                ? ('Inscrição de "' + login + '" confirmada! Enviamos um e-mail de confirmação para ' + emailCad + '. Aguarde a aprovação do Administrador.')
                : ('Conta "' + login + '" enviada com sua foto e e-mail (' + emailCad + ')! Aguarde o Administrador do CCO aprovar seu acesso.');
            }
          } catch (e) {
            msgErro.textContent = 'Não foi possível criar a conta: ' + e.message;
          } finally {
            if (btnCad) { btnCad.disabled = false; btnCad.textContent = 'Criar minha conta'; }
          }
        });
      });
    }
  };

  // =========================================================================
  // 4. SINCRONIZAÇÃO EM TEMPO REAL COM FIREBASE FIRESTORE (FROTA/EFETIVO/OC)
  // =========================================================================
  const ultimoHash = { config: '', frota: '', efetivo: '', ocorrencias: '', historico: '', plantao: '', pontosTurno: '' };
  const ultimoHashFotos = {};
  const ultimoHashTurnos = {};
  const ultimoHashAuditoria = {};
  const cachePartes = { config: null, frota: null, efetivo: null, ocorrencias: null, historico: null, plantao: null, pontosTurno: null };
  const cacheFotos = {};
  const cacheTurnos = {};
  const cacheAuditoria = {};
  let timerRemoto = null;
  let unsubDados = null;
  let unsubFotos = null;
  let unsubTurnos = null;
  let unsubAuditoria = null;
  let unsubGpsVivo = null;
  const cacheGpsVivo = {};

  function chaveFoto(matricula) {
    return 'm_' + encodeURIComponent(String(matricula || '').trim()).replace(/\./g, '%2E');
  }

  function chaveTurno(id) {
    return 't_' + encodeURIComponent(String(id || '').trim()).replace(/\./g, '%2E');
  }

  function chaveAuditoria(id) {
    return 'a_' + encodeURIComponent(String(id || '').trim()).replace(/\./g, '%2E');
  }

  // Firestore proibe arrays aninhados ([[lat, lon], ...]). Converte poligonos de setores
  // para [{ lat, lon }, ...] ao salvar na nuvem e restaura [[lat, lon], ...] ao ler.
  function codificarConfigParaNuvem(cfg) {
    const copia = cfg ? JSON.parse(JSON.stringify(cfg)) : {};
    if (copia.areasSetores && typeof copia.areasSetores === 'object') {
      const limpo = {};
      Object.keys(copia.areasSetores).forEach((nome) => {
        const pts = copia.areasSetores[nome];
        if (!Array.isArray(pts)) return;
        const conv = pts
          .map((p) => {
            if (Array.isArray(p) && p.length >= 2) {
              const la = Number(p[0]), lo = Number(p[1]);
              return (isFinite(la) && isFinite(lo)) ? { lat: la, lon: lo } : null;
            }
            if (p && typeof p === 'object') {
              const la = Number(p.lat), lo = Number(p.lon != null ? p.lon : p.lng);
              return (isFinite(la) && isFinite(lo)) ? { lat: la, lon: lo } : null;
            }
            return null;
          })
          .filter(Boolean);
        if (conv.length >= 3) limpo[nome] = conv;
      });
      copia.areasSetores = limpo;
    }
    return copia;
  }

  function decodificarConfigDaNuvem(cfg) {
    const copia = cfg ? JSON.parse(JSON.stringify(cfg)) : {};
    if (copia.areasSetores && typeof copia.areasSetores === 'object') {
      const convMap = {};
      Object.keys(copia.areasSetores).forEach((nome) => {
        const pts = copia.areasSetores[nome];
        if (!Array.isArray(pts)) return;
        const conv = pts
          .map((p) => {
            if (Array.isArray(p) && p.length >= 2) {
              const la = Number(p[0]), lo = Number(p[1]);
              return (isFinite(la) && isFinite(lo)) ? [la, lo] : null;
            }
            if (p && typeof p === 'object') {
              const la = Number(p.lat), lo = Number(p.lon != null ? p.lon : p.lng);
              return (isFinite(la) && isFinite(lo)) ? [la, lo] : null;
            }
            return null;
          })
          .filter(Boolean);
        if (conv.length >= 3) convMap[nome] = conv;
      });
      copia.areasSetores = convMap;
    }
    return copia;
  }

  function prepararPartes(dados) {
    const efetivoSemFoto = (Array.isArray(dados.efetivo) ? dados.efetivo : []).map((e) => {
      const copia = Object.assign({}, e);
      delete copia.foto;
      return copia;
    });
    const fotos = {};
    (Array.isArray(dados.efetivo) ? dados.efetivo : []).forEach((e) => {
      if (e && e.matricula && e.foto) fotos[String(e.matricula)] = e.foto;
    });
    const turnos = {};
    (Array.isArray(dados.turnos) ? dados.turnos : []).forEach((t) => {
      if (t && t.id) turnos[String(t.id)] = t;
    });
    const auditoria = {};
    (Array.isArray(dados.auditoriaTurnos) ? dados.auditoriaTurnos : []).forEach((a) => {
      if (a && a.id) auditoria[String(a.id)] = a;
    });
    return {
      config: codificarConfigParaNuvem(dados.config || {}),
      frota: Array.isArray(dados.frota) ? dados.frota : [],
      efetivo: efetivoSemFoto,
      ocorrencias: Array.isArray(dados.ocorrencias) ? dados.ocorrencias : [],
      historico: (Array.isArray(dados.historico) ? dados.historico : []).slice(0, 1500),
      pontosTurno: (Array.isArray(dados.pontosTurno) ? dados.pontosTurno : []).slice(-1000),
      plantao: (dados.plantao && typeof dados.plantao === 'object') ? {
        atual: dados.plantao.atual || null,
        historico: (Array.isArray(dados.plantao.historico) ? dados.plantao.historico : []).slice(0, 400)
      } : { atual: null, historico: [] },
      fotos: fotos,
      turnos: turnos,
      auditoria: auditoria
    };
  }

  function montarDadosDaCache() {
    if (!cachePartes.config && !cachePartes.frota) return null;
    const efetivo = (Array.isArray(cachePartes.efetivo) ? cachePartes.efetivo : []).map((e) => {
      const copia = Object.assign({}, e);
      copia.foto = cacheFotos[String(e.matricula)] || '';
      return copia;
    });
    const turnos = Object.values(cacheTurnos)
      .map((t) => JSON.parse(JSON.stringify(t)))
      .sort((a, b) => new Date(b.encerradoEm || 0) - new Date(a.encerradoEm || 0));
    const auditoriaTurnos = Object.values(cacheAuditoria)
      .map((a) => JSON.parse(JSON.stringify(a)))
      .sort((a, b) => new Date(b.excluidoEm || 0) - new Date(a.excluidoEm || 0));
    return {
      versao: 1,
      config: cachePartes.config ? decodificarConfigDaNuvem(cachePartes.config) : {},
      frota: Array.isArray(cachePartes.frota) ? JSON.parse(JSON.stringify(cachePartes.frota)) : [],
      efetivo: efetivo,
      ocorrencias: Array.isArray(cachePartes.ocorrencias) ? JSON.parse(JSON.stringify(cachePartes.ocorrencias)) : [],
      historico: Array.isArray(cachePartes.historico) ? JSON.parse(JSON.stringify(cachePartes.historico)) : [],
      plantao: cachePartes.plantao ? JSON.parse(JSON.stringify(cachePartes.plantao)) : { atual: null, historico: [] },
      pontosTurno: Array.isArray(cachePartes.pontosTurno) ? JSON.parse(JSON.stringify(cachePartes.pontosTurno)) : [],
      turnos: turnos,
      auditoriaTurnos: auditoriaTurnos
    };
  }

  function atualizarHashesDaCache(montado) {
    const p = prepararPartes(montado);
    ultimoHash.config = JSON.stringify(p.config);
    ultimoHash.frota = JSON.stringify(p.frota);
    ultimoHash.efetivo = JSON.stringify(p.efetivo);
    ultimoHash.ocorrencias = JSON.stringify(p.ocorrencias);
    ultimoHash.historico = JSON.stringify(p.historico);
    ultimoHash.plantao = JSON.stringify(p.plantao);
    ultimoHash.pontosTurno = JSON.stringify(p.pontosTurno);
    Object.keys(ultimoHashFotos).forEach((k) => { delete ultimoHashFotos[k]; });
    Object.keys(p.fotos).forEach((m) => { ultimoHashFotos[m] = p.fotos[m]; });
    Object.keys(ultimoHashTurnos).forEach((k) => { delete ultimoHashTurnos[k]; });
    Object.keys(p.turnos).forEach((tid) => { ultimoHashTurnos[tid] = JSON.stringify(p.turnos[tid]); });
    Object.keys(ultimoHashAuditoria).forEach((k) => { delete ultimoHashAuditoria[k]; });
    Object.keys(p.auditoria).forEach((aid) => { ultimoHashAuditoria[aid] = JSON.stringify(p.auditoria[aid]); });
  }

  window.ccoCloud = {
    iniciar() {
      return !!iniciarFirebase();
    },

    async carregarInicial() {
      const fdb = iniciarFirebase();
      if (!fdb) return null;
      try {
        const [snapDados, snapFotos, snapTurnos, snapAud] = await comTimeout(
          Promise.all([
            fdb.collection('cco_dados').get(),
            fdb.collection('cco_fotos').get(),
            fdb.collection('cco_turnos').get(),
            fdb.collection('cco_auditoria_turnos').get()
          ]),
          8000
        );
        let encontrou = false;
        snapDados.forEach((doc) => {
          const d = doc.data();
          if (!d) return;
          if (doc.id === 'config' && d.dados) { cachePartes.config = d.dados; encontrou = true; }
          if (doc.id === 'frota' && Array.isArray(d.itens)) { cachePartes.frota = d.itens; encontrou = true; }
          if (doc.id === 'efetivo' && Array.isArray(d.itens)) { cachePartes.efetivo = d.itens; encontrou = true; }
          if (doc.id === 'ocorrencias' && Array.isArray(d.itens)) { cachePartes.ocorrencias = d.itens; encontrou = true; }
          if (doc.id === 'historico' && Array.isArray(d.itens)) { cachePartes.historico = d.itens; encontrou = true; }
          if (doc.id === 'plantao' && d.dados) { cachePartes.plantao = d.dados; encontrou = true; }
          if (doc.id === 'pontosTurno' && Array.isArray(d.itens)) { cachePartes.pontosTurno = d.itens; encontrou = true; }
        });
        snapFotos.forEach((doc) => {
          const d = doc.data();
          if (d && d.matricula && d.foto) cacheFotos[String(d.matricula)] = d.foto;
        });
        snapTurnos.forEach((doc) => {
          const d = doc.data();
          if (d && d.turno && d.turno.id) cacheTurnos[String(d.turno.id)] = d.turno;
        });
        snapAud.forEach((doc) => {
          const d = doc.data();
          if (d && d.registro && d.registro.id) cacheAuditoria[String(d.registro.id)] = d.registro;
        });
        aplicarPerfilNaTela();
        statusNuvem('Nuvem: sincronizado', 'conectado');
        if (!encontrou) return null;
        const montado = montarDadosDaCache();
        if (montado) atualizarHashesDaCache(montado);
        return montado;
      } catch (e) {
        statusNuvem('Nuvem: offline (usando dados locais)', 'erro');
        return null;
      }
    },

    async salvar(dados) {
      if (window.ccoAuth && window.ccoAuth.somenteLeitura()) return { ok: true, ignorado: true };
      const fdb = iniciarFirebase();
      if (!fdb) return { ok: false };

      const p = prepararPartes(dados);
      const agora = new Date().toISOString();
      seqEnvio++;
      const envios = [];

      const checarDoc = (id, campo, valor) => {
        const h = JSON.stringify(valor);
        if (h === ultimoHash[id]) return;
        ultimoHash[id] = h;
        cachePartes[id] = JSON.parse(h);
        const payload = { atualizadoEm: agora, clienteId: MEU_CLIENTE_ID, seq: seqEnvio };
        payload[campo] = cachePartes[id];
        envios.push(fdb.collection('cco_dados').doc(id).set(payload));
      };

      checarDoc('config', 'dados', p.config);
      checarDoc('frota', 'itens', p.frota);
      checarDoc('efetivo', 'itens', p.efetivo);
      checarDoc('ocorrencias', 'itens', p.ocorrencias);
      checarDoc('historico', 'itens', p.historico);
      checarDoc('plantao', 'dados', p.plantao);
      checarDoc('pontosTurno', 'itens', p.pontosTurno);

      Object.keys(p.fotos).forEach((m) => {
        if (p.fotos[m] !== ultimoHashFotos[m]) {
          ultimoHashFotos[m] = p.fotos[m];
          cacheFotos[m] = p.fotos[m];
          envios.push(
            fdb.collection('cco_fotos').doc(chaveFoto(m)).set({
              matricula: m,
              foto: p.fotos[m],
              atualizadoEm: agora,
              clienteId: MEU_CLIENTE_ID,
              seq: seqEnvio
            })
          );
        }
      });
      Object.keys(ultimoHashFotos).forEach((m) => {
        // Preserva fotos individuais de usuarios (u_) e de assuncao de plantao (plt_)
        if (!p.fotos[m] && !String(m).startsWith('u_') && !String(m).startsWith('plt_')) {
          delete ultimoHashFotos[m];
          delete cacheFotos[m];
          envios.push(fdb.collection('cco_fotos').doc(chaveFoto(m)).delete().catch(() => {}));
        }
      });

      // Biblioteca de Turnos: 1 documento por turno encerrado na coleção cco_turnos (ilimitado)
      Object.keys(p.turnos).forEach((tid) => {
        const h = JSON.stringify(p.turnos[tid]);
        if (h !== ultimoHashTurnos[tid]) {
          ultimoHashTurnos[tid] = h;
          cacheTurnos[tid] = JSON.parse(h);
          envios.push(
            fdb.collection('cco_turnos').doc(chaveTurno(tid)).set({
              id: tid,
              turno: cacheTurnos[tid],
              atualizadoEm: agora,
              clienteId: MEU_CLIENTE_ID,
              seq: seqEnvio
            })
          );
        }
      });
      Object.keys(ultimoHashTurnos).forEach((tid) => {
        if (!p.turnos[tid]) {
          delete ultimoHashTurnos[tid];
          delete cacheTurnos[tid];
          envios.push(fdb.collection('cco_turnos').doc(chaveTurno(tid)).delete().catch(() => {}));
        }
      });

      // Auditoria de exclusao de turnos (somente visivel para Administrador)
      Object.keys(p.auditoria).forEach((aid) => {
        const h = JSON.stringify(p.auditoria[aid]);
        if (h !== ultimoHashAuditoria[aid]) {
          ultimoHashAuditoria[aid] = h;
          cacheAuditoria[aid] = JSON.parse(h);
          envios.push(
            fdb.collection('cco_auditoria_turnos').doc(chaveAuditoria(aid)).set({
              id: aid,
              registro: cacheAuditoria[aid],
              atualizadoEm: agora,
              clienteId: MEU_CLIENTE_ID,
              seq: seqEnvio
            })
          );
        }
      });
      Object.keys(ultimoHashAuditoria).forEach((aid) => {
        if (!p.auditoria[aid]) {
          delete ultimoHashAuditoria[aid];
          delete cacheAuditoria[aid];
          envios.push(fdb.collection('cco_auditoria_turnos').doc(chaveAuditoria(aid)).delete().catch(() => {}));
        }
      });

      if (!envios.length) return { ok: true };

      statusNuvem('Nuvem: salvando...', '');
      try {
        await Promise.all(envios);
        statusNuvem('Nuvem: sincronizado · ' + new Date().toLocaleTimeString('pt-BR'), 'conectado');
        return { ok: true };
      } catch (e) {
        statusNuvem('Nuvem: salvo local (aguardando internet)', 'erro');
        return { ok: false, erro: e.message };
      }
    },

    escutarTempoReal(onDadosRemotos) {
      const fdb = iniciarFirebase();
      if (!fdb) return;
      if (unsubDados) unsubDados();
      if (unsubFotos) unsubFotos();
      if (unsubTurnos) unsubTurnos();
      if (unsubAuditoria) unsubAuditoria();

      const agendarAtualizacao = () => {
        clearTimeout(timerRemoto);
        timerRemoto = setTimeout(() => {
          const montado = montarDadosDaCache();
          if (!montado) return;
          atualizarHashesDaCache(montado);
          statusNuvem('Nuvem: sincronizado · ' + new Date().toLocaleTimeString('pt-BR'), 'conectado');
          if (typeof onDadosRemotos === 'function') onDadosRemotos(montado);
        }, 250);
      };

      unsubDados = fdb.collection('cco_dados').onSnapshot((snap) => {
        let houveRemoto = false;
        snap.docChanges().forEach((change) => {
          const doc = change.doc;
          const d = doc.data();
          if (!d) return;
          if (doc.id === 'config' && d.dados) cachePartes.config = d.dados;
          if (doc.id === 'frota' && Array.isArray(d.itens)) cachePartes.frota = d.itens;
          if (doc.id === 'efetivo' && Array.isArray(d.itens)) cachePartes.efetivo = d.itens;
          if (doc.id === 'ocorrencias' && Array.isArray(d.itens)) cachePartes.ocorrencias = d.itens;
          if (doc.id === 'historico' && Array.isArray(d.itens)) cachePartes.historico = d.itens;
          if (doc.id === 'plantao' && d.dados) cachePartes.plantao = d.dados;
          if (doc.id === 'pontosTurno' && Array.isArray(d.itens)) cachePartes.pontosTurno = d.itens;
          if (d.clienteId !== MEU_CLIENTE_ID && !snap.metadata.hasPendingWrites) {
            houveRemoto = true;
          }
        });
        if (!snap.metadata.fromCache) {
          statusNuvem('Nuvem: sincronizado · ' + new Date().toLocaleTimeString('pt-BR'), 'conectado');
        }
        if (houveRemoto) agendarAtualizacao();
      }, (err) => {
        statusNuvem('Nuvem: erro de conexão (' + (err && err.code ? err.code : 'offline') + ')', 'erro');
      });

      unsubFotos = fdb.collection('cco_fotos').onSnapshot((snap) => {
        let houveRemoto = false;
        snap.docChanges().forEach((change) => {
          const d = change.doc.data();
          if (change.type === 'removed') {
            if (d && d.matricula) delete cacheFotos[String(d.matricula)];
            houveRemoto = true;
          } else if (d && d.matricula) {
            cacheFotos[String(d.matricula)] = d.foto || '';
            if (d.clienteId !== MEU_CLIENTE_ID && !snap.metadata.hasPendingWrites) {
              houveRemoto = true;
            }
          }
          aplicarPerfilNaTela();
        });
        if (houveRemoto) agendarAtualizacao();
      });

      unsubTurnos = fdb.collection('cco_turnos').onSnapshot((snap) => {
        let houveRemoto = false;
        snap.docChanges().forEach((change) => {
          const d = change.doc.data();
          if (change.type === 'removed') {
            const tid = (d && d.id) || (d && d.turno && d.turno.id);
            if (tid) delete cacheTurnos[String(tid)];
            houveRemoto = true;
          } else if (d && d.turno && d.turno.id) {
            cacheTurnos[String(d.turno.id)] = d.turno;
            if (d.clienteId !== MEU_CLIENTE_ID && !snap.metadata.hasPendingWrites) {
              houveRemoto = true;
            }
          }
        });
        if (houveRemoto) agendarAtualizacao();
      });

      unsubAuditoria = fdb.collection('cco_auditoria_turnos').onSnapshot((snap) => {
        let houveRemoto = false;
        snap.docChanges().forEach((change) => {
          const d = change.doc.data();
          if (change.type === 'removed') {
            const aid = (d && d.id) || (d && d.registro && d.registro.id);
            if (aid) delete cacheAuditoria[String(aid)];
            houveRemoto = true;
          } else if (d && d.registro && d.registro.id) {
            cacheAuditoria[String(d.registro.id)] = d.registro;
            if (d.clienteId !== MEU_CLIENTE_ID && !snap.metadata.hasPendingWrites) {
              houveRemoto = true;
            }
          }
        });
        if (houveRemoto) agendarAtualizacao();
      });
    },

    async publicarGpsAoVivo(vtrId, payload) {
      const fdb = iniciarFirebase();
      const id = String(vtrId || '').trim();
      if (!fdb || !id) return { ok: false };
      try {
        const docDados = Object.assign({}, payload || {}, {
          vtrId: id,
          ativo: true,
          clienteId: MEU_CLIENTE_ID,
          atualizadoEm: (payload && payload.atualizadoEm) || new Date().toISOString()
        });
        cacheGpsVivo[id] = docDados;
        await fdb.collection('cco_gps_ao_vivo').doc(id).set(docDados, { merge: true });
        return { ok: true };
      } catch (e) {
        return { ok: false, erro: e.message };
      }
    },

    async encerrarGpsAoVivo(vtrId, infoExtra) {
      const fdb = iniciarFirebase();
      const id = String(vtrId || '').trim();
      if (!fdb || !id) return { ok: false };
      try {
        const encerrado = Object.assign({}, cacheGpsVivo[id] || {}, infoExtra || {}, {
          vtrId: id,
          ativo: false,
          clienteId: MEU_CLIENTE_ID,
          encerradoEm: new Date().toISOString()
        });
        cacheGpsVivo[id] = encerrado;
        await fdb.collection('cco_gps_ao_vivo').doc(id).set(encerrado, { merge: true });
        return { ok: true };
      } catch (e) {
        return { ok: false, erro: e.message };
      }
    },

    escutarGpsAoVivo(onAtualizar) {
      const fdb = iniciarFirebase();
      if (!fdb) return;
      if (unsubGpsVivo) unsubGpsVivo();
      unsubGpsVivo = fdb.collection('cco_gps_ao_vivo').onSnapshot((snap) => {
        snap.docChanges().forEach((change) => {
          const id = change.doc.id;
          if (change.type === 'removed') {
            delete cacheGpsVivo[id];
          } else {
            const d = change.doc.data();
            if (d) cacheGpsVivo[id] = d;
          }
        });
        if (typeof onAtualizar === 'function') {
          onAtualizar(Object.assign({}, cacheGpsVivo));
        }
      }, () => {});
    },

    obterGpsAoVivo() {
      return Object.assign({}, cacheGpsVivo);
    }
  };

  // =========================================================================
  // 5. NAVEGAÇÃO MOBILE (Mapa x Painel CCO x Menu) + VIEWPORT ANDROID + PWA
  // =========================================================================
  function ajustarAlturaViewportMobile() {
    const h = (window.visualViewport && window.visualViewport.height)
      ? Math.round(window.visualViewport.height)
      : Math.round(window.innerHeight || document.documentElement.clientHeight || 0);
    if (h > 200) {
      document.documentElement.style.setProperty('--app-h', h + 'px');
    }
  }
  ajustarAlturaViewportMobile();
  window.addEventListener('resize', ajustarAlturaViewportMobile);
  window.addEventListener('orientationchange', () => { setTimeout(ajustarAlturaViewportMobile, 150); });
  window.addEventListener('pageshow', ajustarAlturaViewportMobile);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      ajustarAlturaViewportMobile();
      setTimeout(ajustarAlturaViewportMobile, 180);
    }
  });
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', ajustarAlturaViewportMobile);
  }

  function definirGavetaAberta(abrir) {
    const gav = document.getElementById('gavetaLateral');
    const fundo = document.getElementById('gavetaFundo');
    if (!gav) return;
    const aberto = typeof abrir === 'boolean' ? abrir : !gav.classList.contains('aberta');
    gav.classList.toggle('aberta', aberto);
    gav.setAttribute('aria-hidden', aberto ? 'false' : 'true');
    if (fundo) {
      fundo.classList.toggle('oculto', !aberto);
      fundo.setAttribute('aria-hidden', aberto ? 'false' : 'true');
    }
    const btnAbrir = document.getElementById('btnAbrirGaveta');
    if (btnAbrir) {
      btnAbrir.classList.toggle('ativo', aberto);
      btnAbrir.setAttribute('aria-expanded', aberto ? 'true' : 'false');
    }
    const btnMenuInf = document.querySelector('#barraMobile [data-mob="menu"]');
    if (btnMenuInf) btnMenuInf.classList.toggle('ativo', aberto);
    ajustarAlturaViewportMobile();
  }

  function definirMenuMobileAberto(abrir) {
    definirGavetaAberta(abrir);
  }

  function atualizarVistaMobile(vista) {
    document.body.classList.remove('mob-mapa', 'mob-painel');
    document.body.classList.add(vista === 'mapa' ? 'mob-mapa' : 'mob-painel');
    document.querySelectorAll('#barraMobile [data-mob]').forEach((b) => {
      if (b.dataset.mob !== 'menu') b.classList.toggle('ativo', b.dataset.mob === vista);
    });
    if (vista === 'mapa') {
      setTimeout(() => {
        ajustarAlturaViewportMobile();
        window.dispatchEvent(new Event('resize'));
      }, 80);
    }
  }

  window.ccoMobile = {
    irParaMapa() {
      if (window.innerWidth <= 960) {
        definirMenuMobileAberto(false);
        atualizarVistaMobile('mapa');
      }
    },
    irParaPainel() {
      if (window.innerWidth <= 960) {
        definirMenuMobileAberto(false);
        atualizarVistaMobile('painel');
      }
    },
    fecharGaveta() {
      definirGavetaAberta(false);
    }
  };

  document.addEventListener('DOMContentLoaded', () => {
    ajustarAlturaViewportMobile();
    setTimeout(ajustarAlturaViewportMobile, 150);
    setTimeout(ajustarAlturaViewportMobile, 600);
    atualizarVistaMobile('painel');

    const btnAbrirGav = document.getElementById('btnAbrirGaveta');
    if (btnAbrirGav) btnAbrirGav.addEventListener('click', () => definirGavetaAberta());


    const btnFecharGav = document.getElementById('btnFecharGaveta');
    if (btnFecharGav) btnFecharGav.addEventListener('click', () => definirGavetaAberta(false));

    const gavFundo = document.getElementById('gavetaFundo');
    if (gavFundo) gavFundo.addEventListener('click', () => definirGavetaAberta(false));

    const definirMenuLogoAberto = (abrir) => {
      const m = document.getElementById('menuLogoGcm');
      const b = document.getElementById('btnLogoGcm');
      if (!m) return;
      const aberto = typeof abrir === 'boolean' ? abrir : m.classList.contains('oculto');
      m.classList.toggle('oculto', !aberto);
      if (b) {
        b.classList.toggle('ativo', aberto);
        b.setAttribute('aria-expanded', aberto ? 'true' : 'false');
      }
    };

    const executarAtualizacaoApp = async () => {
      definirGavetaAberta(false);
      definirMenuLogoAberto(false);
      toastAuth('Atualizando aplicativo...');
      try {
        if ('caches' in window) {
          const ks = await caches.keys();
          await Promise.all(ks.map((k) => caches.delete(k)));
        }
        if ('serviceWorker' in navigator) {
          const regs = await navigator.serviceWorker.getRegistrations();
          await Promise.all(regs.map((r) => r.update().catch(() => {})));
        }
      } catch (e) { /* segue para recarregar */ }
      location.reload();
    };

    const acionarSaidaConta = () => {
      definirGavetaAberta(false);
      definirMenuLogoAberto(false);
      if (window.ccoHooks && typeof window.ccoHooks.solicitarSaidaConta === 'function') {
        window.ccoHooks.solicitarSaidaConta();
        return;
      }
      abrirModalAuth(
        'Confirmar Saída da Conta',
        '<p>Deseja realmente sair da sua conta neste aparelho?</p>',
        [
          { rotulo: 'Não', fn: fecharModalAuth },
          { rotulo: 'Sim, sair da conta', classe: 'btn-perigo', fn: () => window.ccoAuth.sair() }
        ]
      );
    };

    const btnLogoGcm = document.getElementById('btnLogoGcm');
    if (btnLogoGcm) {
      btnLogoGcm.addEventListener('click', (ev) => {
        ev.stopPropagation();
        definirMenuLogoAberto();
      });
    }
    const btnLogoAbrirMenu = document.getElementById('btnLogoAbrirMenu');
    if (btnLogoAbrirMenu) {
      btnLogoAbrirMenu.addEventListener('click', () => {
        definirMenuLogoAberto(false);
        definirGavetaAberta(true);
      });
    }
    const btnLogoAtualizar = document.getElementById('btnLogoAtualizar');
    if (btnLogoAtualizar) btnLogoAtualizar.addEventListener('click', executarAtualizacaoApp);
    const btnLogoSair = document.getElementById('btnLogoSair');
    if (btnLogoSair) btnLogoSair.addEventListener('click', acionarSaidaConta);

    document.addEventListener('click', (ev) => {
      const wrap = ev.target && ev.target.closest ? ev.target.closest('.logo-gcm-wrap') : null;
      if (!wrap) definirMenuLogoAberto(false);
    });

    let eventoInstallPwa = null;
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      eventoInstallPwa = e;
    });

    function abrirModalInstalarApp() {
      const urlAtual = window.location.href.split('#')[0];
      const ehLocalFile = window.location.protocol === 'file:';
      const corpo =
        '<div class="usr-secao">' +
          '<h3>1. Instalar Direto no Celular ou Tablet (App Nativo em 5 segundos)</h3>' +
          '<p class="card-meta">Funciona no <b>Android</b> e no <b>iPhone/iPad</b> sem precisar da Play Store, abrindo em tela cheia com o brasão da GCM:</p>' +
          '<div class="aud-linha"><b>No Android (Chrome):</b> abra o link online do CCO, toque nos <b>3 pontinhos</b> no canto superior direito e toque em <b>Instalar aplicativo</b> (ou <i>Adicionar à tela inicial</i>).</div>' +
          '<div class="aud-linha"><b>No iPhone / iPad (Safari):</b> toque no botão <b>Compartilhar</b> (quadrado com seta) e toque em <b>Adicionar à Tela de Início</b>.</div>' +
          (eventoInstallPwa
            ? '<div style="margin-top:8px"><button type="button" class="btn btn-primario" id="btnDispararInstallPwa">Instalar CCO Agora Neste Aparelho</button></div>'
            : '') +
        '</div>' +
        '<div class="usr-secao">' +
          '<h3>2. Gerar Arquivo .APK Instalável (Para enviar no WhatsApp sem Play Store)</h3>' +
          '<p class="card-meta">Para gerar um arquivo <b>.apk</b> real gratuito e enviar no grupo da GCM:</p>' +
          '<div class="aud-linha"><b>Passo 1:</b> Acesse <b>pwabuilder.com</b> no navegador do computador.</div>' +
          '<div class="aud-linha"><b>Passo 2:</b> Cole o endereço HTTPS do CCO online' +
            (!ehLocalFile ? ' (<code>' + esc(urlAtual) + '</code>)' : ' (ex.: <code>https://ccoviaturasgcmval.pages.dev</code>)') +
            ' e clique em <b>Start</b>.</div>' +
          '<div class="aud-linha"><b>Passo 3:</b> Clique em <b>Package for stores</b> -> <b>Android</b> -> <b>Generate Package</b>. Baixe o arquivo <b>app-release-signed.apk</b> e envie direto pelo WhatsApp.</div>' +
        '</div>' +
        '<div class="usr-secao">' +
          '<h3>3. Como Funciona o GPS Ao Vivo Opcional na Viatura</h3>' +
          '<div class="aud-linha"><b>100% Opcional e Voluntário:</b> O operador nunca é obrigado a usar o aparelho pessoal. Quando quiser compartilhar a posição da viatura para apoio e segurança, basta abrir o CCO (<b>Celular, Tablet, App APK, Site Online ou Executável .exe</b>), ir no cartão da viatura (ex.: VTR-01) e tocar em <b>Ligar GPS (Opcional)</b>.</div>' +
          '<div class="aud-linha"><b>Desligar a qualquer momento (Almoço / Intervalo):</b> Basta tocar em <b>Desligar GPS</b> no topo ou no cartão da viatura. A transmissão para na hora sem alterar o status nem a equipe da viatura, e quando a viatura tiver rastreador próprio instalado, o rastreador assume automaticamente.</div>' +
        '</div>';

      abrirModalAuth('Instalar App / Gerar APK Android (Sem Play Store)', corpo, [{ rotulo: 'Fechar', fn: fecharModalAuth }]);
      const btnInst = document.getElementById('btnDispararInstallPwa');
      if (btnInst && eventoInstallPwa) {
        btnInst.addEventListener('click', async () => {
          try {
            eventoInstallPwa.prompt();
            await eventoInstallPwa.userChoice;
            eventoInstallPwa = null;
            fecharModalAuth();
          } catch (e) { /* ignora */ }
        });
      }
    }

    const btnInstalar = document.getElementById('btnInstalarApp');
    if (btnInstalar) {
      btnInstalar.addEventListener('click', () => {
        definirGavetaAberta(false);
        abrirModalInstalarApp();
      });
    }

    const btnAtualizarApp = document.getElementById('btnAtualizarApp');
    if (btnAtualizarApp) btnAtualizarApp.addEventListener('click', executarAtualizacaoApp);

    document.querySelectorAll('#barraMobile [data-mob]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const alvo = btn.dataset.mob;
        if (alvo === 'menu') {
          definirMenuMobileAberto();
          return;
        }
        definirMenuMobileAberto(false);
        atualizarVistaMobile(alvo);
      });
    });

    const btnUsuarios = document.getElementById('btnUsuarios');
    if (btnUsuarios) btnUsuarios.addEventListener('click', abrirModalUsuarios);

    const btnMinhaSenha = document.getElementById('btnMinhaSenha');
    if (btnMinhaSenha) btnMinhaSenha.addEventListener('click', abrirModalMinhaSenha);

    const btnSair = document.getElementById('btnSair');
    if (btnSair) btnSair.addEventListener('click', acionarSaidaConta);

    const btnFecharAuth = document.getElementById('modalAuthFechar');
    if (btnFecharAuth) btnFecharAuth.addEventListener('click', fecharModalAuth);

    const btnCamFechar = document.getElementById('btnCamFechar');
    const btnCamCancelar = document.getElementById('btnCamCancelar');
    const btnCamCapturar = document.getElementById('btnCamCapturar');
    const btnCamAlternar = document.getElementById('btnCamAlternar');
    if (btnCamFechar) btnCamFechar.addEventListener('click', () => fecharModalCamera(null));
    if (btnCamCancelar) btnCamCancelar.addEventListener('click', () => fecharModalCamera(null));
    if (btnCamAlternar) btnCamAlternar.addEventListener('click', () => {
      camFacingAtual = camFacingAtual === 'user' ? 'environment' : 'user';
      iniciarStreamNoModal();
    });
    if (btnCamCapturar) btnCamCapturar.addEventListener('click', () => {
      const dataUrl = capturarFrameCamera();
      if (!dataUrl) { toastAuth('Aguarde a imagem da câmera aparecer para capturar.', true); return; }
      fecharModalCamera(dataUrl);
    });

    const btnZoomFechar = document.getElementById('btnZoomFechar');
    const fundoZoom = document.getElementById('modalFotoZoomFundo');
    if (btnZoomFechar) btnZoomFechar.addEventListener('click', fecharZoomFoto);
    if (fundoZoom) fundoZoom.addEventListener('click', (ev) => { if (ev.target === fundoZoom) fecharZoomFoto(); });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        const fz = document.getElementById('modalFotoZoomFundo');
        if (fz && !fz.classList.contains('oculto')) { fecharZoomFoto(); return; }
        const fc = document.getElementById('modalCameraFundo');
        if (fc && !fc.classList.contains('oculto')) { fecharModalCamera(null); return; }
        const f = document.getElementById('modalAuthFundo');
        if (f && !f.classList.contains('oculto')) { fecharModalAuth(); return; }
        const mLogo = document.getElementById('menuLogoGcm');
        if (mLogo && !mLogo.classList.contains('oculto')) { definirMenuLogoAberto(false); return; }
        const gav = document.getElementById('gavetaLateral');
        if (gav && gav.classList.contains('aberta')) definirGavetaAberta(false);
      }
    });

    document.querySelectorAll('#gavetaLateral .gaveta-item').forEach((b) => {
      b.addEventListener('click', () => definirGavetaAberta(false));
    });

    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.protocol === 'http:')) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  });
})();
