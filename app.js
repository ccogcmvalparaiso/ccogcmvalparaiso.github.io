(function () {
  'use strict';

  // ================= Constantes =================
  const STATUS = ['Em Operação', 'Disponível', 'Em Manutenção', 'Baixada'];
  const CLASSE_ST = { 'Em Operação': 'st-operacao', 'Disponível': 'st-disponivel', 'Em Manutenção': 'st-manutencao', 'Baixada': 'st-baixada' };
  const COR_ST = { 'Em Operação': '#2ECC71', 'Disponível': '#3498DB', 'Em Manutenção': '#F1C40F', 'Baixada': '#E74C3C' };
  const RESTRITOS = ['Em Manutenção', 'Baixada'];
  const O_TRK = 'GPS Instalado / Rastreador';
  const O_CEL = 'Celular do Chefe - Traccar';
  const O_HIB = 'Híbrido (Rastreador + Celular)';
  const O_MAN = 'Manual na Base';
  const RELATO_VAZIO = () => ({ local: '', descricao: '', situacao: '', em: null });
  const CENTRO = { lat: -16.0650, lon: -47.9760, zoom: 13 }; // Valparaíso de Goiás - GO
  const LIMITE_RASTREADOR_MS = 180000; // híbrido: após 3 min sem sinal do rastreador usa o celular

  // ================= Estado =================
  let dados = null;
  let mapa = null;
  const marcadores = {};
  const filtros = { status: 'Todos', setor: 'Todos', busca: '' };
  let reposicionandoId = null;
  let timerSalvar = null, timerGps = null, timerSim = null, simulando = false;
  let estadoGps = null;
  let confirmacaoPendente = null;
  const rumos = {};
  const CHAVE_SETORES_VISIVEIS = 'cco_setores_visiveis_v1';
  const CORES_SETOR_PADRAO = ['#3B82F6', '#10B981', '#F59E0B', '#A855F7', '#EC4899', '#06B6D4', '#EF4444', '#84CC16', '#F97316', '#14B8A6'];
  const AREAS_SETORES_SUGERIDAS = {
    'Setor 01': [[-16.0688, -47.9892], [-16.0672, -47.9810], [-16.0718, -47.9752], [-16.0805, -47.9746], [-16.0852, -47.9825], [-16.0824, -47.9912], [-16.0745, -47.9935]],
    'Setor 02': [[-16.0548, -47.9922], [-16.0532, -47.9825], [-16.0578, -47.9748], [-16.0672, -47.9758], [-16.0688, -47.9892], [-16.0635, -47.9952]],
    'Setor 03': [[-16.0485, -48.0055], [-16.0510, -47.9942], [-16.0635, -47.9952], [-16.0692, -48.0015], [-16.0645, -48.0115], [-16.0555, -48.0128]],
    'Setor 04': [[-16.0492, -47.9788], [-16.0480, -47.9655], [-16.0568, -47.9592], [-16.0682, -47.9612], [-16.0708, -47.9748], [-16.0578, -47.9748]],
    'Setor 05': [[-16.0824, -47.9912], [-16.0852, -47.9825], [-16.0942, -47.9788], [-16.0998, -47.9895], [-16.0982, -48.0048], [-16.0892, -48.0068], [-16.0835, -47.9990]],
    'Setor 06': [[-16.0708, -47.9748], [-16.0682, -47.9612], [-16.0792, -47.9585], [-16.0908, -47.9635], [-16.0922, -47.9752], [-16.0805, -47.9746]]
  };
  let camadaSetores = null;
  let camadaDesenhoSetor = null;
  let desenhandoSetor = null;
  let setoresVisiveis = null;
  let alertaPlantaoSilenciadoAte = 0;
  let alertaBackupSilenciadoAte = 0;
  let gpsVivoMapa = {};
  let gpsTransmissaoAtual = null; // { vtrId, watchId, timerId, wakeLock, ultimaPos, ultimoSaveDadosMs }
  let alertaPerimetroSilenciadoAte = 0;
  let ultimoMarcoPlantao = { id: '', marco: '' };
  let camadaMancha = null;
  let camadaDemoMancha = null;
  const manchaEstado = {
    ativo: false,
    modo: 'total', // 'total' | 'filtro'
    periodoHoras: 720, // 30 dias por padrao
    horario: 'todos', // 'todos' | 'madrugada' | 'manha' | 'tarde' | 'noite'
    categoria: 'Todas',
    crimeEspecifico: '',
    peso: 'incidencia', // 'incidencia' | 'gravidade'
    raio: 'medio', // 'compacto' | 'medio' | 'amplo'
    ocultarPinos: false,
    contornoSetores: true,
    modoDemo: false
  };

  // ================= Utilitários =================
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = () => 'v' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const fmt = (iso) => new Date(iso).toLocaleString('pt-BR');
  const fmtHora = (iso) => new Date(iso).toLocaleTimeString('pt-BR');
  const fmtDataHoraCurta = (iso) => {
    const dt = new Date(iso);
    if (isNaN(dt.getTime())) return '-';
    const p = (n) => String(n).padStart(2, '0');
    return p(dt.getDate()) + '/' + p(dt.getMonth() + 1) + '/' + dt.getFullYear() + ' ' + p(dt.getHours()) + ':' + p(dt.getMinutes());
  };
  const viaturaPorId = (id) => dados.frota.find((v) => v.id === id);
  const efetivoPor = (m) => dados.efetivo.find((e) => e.matricula === m);

  function toast(msg, erro) {
    const t = $('toast');
    t.textContent = msg;
    t.className = 'toast' + (erro ? ' erro' : '');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => t.classList.add('oculto'), 4200);
  }

  const ehLeitura = () => !!(window.ccoAuth && window.ccoAuth.somenteLeitura());
  const ehAdmin = () => !!(window.ccoAuth && window.ccoAuth.ehAdmin && window.ccoAuth.ehAdmin());
  const ehAdminMestre = () => !!(window.ccoAuth && window.ccoAuth.ehAdminMestre && window.ccoAuth.ehAdminMestre());
  const avisarMestre = () => toast('Acesso restrito: somente o Admin Mestre (admin) pode alterar configurações críticas ou excluir registros.', true);
  const avisarLeitura = () => toast('Perfil Visualizador: modo somente leitura.', true);

  // Ponte bidirecional entre Contas de Usuario (cloud.js) e Efetivo/Frota (app.js)
  window.ccoHooks = {
    listarEfetivo() { return (dados && Array.isArray(dados.efetivo)) ? dados.efetivo : []; },
    fotoDoEfetivo(m) {
      if (!dados || !Array.isArray(dados.efetivo) || !m) return '';
      const e = dados.efetivo.find((x) => String(x.matricula).trim() === String(m).trim());
      return (e && e.foto) ? e.foto : '';
    },
    aplicarFotoEfetivo(m, dataUrl) {
      if (!dados || !Array.isArray(dados.efetivo) || !m) return;
      const e = dados.efetivo.find((x) => String(x.matricula).trim() === String(m).trim());
      if (e) {
        e.foto = dataUrl || '';
        salvar();
        renderTudo();
      }
    },
    sincronizarUsuarioEfetivo(usr, forcar) {
      if (!dados || ehLeitura()) return;
      if (sincronizarUmUsuarioNoEfetivo(usr, !!forcar)) {
        salvar();
        renderTudo();
      }
    },
    onUsuariosAtualizados(lista) {
      if (!dados) return;
      if (!ehLeitura() && sincronizarListaUsuariosNoEfetivo(lista)) {
        salvar();
      }
      renderEfetivo();
      renderOperacao();
    },
    solicitarSaidaConta() {
      abrirConfirmacaoSaidaConta();
    }
  };

  function log(texto) {
    const op = window.ccoAuth && window.ccoAuth.nomeOperador ? window.ccoAuth.nomeOperador() : '';
    const linha = op ? '[' + op + '] ' + texto : texto;
    dados.historico.unshift({ em: new Date().toISOString(), texto: linha });
    if (dados.historico.length > 5000) dados.historico.length = 5000;
    renderHistorico();
  }

  function salvar() {
    if (ehLeitura()) return;
    clearTimeout(timerSalvar);
    timerSalvar = setTimeout(salvarAgora, 600);
  }
  async function salvarAgora() {
    if (ehLeitura()) return;
    try {
      const r = await window.ccoAPI.salvarDados(dados);
      if (!r || !r.ok) toast('Falha ao salvar no disco: ' + (r && r.erro), true);
    } catch (e) {
      toast('Falha ao salvar no disco: ' + e.message, true);
    }
    if (window.ccoCloud) {
      try { await window.ccoCloud.salvar(dados); } catch (e) { /* erro já exibido no indicador */ }
    }
  }

  // ================= Autocomplete de Endereço (Estilo Uber + Google Places opcional) =================
  const REFERENCIAS_VALPARAISO = [
    { nome: 'Etapa A, Valparaíso I, Valparaíso de Goiás - GO', lat: -16.0715, lon: -47.9818 },
    { nome: 'Etapa B, Valparaíso I, Valparaíso de Goiás - GO', lat: -16.0752, lon: -47.9776 },
    { nome: 'Etapa C, Valparaíso I, Valparaíso de Goiás - GO', lat: -16.0794, lon: -47.9812 },
    { nome: 'Etapa D, Valparaíso I, Valparaíso de Goiás - GO', lat: -16.0758, lon: -47.9862 },
    { nome: 'Etapa E, Valparaíso I, Valparaíso de Goiás - GO', lat: -16.0822, lon: -47.9854 },
    { nome: 'Valparaíso II, Valparaíso de Goiás - GO', lat: -16.0638, lon: -47.9752 },
    { nome: 'Parque Esplanada I, Valparaíso de Goiás - GO', lat: -16.0616, lon: -47.9825 },
    { nome: 'Parque Esplanada II, Valparaíso de Goiás - GO', lat: -16.0595, lon: -47.9882 },
    { nome: 'Parque Esplanada III, Valparaíso de Goiás - GO', lat: -16.0668, lon: -47.9875 },
    { nome: 'Parque Esplanada IV, Valparaíso de Goiás - GO', lat: -16.0706, lon: -47.9922 },
    { nome: 'Parque Esplanada V, Valparaíso de Goiás - GO', lat: -16.0642, lon: -47.9942 },
    { nome: 'Jardim Céu Azul, Valparaíso de Goiás - GO', lat: -16.0558, lon: -47.9994 },
    { nome: 'Cidade Jardins, Valparaíso de Goiás - GO', lat: -16.0610, lon: -47.9688 },
    { nome: 'Parque Rio Branco, Valparaíso de Goiás - GO', lat: -16.0528, lon: -47.9770 },
    { nome: 'Parque São Bernardo, Valparaíso de Goiás - GO', lat: -16.0568, lon: -47.9748 },
    { nome: 'Parque Marajó, Valparaíso de Goiás - GO', lat: -16.0885, lon: -47.9835 },
    { nome: 'Jardim Oriente, Valparaíso de Goiás - GO', lat: -16.0778, lon: -47.9690 },
    { nome: 'Anhanguera A, Valparaíso de Goiás - GO', lat: -16.0912, lon: -47.9965 },
    { nome: 'Anhanguera B, Valparaíso de Goiás - GO', lat: -16.0948, lon: -48.0012 },
    { nome: 'Anhanguera C, Valparaíso de Goiás - GO', lat: -16.0982, lon: -48.0055 },
    { nome: 'Jardim Ipanema, Valparaíso de Goiás - GO', lat: -16.0846, lon: -47.9742 },
    { nome: 'Cruzeiro do Sul, Valparaíso de Goiás - GO', lat: -16.0734, lon: -47.9718 },
    { nome: 'Morada Nobre, Valparaíso de Goiás - GO', lat: -16.0692, lon: -47.9712 },
    { nome: 'Pacaembu, Valparaíso de Goiás - GO', lat: -16.0865, lon: -47.9912 },
    { nome: 'Vila Guaíra, Valparaíso de Goiás - GO', lat: -16.0812, lon: -47.9915 },
    { nome: 'Jardim dos Ipês, Valparaíso de Goiás - GO', lat: -16.0685, lon: -47.9642 },
    { nome: 'Santa Rita, Valparaíso de Goiás - GO', lat: -16.0925, lon: -47.9885 },
    { nome: 'Shopping Sul, BR-040 Km 12, Parque Esplanada III, Valparaíso de Goiás - GO', lat: -16.0683, lon: -47.9854 },
    { nome: 'Prefeitura Municipal de Valparaíso de Goiás, Etapa A, Valparaíso de Goiás - GO', lat: -16.0724, lon: -47.9806 },
    { nome: 'Câmara Municipal de Valparaíso de Goiás, Parque Esplanada III, Valparaíso de Goiás - GO', lat: -16.0672, lon: -47.9862 },
    { nome: 'UPA Valparaíso de Goiás, Parque Marajó, Valparaíso de Goiás - GO', lat: -16.0872, lon: -47.9828 },
    { nome: 'Hospital Municipal (CAIS), Etapa A, Valparaíso de Goiás - GO', lat: -16.0710, lon: -47.9792 },
    { nome: 'BR-040, Valparaíso de Goiás - GO', lat: -16.0695, lon: -47.9838 }
  ];

  let googlePlacesCarregado = false;
  let googlePlacesPromise = null;
  let googleAutoSvc = null;
  let googlePlaceSvc = null;

  function carregarGooglePlaces(chave) {
    if (!chave) return Promise.resolve(false);
    if (googlePlacesCarregado && window.google && window.google.maps && window.google.maps.places) return Promise.resolve(true);
    if (googlePlacesPromise) return googlePlacesPromise;
    googlePlacesPromise = new Promise((resolve) => {
      const sc = document.createElement('script');
      sc.src = 'https://maps.googleapis.com/maps/api/js?key=' + encodeURIComponent(chave) + '&libraries=places&language=pt-BR&region=BR';
      sc.async = true;
      sc.onload = () => {
        if (window.google && window.google.maps && window.google.maps.places) {
          googlePlacesCarregado = true;
          googleAutoSvc = new window.google.maps.places.AutocompleteService();
          googlePlaceSvc = new window.google.maps.places.PlacesService(document.createElement('div'));
          resolve(true);
        } else resolve(false);
      };
      sc.onerror = () => resolve(false);
      document.head.appendChild(sc);
    });
    return googlePlacesPromise;
  }

  function normTexto(s) {
    return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  }

  function extrairComplemento(txt) {
    const m = txt.match(/\b(casa|cs|lote|lt|apto|ap|bloco|bl|sala|loja|lj|chacara|chácara)\s*[:.]?\s*[a-z0-9-]+/gi);
    return m ? m.join(', ') : '';
  }

  function limparParaBusca(txt) {
    return txt
      .replace(/\b(casa|cs|lote|lt|apto|ap|bloco|bl|sala|loja|lj)\s*[:.]?\s*[a-z0-9-]+/gi, '')
      .replace(/\bqd\.?\s*/gi, 'Quadra ')
      .replace(/\br\.\s*/gi, 'Rua ')
      .replace(/\bav\.?\s*/gi, 'Avenida ')
      .replace(/[,;]+/g, ', ')
      .replace(/\s+/g, ' ')
      .replace(/^,\s*|,\s*$/g, '')
      .trim();
  }

  async function buscarViaGoogle(consulta) {
    const chave = dados && dados.config && dados.config.googleMapsKey;
    if (!chave) return null;
    const ok = await carregarGooglePlaces(chave);
    if (!ok || !googleAutoSvc) return null;
    return new Promise((resolve) => {
      const cLat = (dados && dados.config && dados.config.lat) || CENTRO.lat;
      const cLon = (dados && dados.config && dados.config.lon) || CENTRO.lon;
      googleAutoSvc.getPlacePredictions({
        input: consulta,
        componentRestrictions: { country: 'br' },
        location: new window.google.maps.LatLng(cLat, cLon),
        radius: 25000
      }, (preds, status) => {
        if (status !== 'OK' || !Array.isArray(preds)) { resolve(null); return; }
        resolve(preds.slice(0, 6).map((p) => ({
          rotulo: p.description,
          sub: 'Google Maps',
          placeId: p.place_id,
          lat: null,
          lon: null,
          fonte: 'Google'
        })));
      });
    });
  }

  function resolverPlaceGoogle(placeId) {
    return new Promise((resolve) => {
      if (!googlePlaceSvc || !placeId) { resolve(null); return; }
      googlePlaceSvc.getDetails({ placeId, fields: ['geometry', 'formatted_address'] }, (place, status) => {
        if (status === 'OK' && place && place.geometry && place.geometry.location) {
          resolve({
            lat: place.geometry.location.lat(),
            lon: place.geometry.location.lng(),
            rotulo: place.formatted_address || ''
          });
        } else resolve(null);
      });
    });
  }

  function formatarItemPhoton(feat) {
    const p = (feat && feat.properties) || {};
    const g = (feat && feat.geometry && feat.geometry.coordinates) || [];
    if (g.length < 2) return null;
    const partes = [];
    if (p.name && p.name !== p.street) partes.push(p.name);
    if (p.street) partes.push(p.street + (p.housenumber ? ', ' + p.housenumber : ''));
    if (p.district || p.suburb) partes.push(p.district || p.suburb);
    if (p.city) partes.push(p.city);
    if (p.state) partes.push(p.state);
    const rotulo = Array.from(new Set(partes.filter(Boolean))).join(', ');
    if (!rotulo) return null;
    return {
      rotulo,
      sub: [p.district || p.suburb, p.city || 'Valparaíso de Goiás', p.postcode].filter(Boolean).join(' · '),
      lat: Number(g[1]),
      lon: Number(g[0]),
      fonte: 'Mapa'
    };
  }

  async function buscarPhoton(q, cLat, cLon) {
    const url = 'https://photon.komoot.io/api/?q=' + encodeURIComponent(q) + '&lat=' + cLat + '&lon=' + cLon + '&limit=6&lang=default';
    const r = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!r.ok) return [];
    const j = await r.json();
    return (j && Array.isArray(j.features) ? j.features : []).map(formatarItemPhoton).filter(Boolean);
  }

  async function buscarNominatim(q) {
    const url = 'https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&countrycodes=br&limit=6&viewbox=-48.18,-16.22,-47.80,-15.90&bounded=0&q=' + encodeURIComponent(q);
    const r = await fetch(url, { headers: { Accept: 'application/json', 'Accept-Language': 'pt-BR' } });
    if (!r.ok) return [];
    const arr = await r.json();
    return (Array.isArray(arr) ? arr : []).map((x) => {
      const a = x.address || {};
      const rua = a.road || a.pedestrian || a.residential || a.hamlet || '';
      const num = a.house_number ? ', ' + a.house_number : '';
      const bairro = a.suburb || a.neighbourhood || a.quarter || a.city_district || '';
      const cidade = a.city || a.town || a.municipality || 'Valparaíso de Goiás';
      const uf = a.state ? ' - ' + (a.state === 'Goiás' ? 'GO' : (a.state === 'Distrito Federal' ? 'DF' : a.state)) : '';
      const principal = [rua ? rua + num : '', bairro, cidade + uf].filter(Boolean).join(', ');
      return {
        rotulo: principal || x.display_name,
        sub: x.display_name.split(',').slice(0, 4).join(', '),
        lat: Number(x.lat),
        lon: Number(x.lon),
        fonte: 'Mapa'
      };
    }).filter((x) => isFinite(x.lat) && isFinite(x.lon));
  }

  async function buscarEnderecos(consultaBruta) {
    const consulta = String(consultaBruta || '').trim();
    if (consulta.length < 3) return [];

    // 1. Se tiver chave Google Maps configurada, tenta Google Places primeiro
    const doGoogle = await buscarViaGoogle(consulta);
    if (doGoogle && doGoogle.length) return doGoogle;

    const cLat = (dados && dados.config && dados.config.lat) || CENTRO.lat;
    const cLon = (dados && dados.config && dados.config.lon) || CENTRO.lon;
    const comp = extrairComplemento(consulta);
    const limpa = limparParaBusca(consulta);
    const norm = normTexto(consulta);
    const temCidade = /(valparaiso|brasilia|gama|santa maria|luziania|novo gama|cidade ocidental|goias|df)/.test(norm);

    const resultados = [];
    const vistos = new Set();
    const adicionar = (item) => {
      if (!item || !isFinite(item.lat) || !isFinite(item.lon)) return;
      const k = item.lat.toFixed(4) + ',' + item.lon.toFixed(4) + '|' + normTexto(item.rotulo).slice(0, 28);
      if (vistos.has(k)) return;
      vistos.add(k);
      resultados.push(item);
    };

    // 2. Se for CEP (8 dígitos), consulta ViaCEP e geocodifica
    const cepLimpo = consulta.replace(/\D/g, '');
    if (cepLimpo.length === 8) {
      try {
        const rv = await fetch('https://viacep.com.br/ws/' + cepLimpo + '/json/');
        const jv = await rv.json();
        if (jv && !jv.erro) {
          const endCep = [jv.logradouro, jv.bairro, jv.localidade, jv.uf].filter(Boolean).join(', ');
          const geoCep = await buscarNominatim(endCep);
          if (geoCep.length) {
            geoCep.forEach((g) => adicionar({
              rotulo: (jv.logradouro ? jv.logradouro + ', ' : '') + (jv.bairro ? jv.bairro + ', ' : '') + jv.localidade + ' - ' + jv.uf + ' (CEP ' + jv.cep + ')',
              sub: 'ViaCEP · Localização exata',
              lat: g.lat, lon: g.lon, fonte: 'CEP'
            }));
          }
        }
      } catch (e) { /* segue para busca normal */ }
    }

    // 3. Busca online no Photon + Nominatim priorizando Valparaíso de Goiás
    const qBase = temCidade ? (limpa || consulta) : ((limpa || consulta) + ', Valparaíso de Goiás, GO');
    try {
      const [resP, resN] = await Promise.all([
        buscarPhoton(qBase, cLat, cLon).catch(() => []),
        buscarNominatim(qBase).catch(() => [])
      ]);
      const juntados = resN.concat(resP);
      juntados.forEach((item) => {
        const rotFinal = (comp && !normTexto(item.rotulo).includes(normTexto(comp)))
          ? (item.rotulo + ' (' + comp + ')')
          : item.rotulo;
        adicionar(Object.assign({}, item, { rotulo: rotFinal }));
      });
    } catch (e) { /* offline */ }

    // 4. Se não encontrou com a frase completa (ex: "Etapa A, Rua 18, Casa 11"), tenta por partes-chave
    if (!resultados.length && limpa && limpa !== consulta) {
      try {
        const resFallback = await buscarNominatim(limpa + ', Valparaíso de Goiás');
        resFallback.forEach((item) => {
          adicionar(Object.assign({}, item, { rotulo: comp ? (item.rotulo + ' (' + comp + ')') : item.rotulo }));
        });
      } catch (e) { /* ignora */ }
    }

    // 5. Referências locais de Valparaíso de Goiás (funciona até sem internet ou como complemento)
    const tokens = norm.split(/[\s,.-]+/).filter((t) => t.length >= 2 || /^[a-e]$/.test(t));
    REFERENCIAS_VALPARAISO.forEach((ref) => {
      const rn = normTexto(ref.nome);
      const bate = tokens.some((t) => rn.includes(t)) && (rn.includes(norm) || tokens.filter((t) => rn.includes(t)).length >= Math.min(2, tokens.length));
      if (bate) {
        const rot = consulta.length > 6 && !rn.includes(norm)
          ? (consulta + ' — ' + ref.nome)
          : ref.nome;
        adicionar({ rotulo: rot, sub: 'Referência Valparaíso de Goiás (fixação rápida)', lat: ref.lat, lon: ref.lon, fonte: 'Referência' });
      }
    });

    return resultados.slice(0, 7);
  }

  async function reverterEndereco(lat, lon) {
    try {
      const url = 'https://nominatim.openstreetmap.org/reverse?format=json&lat=' + lat + '&lon=' + lon + '&zoom=18&addressdetails=1';
      const r = await fetch(url, { headers: { Accept: 'application/json', 'Accept-Language': 'pt-BR' } });
      if (!r.ok) return '';
      const j = await r.json();
      const a = (j && j.address) || {};
      const rua = a.road || a.pedestrian || a.residential || '';
      const num = a.house_number ? ', ' + a.house_number : '';
      const bairro = a.suburb || a.neighbourhood || a.quarter || '';
      const cidade = a.city || a.town || a.municipality || '';
      return [rua ? rua + num : '', bairro, cidade].filter(Boolean).join(', ') || (j && j.display_name ? j.display_name.split(',').slice(0, 3).join(', ') : '');
    } catch (e) {
      return '';
    }
  }

  const CHAVE_CACHE_GEO_REV = 'cco_geo_reverso_v2';
  const cacheGeoReversoMem = (() => {
    try {
      const raw = localStorage.getItem(CHAVE_CACHE_GEO_REV);
      return raw ? JSON.parse(raw) : {};
    } catch (e) { return {}; }
  })();

  function salvarCacheGeoReverso() {
    try {
      const chaves = Object.keys(cacheGeoReversoMem);
      if (chaves.length > 300) {
        chaves.slice(0, chaves.length - 300).forEach((k) => { delete cacheGeoReversoMem[k]; });
      }
      localStorage.setItem(CHAVE_CACHE_GEO_REV, JSON.stringify(cacheGeoReversoMem));
    } catch (e) { /* ignora */ }
  }

  function chaveGeoCoord(lat, lon) {
    const la = Number(lat);
    const lo = Number(lon);
    if (!isFinite(la) || !isFinite(lo)) return '';
    return la.toFixed(5) + ',' + lo.toFixed(5);
  }

  function obterGeoCacheConfirmado(lat, lon) {
    const k = chaveGeoCoord(lat, lon);
    if (!k) return null;
    const item = cacheGeoReversoMem[k];
    return (item && item.confirmado) ? item : null;
  }

  function formatarCepBr(cep) {
    const dig = String(cep || '').replace(/\D/g, '');
    if (dig.length === 8) return dig.slice(0, 5) + '-' + dig.slice(5);
    return String(cep || '').trim();
  }

  function abreviarUfBr(estado) {
    const s = normTexto(estado || '');
    if (!s) return '';
    if (s.includes('distrito federal') || s === 'df') return 'DF';
    if (s.includes('goias') || s === 'go') return 'GO';
    if (s.includes('minas gerais') || s === 'mg') return 'MG';
    if (s.includes('bahia') || s === 'ba') return 'BA';
    if (s.includes('sao paulo') || s === 'sp') return 'SP';
    return String(estado).trim().slice(0, 2).toUpperCase();
  }

  function verificarSeCidadeEhValparaiso(cidade, bairro, uf, enderecoTexto) {
    const ufNorm = abreviarUfBr(uf);
    if (ufNorm && ufNorm !== 'GO') return false;
    const cidN = normTexto(cidade || '');
    const baiN = normTexto(bairro || '');
    const txtN = normTexto(enderecoTexto || '');
    if (cidN.includes('valparaiso de goias') || cidN === 'valparaiso') return true;
    if (cidN && !cidN.includes('valparaiso')) return false;
    if (baiN.includes('valparaiso de goias')) return true;
    if (txtN.includes('valparaiso de goias')) return true;
    return null; // indeterminado pela string
  }

  function montarRegiaoCidadeVerificada(bairro, cidade, uf) {
    const ufSig = abreviarUfBr(uf);
    const bLimpo = String(bairro || '').trim();
    const cLimpo = String(cidade || '').trim();
    // No Distrito Federal, destaca a Região Administrativa (Gama, Santa Maria, Recanto das Emas, etc.) + Brasília - DF
    if (ufSig === 'DF') {
      if (bLimpo && normTexto(bLimpo) !== normTexto(cLimpo)) {
        return bLimpo + (cLimpo ? ', ' + cLimpo : '') + ' - DF';
      }
      return (cLimpo || bLimpo || 'Distrito Federal') + ' - DF';
    }
    if (cLimpo) {
      return cLimpo + (ufSig ? ' - ' + ufSig : '');
    }
    if (bLimpo) {
      return bLimpo + (ufSig ? ' - ' + ufSig : '');
    }
    return ufSig || '';
  }

  // Consulta real em múltiplas bases (Google Maps -> OSM Nominatim -> Photon Komoot -> BigDataCloud).
  // NUNCA inventa ou chuta cidade/região: se não confirmar online, informa explicitamente dúvida + latitude/longitude.
  async function reverterEnderecoCompleto(lat, lon) {
    const la = Number(lat);
    const lo = Number(lon);
    if (!isFinite(la) || !isFinite(lo)) return null;
    const chave = chaveGeoCoord(la, lo);
    if (cacheGeoReversoMem[chave] && cacheGeoReversoMem[chave].confirmado && cacheGeoReversoMem[chave].enderecoCompleto) {
      return cacheGeoReversoMem[chave];
    }

    let resultado = null;

    // 1. Google Maps Geocoding API (quando configurada pelo Admin Mestre em Mapa e Setores)
    const gKey = dados && dados.config && String(dados.config.googleMapsKey || '').trim();
    if (gKey) {
      try {
        const uG = 'https://maps.googleapis.com/maps/api/geocode/json?latlng=' + la + ',' + lo + '&language=pt-BR&key=' + encodeURIComponent(gKey);
        const rG = await fetch(uG);
        if (rG.ok) {
          const jG = await rG.json();
          const res0 = jG && Array.isArray(jG.results) && jG.results[0];
          if (res0) {
            const comps = res0.address_components || [];
            const pegar = (tipo) => {
              const f = comps.find((c) => Array.isArray(c.types) && c.types.includes(tipo));
              return f ? f.long_name : '';
            };
            const pegarCurto = (tipo) => {
              const f = comps.find((c) => Array.isArray(c.types) && c.types.includes(tipo));
              return f ? f.short_name : '';
            };
            const rua = pegar('route');
            const num = pegar('street_number');
            const bairro = pegar('sublocality_level_1') || pegar('sublocality') || pegar('neighborhood');
            const cidade = pegar('administrative_area_level_2') || pegar('locality');
            const uf = abreviarUfBr(pegarCurto('administrative_area_level_1'));
            const cep = formatarCepBr(pegar('postal_code'));
            const regiaoCidade = montarRegiaoCidadeVerificada(bairro, cidade, uf);
            const endComp = res0.formatted_address || [rua ? (rua + (num ? ', ' + num : '')) : '', bairro, cidade ? (cidade + (uf ? ' - ' + uf : '')) : '', cep ? ('CEP ' + cep) : ''].filter(Boolean).join(', ');
            resultado = {
              confirmado: true,
              parcial: false,
              logradouro: rua ? (rua + (num ? ', ' + num : '')) : '',
              bairro,
              cidade,
              uf,
              cep,
              regiaoCidade,
              ehValparaisoReal: verificarSeCidadeEhValparaiso(cidade, bairro, uf, endComp),
              enderecoCompleto: endComp,
              fonteGeo: 'Google Maps'
            };
          }
        }
      } catch (e) { /* segue para Nominatim */ }
    }

    // 2. OpenStreetMap Nominatim Reverse (exato: logradouro, quadra, RA/bairro, município, UF e CEP)
    if (!resultado) {
      try {
        const uN = 'https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=' + la + '&lon=' + lo + '&zoom=18&addressdetails=1&accept-language=pt-BR';
        const rN = await fetch(uN, { headers: { Accept: 'application/json' } });
        if (rN.ok) {
          const jN = await rN.json();
          if (jN && !jN.error && jN.address) {
            const a = jN.address;
            const rua = a.road || a.pedestrian || a.residential || a.footway || a.highway || a.square || a.hamlet || '';
            const num = a.house_number ? ', ' + a.house_number : '';
            const quadra = a.city_block || a.neighbourhood || a.quarter || '';
            const bairro = a.suburb || a.city_district || a.borough || a.town || '';
            const cidade = a.city || a.municipality || a.town || a.village || '';
            const uf = abreviarUfBr(a.state || (a['ISO3166-2-lvl4'] ? a['ISO3166-2-lvl4'].split('-')[1] : ''));
            const cep = formatarCepBr(a.postcode || '');

            const partesEnd = [];
            if (rua) partesEnd.push(rua + num);
            else if (jN.name) partesEnd.push(jN.name);
            if (quadra && normTexto(quadra) !== normTexto(rua) && normTexto(quadra) !== normTexto(bairro)) partesEnd.push(quadra);
            if (bairro && normTexto(bairro) !== normTexto(cidade)) partesEnd.push(bairro);
            if (cidade) partesEnd.push(cidade + (uf ? ' - ' + uf : ''));
            else if (uf) partesEnd.push(uf);
            if (cep) partesEnd.push('CEP ' + cep);

            const regiaoCidade = montarRegiaoCidadeVerificada(bairro || quadra, cidade, uf);
            const endComp = partesEnd.length ? partesEnd.join(', ') : (jN.display_name || '');

            if (endComp) {
              resultado = {
                confirmado: true,
                parcial: !rua && !jN.name,
                logradouro: rua ? (rua + num) : (jN.name || ''),
                bairro: bairro || quadra,
                cidade,
                uf,
                cep,
                regiaoCidade,
                ehValparaisoReal: verificarSeCidadeEhValparaiso(cidade, bairro || quadra, uf, endComp),
                enderecoCompleto: endComp,
                fonteGeo: 'OpenStreetMap (Nominatim)'
              };
            }
          }
        }
      } catch (e) { /* segue para Photon */ }
    }

    // 3. Photon (Komoot / OpenStreetMap) Reverse — rápido, gratuito, com rua, bairro, cidade, UF e CEP
    if (!resultado) {
      try {
        const uP = 'https://photon.komoot.io/reverse?lat=' + la + '&lon=' + lo;
        const rP = await fetch(uP, { headers: { Accept: 'application/json' } });
        if (rP.ok) {
          const jP = await rP.json();
          const feat = jP && Array.isArray(jP.features) && jP.features[0];
          const p = feat && feat.properties;
          if (p) {
            const rua = p.street || p.name || '';
            const num = p.housenumber ? ', ' + p.housenumber : '';
            const bairro = p.district || p.locality || '';
            const cidade = p.city || p.county || '';
            const uf = abreviarUfBr(p.state || '');
            const cep = formatarCepBr(p.postcode || '');

            const partesEnd = [];
            if (rua) partesEnd.push(rua + num);
            if (bairro && normTexto(bairro) !== normTexto(rua) && normTexto(bairro) !== normTexto(cidade)) partesEnd.push(bairro);
            if (cidade) partesEnd.push(cidade + (uf ? ' - ' + uf : ''));
            else if (uf) partesEnd.push(uf);
            if (cep) partesEnd.push('CEP ' + cep);

            const regiaoCidade = montarRegiaoCidadeVerificada(bairro, cidade, uf);
            const endComp = partesEnd.join(', ');
            if (endComp) {
              resultado = {
                confirmado: true,
                parcial: !p.street,
                logradouro: rua ? (rua + num) : '',
                bairro,
                cidade,
                uf,
                cep,
                regiaoCidade,
                ehValparaisoReal: verificarSeCidadeEhValparaiso(cidade, bairro, uf, endComp),
                enderecoCompleto: endComp,
                fonteGeo: 'OpenStreetMap (Photon)'
              };
            }
          }
        }
      } catch (e) { /* segue para BigDataCloud */ }
    }

    // 4. BigDataCloud Reverse — confirma cidade/RA/UF/CEP quando Nominatim e Photon falham (informa que o logradouro exato ficou pendente + lat/lon)
    if (!resultado) {
      try {
        const uB = 'https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=' + la + '&longitude=' + lo + '&localityLanguage=pt';
        const rB = await fetch(uB);
        if (rB.ok) {
          const jB = await rB.json();
          const loc = jB.locality || '';
          const cid = jB.city || '';
          const uf = abreviarUfBr(jB.principalSubdivision || '');
          const cep = formatarCepBr(jB.postcode || '');
          if (loc || cid) {
            const regiaoCidade = montarRegiaoCidadeVerificada(loc, cid, uf);
            const endComp = [loc, cid && normTexto(cid) !== normTexto(loc) ? cid : '', uf, cep ? ('CEP ' + cep) : ''].filter(Boolean).join(', ') +
              ' (logradouro exato não confirmado — Coords.: ' + la.toFixed(5) + ', ' + lo.toFixed(5) + ')';
            resultado = {
              confirmado: true,
              parcial: true,
              logradouro: '',
              bairro: loc,
              cidade: cid,
              uf,
              cep,
              regiaoCidade,
              ehValparaisoReal: verificarSeCidadeEhValparaiso(cid, loc, uf, endComp),
              enderecoCompleto: endComp,
              fonteGeo: 'BigDataCloud (Região confirmada)'
            };
          }
        }
      } catch (e) { /* sem internet */ }
    }

    // 5. Sem confirmação online: NÃO chuta cidade nem região — deixa em dúvida com latitude/longitude exatas
    if (!resultado) {
      return {
        confirmado: false,
        parcial: true,
        logradouro: '',
        bairro: '',
        cidade: '',
        uf: '',
        cep: '',
        regiaoCidade: 'Localidade não confirmada (sem consulta online)',
        ehValparaisoReal: null,
        enderecoCompleto: 'Endereço não confirmado — Latitude ' + la.toFixed(5) + ', Longitude ' + lo.toFixed(5),
        fonteGeo: 'Sem consulta online'
      };
    }

    cacheGeoReversoMem[chave] = resultado;
    salvarCacheGeoReverso();
    return resultado;
  }

  function ligarAutocompleteEndereco(inputEl, listaEl, statusEl, onSelecionar) {
    if (!inputEl || !listaEl) return { buscarAgora: async () => null };
    let timer = null;
    let reqId = 0;

    function fecharLista() {
      listaEl.innerHTML = '';
      listaEl.classList.add('oculto');
    }

    async function selecionarItem(item) {
      fecharLista();
      let lat = item.lat, lon = item.lon, rotulo = item.rotulo;
      if ((lat == null || lon == null) && item.placeId) {
        if (statusEl) statusEl.textContent = 'Obtendo coordenadas exatas no Google Maps...';
        const det = await resolverPlaceGoogle(item.placeId);
        if (det) {
          lat = det.lat; lon = det.lon;
          if (det.rotulo) rotulo = det.rotulo;
        }
      }
      inputEl.value = rotulo;
      if (isFinite(lat) && isFinite(lon)) {
        if (typeof onSelecionar === 'function') onSelecionar({ lat, lon, rotulo, fonte: item.fonte });
      }
    }

    async function executarBusca(autoSelecionarPrimeiro) {
      const txt = inputEl.value.trim();
      if (txt.length < 3) { fecharLista(); return null; }
      const meuId = ++reqId;
      listaEl.innerHTML = '<div class="auto-item carregando">Buscando endereço...</div>';
      listaEl.classList.remove('oculto');
      const itens = await buscarEnderecos(txt);
      if (meuId !== reqId) return null;
      if (!itens.length) {
        listaEl.innerHTML = '<div class="auto-item vazio-auto">Nenhum endereço exato encontrado. Tente incluir a Etapa/Bairro ou use "Marcar local no mapa".</div>';
        return null;
      }
      if (autoSelecionarPrimeiro) {
        await selecionarItem(itens[0]);
        return itens[0];
      }
      listaEl.innerHTML = itens.map((it, idx) =>
        '<button type="button" class="auto-item" data-idx="' + idx + '">' +
          '<span class="auto-prin">' + esc(it.rotulo) + '</span>' +
          '<span class="auto-sub">' + esc(it.sub || '') + '</span>' +
        '</button>'
      ).join('');
      listaEl.querySelectorAll('.auto-item[data-idx]').forEach((btn) => {
        btn.addEventListener('click', () => selecionarItem(itens[Number(btn.dataset.idx)]));
      });
      return itens;
    }

    inputEl.addEventListener('input', () => {
      clearTimeout(timer);
      if (inputEl.value.trim().length < 3) { fecharLista(); return; }
      timer = setTimeout(() => executarBusca(false), 320);
    });

    inputEl.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape') fecharLista();
      if (ev.key === 'Enter') {
        ev.preventDefault();
        clearTimeout(timer);
        executarBusca(true);
      }
    });

    document.addEventListener('click', (ev) => {
      if (!listaEl.contains(ev.target) && ev.target !== inputEl) fecharLista();
    });

    return { buscarAgora: () => executarBusca(true), fecharLista };
  }

  // ================= Modal =================
  function abrirModal(titulo, corpo, botoes) {
    $('modalTitulo').textContent = titulo;
    $('modalCorpo').innerHTML = corpo;
    const rod = $('modalRodape');
    rod.innerHTML = '';
    (botoes || []).forEach((b) => {
      const el = document.createElement('button');
      el.className = 'btn ' + (b.classe || '');
      el.textContent = b.rotulo;
      el.addEventListener('click', () => b.fn && b.fn());
      rod.appendChild(el);
    });
    $('modalFundo').classList.remove('oculto');
  }
  function fecharModal() {
    $('modalFundo').classList.add('oculto');
    $('modalCorpo').innerHTML = '';
    if (confirmacaoPendente) { const r = confirmacaoPendente; confirmacaoPendente = null; r(false); }
  }
  function confirmar(msg, rotulo, rotuloNao) {
    return new Promise((resolve) => {
      abrirModal('Confirmação', '<p>' + esc(msg) + '</p>', [
        { rotulo: rotuloNao || 'Cancelar', fn: () => fecharModal() },
        { rotulo: rotulo || 'Confirmar', classe: 'btn-primario', fn: () => { confirmacaoPendente = null; fecharModal(); resolve(true); } }
      ]);
      confirmacaoPendente = resolve;
    });
  }
  function alerta(msg, titulo) {
    abrirModal(titulo || 'Atenção', '<p>' + esc(msg) + '</p>', [{ rotulo: 'OK', classe: 'btn-primario', fn: fecharModal }]);
  }
  function erroInline(msg) {
    const e = $('mErro');
    if (e) e.textContent = msg;
    toast(msg, true);
  }

  // ================= Dados iniciais / normalização =================
  function configPadrao() {
    return {
      lat: CENTRO.lat, lon: CENTRO.lon, zoom: CENTRO.zoom,
      setores: ['Setor 01', 'Setor 02', 'Setor 03', 'Setor 04', 'Setor 05', 'Setor 06'],
      catalogoVersao: 3,
      catalogoCrimes: JSON.parse(JSON.stringify(CATALOGO_PADRAO)),
      focoVersao: 2,
      focoSetores: {},
      coresSetores: {
        'Setor 01': '#3B82F6', 'Setor 02': '#10B981', 'Setor 03': '#F59E0B',
        'Setor 04': '#A855F7', 'Setor 05': '#EC4899', 'Setor 06': '#06B6D4'
      },
      areasSetoresVersao: 2,
      areasSetoresApagadoManual: false,
      areasSetores: JSON.parse(JSON.stringify(AREAS_SETORES_SUGERIDAS)),
      tema: 'noturno',
      googleMapsKey: '',
      gps: { ativo: false, modo: 'traccar', url: '', auth: 'token', token: '', usuario: '', senha: '', intervalo: 10 }
    };
  }
  function normalizar(d) {
    const base = configPadrao();
    d = d || {};
    d.config = Object.assign({}, base, d.config || {});
    d.config.gps = Object.assign({}, base.gps, (d.config && d.config.gps) || {});
    d.config.googleMapsKey = String(d.config.googleMapsKey || '').trim();
    if (!Array.isArray(d.config.setores) || !d.config.setores.length) d.config.setores = base.setores;
    if (!Array.isArray(d.config.efetivoOcultosLogin)) d.config.efetivoOcultosLogin = [];
    const bRaw = (d.config.backupInfo && typeof d.config.backupInfo === 'object') ? d.config.backupInfo : {};
    const freqNum = Number(bRaw.frequenciaDias);
    d.config.backupInfo = {
      frequenciaDias: [1, 3, 7, 15, 30].includes(freqNum) ? freqNum : 7,
      ultimoEm: bRaw.ultimoEm || null,
      ultimoPor: String(bRaw.ultimoPor || ''),
      ultimoArquivo: String(bRaw.ultimoArquivo || ''),
      ultimoHash: String(bRaw.ultimoHash || ''),
      historico: Array.isArray(bRaw.historico) ? bRaw.historico.slice(0, 30) : []
    };
    d.efetivo = (Array.isArray(d.efetivo) ? d.efetivo : []).map((e) => Object.assign({ nomeCompleto: '', cargo: '', foto: '', loginVinculado: '' }, e));
    d.frota = (Array.isArray(d.frota) ? d.frota : []).map((v) => {
      const vv = Object.assign(
        { id: uid(), prefixo: '', placa: '', modelo: '', origem: O_MAN, imei: '', imeiCelular: '', setor: d.config.setores[0], status: 'Disponível', motivo: '', lat: null, lon: null, fonteLoc: '', atualizadoEm: null, ultimaPosValparaiso: null, composicao: [], relato: RELATO_VAZIO() },
        v
      );
      if (!vv.ultimaPosValparaiso && vv.lat != null && vv.lon != null && pontoDentroDeValparaiso(Number(vv.lat), Number(vv.lon), d.config.areasSetores)) {
        vv.ultimaPosValparaiso = {
          lat: Number(vv.lat),
          lon: Number(vv.lon),
          setor: vv.setor || d.config.setores[0],
          em: vv.atualizadoEm || new Date().toISOString()
        };
      }
      return vv;
    });
    d.historico = Array.isArray(d.historico) ? d.historico : [];
    if (d.config.catalogoVersao !== 3 || !Array.isArray(d.config.catalogoCrimes) || !d.config.catalogoCrimes.length || !d.config.catalogoCrimes.every((c) => c && c.categoria && Array.isArray(c.itens))) {
      d.config.catalogoCrimes = base.catalogoCrimes;
      d.config.catalogoVersao = 3;
    }
    if (d.config.focoVersao !== 2 || !d.config.focoSetores || typeof d.config.focoSetores !== 'object') { d.config.focoSetores = {}; d.config.focoVersao = 2; }
    if (!d.config.coresSetores || typeof d.config.coresSetores !== 'object') d.config.coresSetores = {};
    d.config.setores.forEach((s, i) => {
      if (!d.config.coresSetores[s]) d.config.coresSetores[s] = CORES_SETOR_PADRAO[i % CORES_SETOR_PADRAO.length];
    });
    const areasLimpas = {};
    if (d.config.areasSetores && typeof d.config.areasSetores === 'object') {
      Object.keys(d.config.areasSetores).forEach((s) => {
        const pts = d.config.areasSetores[s];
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
        if (conv.length >= 3) areasLimpas[s] = conv;
      });
    }
    const qtdPoligonosValidos = Object.keys(areasLimpas).length;
    if (qtdPoligonosValidos > 0) {
      d.config.areasSetores = areasLimpas;
      d.config.areasSetoresVersao = 2;
    } else if (d.config.areasSetoresVersao >= 2 && d.config.areasSetoresApagadoManual === true) {
      d.config.areasSetores = {};
      d.config.areasSetoresVersao = 2;
    } else {
      // Recuperação automática do modelo de Valparaíso (corrige bancos anteriores sem polígonos salvos)
      d.config.areasSetores = JSON.parse(JSON.stringify(AREAS_SETORES_SUGERIDAS));
      d.config.areasSetoresVersao = 2;
      d.config.areasSetoresApagadoManual = false;
    }
    d.ocorrencias = (Array.isArray(d.ocorrencias) ? d.ocorrencias : []).map((o) => {
      const oo = Object.assign({}, o);
      if (!Array.isArray(oo.condutas) || !oo.condutas.length) oo.condutas = [oo.tipo || 'Outros'];
      if (!Array.isArray(oo.categorias) || !oo.categorias.length) oo.categorias = Array.from(new Set(oo.condutas.map((c) => categoriaEm(d.config.catalogoCrimes, c) || OUTROS_CAT)));
      oo.tipo = oo.condutas.join('; ');
      return oo;
    });
    d.turnos = (Array.isArray(d.turnos) ? d.turnos : [])
      .filter((t) => t && t.id)
      .sort((a, b) => new Date(b.encerradoEm || 0) - new Date(a.encerradoEm || 0));
    d.auditoriaTurnos = (Array.isArray(d.auditoriaTurnos) ? d.auditoriaTurnos : [])
      .filter((a) => a && a.id)
      .sort((a, b) => new Date(b.excluidoEm || 0) - new Date(a.excluidoEm || 0));
    d.pontosTurno = (Array.isArray(d.pontosTurno) ? d.pontosTurno : [])
      .filter((p) => p && p.id && p.em)
      .sort((a, b) => new Date(a.em || 0) - new Date(b.em || 0))
      .slice(-2500);
    const plRaw = (d.plantao && typeof d.plantao === 'object') ? d.plantao : {};
    d.plantao = {
      atual: (plRaw.atual && plRaw.atual.id) ? plRaw.atual : null,
      historico: (Array.isArray(plRaw.historico) ? plRaw.historico : [])
        .filter((x) => x && x.id)
        .sort((a, b) => new Date(b.assumidoEm || 0) - new Date(a.assumidoEm || 0))
    };
    d.versao = 1;
    return d;
  }
  function criarDadosIniciais() {
    const agora = new Date().toISOString();
    const nomes = [['2001', 'Silva', 'Chefe de Equipe'], ['2002', 'Souza', 'Motorista'], ['2003', 'Oliveira', 'Patrulheiro'],
      ['2004', 'Santos', 'Chefe de Equipe'], ['2005', 'Pereira', 'Motorista'], ['2006', 'Costa', 'Patrulheiro'],
      ['2007', 'Rodrigues', 'Chefe de Equipe'], ['2008', 'Almeida', 'Motorista'], ['2009', 'Lima', 'Patrulheiro'], ['2010', 'Carvalho', 'Patrulheiro']];
    const c = CENTRO;
    const d = {
      config: configPadrao(),
      efetivo: nomes.map((n) => ({ matricula: n[0], nome: n[1], funcao: n[2] })),
      frota: [
        { id: 'vtr-01', prefixo: 'VTR-01', placa: 'ABC1D23', modelo: 'Toyota Hilux', origem: O_HIB, imei: '350000000000001', imeiCelular: 'cel-vtr01', setor: 'Setor 01', status: 'Em Operação', motivo: '', lat: c.lat + 0.012, lon: c.lon - 0.010, fonteLoc: 'Manual', atualizadoEm: agora, composicao: [{ matricula: '2001', chefe: true }, { matricula: '2002', chefe: false }, { matricula: '2003', chefe: false }] },
        { id: 'vtr-02', prefixo: 'VTR-02', placa: 'DEF2E34', modelo: 'Chevrolet S10', origem: O_TRK, imei: '350000000000002', imeiCelular: '', setor: 'Setor 02', status: 'Em Operação', motivo: '', lat: c.lat - 0.010, lon: c.lon + 0.012, fonteLoc: 'Manual', atualizadoEm: agora, composicao: [{ matricula: '2004', chefe: true }, { matricula: '2005', chefe: false }] },
        { id: 'gt-03', prefixo: 'GT-03', placa: 'GHI3F45', modelo: 'Renault Duster', origem: O_CEL, imei: '', imeiCelular: 'cel-gt03', setor: 'Setor 03', status: 'Disponível', motivo: '', lat: c.lat + 0.002, lon: c.lon + 0.004, fonteLoc: 'Manual', atualizadoEm: agora, composicao: [] },
        { id: 'vtr-04', prefixo: 'VTR-04', placa: 'JKL4G56', modelo: 'Fiat Toro', origem: O_MAN, imei: '', imeiCelular: '', setor: 'Setor 04', status: 'Em Manutenção', motivo: 'Revisão de 10.000 km e troca de pastilhas de freio', lat: c.lat - 0.004, lon: c.lon - 0.006, fonteLoc: 'Manual', atualizadoEm: agora, composicao: [] },
        { id: 'gt-05', prefixo: 'GT-05', placa: 'MNO5H67', modelo: 'Ford Ranger', origem: O_TRK, imei: '350000000000005', imeiCelular: '', setor: 'Setor 05', status: 'Baixada', motivo: 'Sinistro: colisão traseira, aguardando perícia', lat: c.lat + 0.006, lon: c.lon - 0.015, fonteLoc: 'Manual', atualizadoEm: agora, composicao: [] }
      ],
      historico: [{ em: agora, texto: 'Sistema iniciado com dados de exemplo (5 viaturas e 10 integrantes).' }]
    };
    return normalizar(d);
  }

  // ================= Filtros =================
  function listaSetores() {
    const s = dados.config.setores.slice();
    dados.frota.forEach((v) => { if (v.setor && !s.includes(v.setor)) s.push(v.setor); });
    return s;
  }
  function passaFiltro(v) {
    if (filtros.status !== 'Todos' && v.status !== filtros.status) return false;
    if (filtros.setor !== 'Todos' && v.setor !== filtros.setor) return false;
    const b = filtros.busca.trim().toLowerCase();
    if (!b) return true;
    const alvo = [v.prefixo, v.placa, v.modelo].concat(v.composicao.map((c) => {
      const e = efetivoPor(c.matricula);
      return c.matricula + ' ' + (e ? e.nome + ' ' + (e.nomeCompleto || '') : '');
    })).join(' ').toLowerCase();
    return alvo.includes(b);
  }
  function opcoes(sel, lista, valor) {
    sel.innerHTML = lista.map((o) => '<option value="' + esc(o.v) + '">' + esc(o.t) + '</option>').join('');
    if (valor != null && lista.some((o) => o.v === valor)) sel.value = valor;
  }
  function popularSelects() {
    const set = listaSetores();
    opcoes($('filtroStatus'), [{ v: 'Todos', t: 'Todos os status' }].concat(STATUS.map((s) => ({ v: s, t: s }))), filtros.status);
    opcoes($('filtroSetor'), [{ v: 'Todos', t: 'Todos os setores' }].concat(set.map((s) => ({ v: s, t: s }))), filtros.setor);
    opcoes($('fSetor'), set.map((s) => ({ v: s, t: s })), $('fSetor').value);
    const fs = $('fStatus');
    const anterior = fs.value || 'Disponível';
    opcoes(fs, STATUS.map((s) => ({ v: s, t: s })), anterior);
    popularSelectsOc();
  }

  // ================= Render =================
  function renderContadores() {
    const n = (s) => dados.frota.filter((v) => v.status === s).length;
    $('cntTotal').textContent = dados.frota.length;
    $('cntOperacao').textContent = n('Em Operação');
    $('cntDisponivel').textContent = n('Disponível');
    $('cntManutencao').textContent = n('Em Manutenção');
    $('cntBaixada').textContent = n('Baixada');
    document.querySelectorAll('.contador').forEach((b) => b.classList.toggle('ativo', b.dataset.filtro === filtros.status));
  }

  function resumoComp(v) {
    return v.composicao.map((c) => {
      const e = efetivoPor(c.matricula);
      return c.matricula + ' ' + (e ? e.nome : '?') + (c.chefe ? ' (Chefe)' : '');
    }).join(', ');
  }

  function htmlRelato(v) {
    const r = v.relato;
    if (!r || !(r.local || r.descricao || r.situacao)) return '';
    return '<div class="relato"><b>Relato do chefe' + (r.em ? ' (' + fmtHora(r.em) + ')' : '') + ':</b> ' +
      (r.situacao ? '<span class="badge-sit' + (r.situacao === 'Resolvido' ? ' ok' : '') + '">' + esc(r.situacao) + '</span> ' : '') +
      esc(r.local) + (r.descricao ? ' — ' + esc(r.descricao) : '') + '</div>';
  }

  function htmlCard(v) {
    const opts = STATUS.map((s) => '<option' + (s === v.status ? ' selected' : '') + '>' + s + '</option>').join('');
    const equipe = v.composicao.length
      ? v.composicao.map((c) => {
        const e = efetivoPor(c.matricula) || { matricula: c.matricula, nome: '?', funcao: '?' };
        return '<div class="equipe-linha ' + (c.chefe ? 'chefe' : '') + '">' + avatarHtml(e, 'p') + '<span>' + (c.chefe ? '★ ' : '') + esc(c.matricula) + ' - ' + esc(e.nome) + ' (' + esc(e.funcao) + ')' + (e.cargo ? ' · ' + esc(e.cargo) : '') + '</span></div>';
      }).join('')
      : '<i>Sem equipe empenhada</i>';
    const id = esc(v.id);
    const alertaApoio = v.relato && v.relato.situacao === 'Aguardando apoio';
    const transmitindoAqui = !!(gpsTransmissaoAtual && gpsTransmissaoAtual.vtrId === v.id);
    const leitura = ehLeitura();
    const permGps = podeControlarGpsViatura(v);
    const podeVerExt = podeVerInfoExternaViatura(v);
    const foraAgora = (v.lat != null && v.lon != null && !pontoDentroDeValparaiso(Number(v.lat), Number(v.lon)));
    const ocultarExterna = foraAgora && !podeVerExt;
    const ultValp = v.ultimaPosValparaiso;

    let setorDiffTxt = '';
    let localizacaoLinhaHtml = '';
    if (ocultarExterna) {
      const setorUlt = (ultValp && ultValp.setor) ? ultValp.setor : v.setor;
      const horaUlt = (ultValp && ultValp.em) ? (' · ' + fmtHora(ultValp.em)) : (v.atualizadoEm ? ' · ' + fmtHora(v.atualizadoEm) : '');
      localizacaoLinhaHtml = '<div class="card-meta">Localização: Último registro em Valparaíso (' + esc(setorUlt) + ')' + esc(horaUlt) + '</div>';
    } else {
      const setorMapaReal = (v.lat != null && v.lon != null) ? setorDoPonto(v.lat, v.lon) : null;
      const geoVtr = (v.lat != null && v.lon != null) ? obterGeoCacheConfirmado(v.lat, v.lon) : null;
      const regForaCard = (geoVtr && geoVtr.regiaoCidade) ? geoVtr.regiaoCidade : (v.regiaoAtual || 'Região externa não confirmada');
      setorDiffTxt = (setorMapaReal && setorMapaReal !== v.setor)
        ? (' · No mapa: ' + setorMapaReal)
        : (setorMapaReal ? ' · Posição confirmada no setor' : (foraAgora ? (' · FORA DE VALPARAÍSO (' + regForaCard + ')') : ''));
      const endVerifCard = (geoVtr && geoVtr.enderecoCompleto) ? geoVtr.enderecoCompleto : (v.enderecoAtual || '');
      localizacaoLinhaHtml = '<div class="card-meta">Localização: ' + esc(v.fonteLoc || 'sem localização (opcional)') + (v.atualizadoEm ? ' · ' + fmtHora(v.atualizadoEm) : '') + '</div>' +
        (endVerifCard ? '<div class="card-meta"><b>Endereço verificado:</b> ' + esc(endVerifCard) + '</div>' : '');
    }

    let btnGpsHtml = '';
    if (!leitura) {
      if (transmitindoAqui) {
        btnGpsHtml = '<button class="btn btn-mini btn-gps-ligado" data-acao="desligar-gps-vtr" data-id="' + id + '" title="Desligar envio de GPS (almoço, intervalo ou pausa)">GPS Ligado (Desligar)</button>';
      } else if (permGps.ok) {
        btnGpsHtml = '<button class="btn btn-mini btn-gps-assumir" data-acao="assumir-gps-vtr" data-id="' + id + '" title="' + esc(permGps.dica || 'Opcional: ligar GPS desta viatura') + '">Ligar GPS (Chefe/CCO)</button>';
      }
    }

    return '<div class="card-vtr ' + CLASSE_ST[v.status] + (alertaApoio ? ' alerta-apoio' : '') + (transmitindoAqui ? ' gps-transmitindo-card' : '') + '">' +
      '<div class="card-topo"><span class="card-prefixo">' + esc(v.prefixo) + '</span><span class="badge ' + CLASSE_ST[v.status] + '">' + esc(v.status) + '</span></div>' +
      '<div class="card-meta">' + esc(v.placa || '-') + ' · ' + esc(v.modelo || '-') + ' · <b>' + esc(v.setor) + '</b>' + esc(setorDiffTxt) + '</div>' +
      (ocultarExterna ? '' : htmlPainelGpsVivoVtr(v)) +
      localizacaoLinhaHtml +
      (v.motivo ? '<div class="motivo">Motivo: ' + esc(v.motivo) + '</div>' : '') +
      htmlRelato(v) +
      '<div class="card-equipe">' + equipe + '</div>' +
      '<div class="card-acoes">' +
      btnGpsHtml +
      '<select data-acao="status" data-id="' + id + '">' + opts + '</select>' +
      '<button class="btn btn-mini" data-acao="editar" data-id="' + id + '">Setor/Equipe</button>' +
      '<button class="btn btn-mini" data-acao="ocorrencia" data-id="' + id + '">+ Ocorrência</button>' +
      '<button class="btn btn-mini" data-acao="relato" data-id="' + id + '">Relato do Chefe</button>' +
      '<button class="btn btn-mini" data-acao="endereco-vtr" data-id="' + id + '">Endereço</button>' +
      '<button class="btn btn-mini" data-acao="centralizar" data-id="' + id + '">Centralizar</button>' +
      '<button class="btn btn-mini" data-acao="reposicionar" data-id="' + id + '">Reposicionar</button>' +
      '</div></div>';
  }

  // ================= Vínculo Automático: Login / Usuário -> Efetivo & Operador CCO =================
  function usuarioDeveIrProEfetivo(u) {
    if (!u || !u.login) return false;
    if (u.status && u.status !== 'ativo') return false;
    const lg = String(u.login).trim().toLowerCase();
    // Ignora a conta generica inicial "admin" enquanto nao tiver matricula nem nome proprio
    if (lg === 'admin' && !String(u.matricula || '').trim() && normTexto(u.nome || '') === 'administrador cco') {
      return false;
    }
    return true;
  }

  function gerarMatriculaUnicaParaLogin(login, matriculaInformada) {
    const m = String(matriculaInformada || '').trim();
    if (m && !efetivoPor(m)) return m;
    const base = String(login || 'GCM').trim().toUpperCase();
    if (!efetivoPor(base)) return base;
    let k = 2;
    while (efetivoPor(base + '-' + k)) k++;
    return base + '-' + k;
  }

  function encontrarEfetivoDoUsuario(u) {
    if (!dados || !Array.isArray(dados.efetivo) || !u) return null;
    const lg = String(u.login || '').trim().toLowerCase();
    const mat = String(u.matricula || '').trim();
    const nComp = normTexto(u.nomeCompleto || '');
    const nGuer = normTexto(u.nome || '');

    let ef = lg ? dados.efetivo.find((e) => String(e.loginVinculado || '').trim().toLowerCase() === lg) : null;
    if (!ef && mat) ef = dados.efetivo.find((e) => String(e.matricula || '').trim() === mat);
    if (!ef && lg) ef = dados.efetivo.find((e) => String(e.matricula || '').trim().toLowerCase() === lg);
    if (!ef && nComp.length >= 5) {
      ef = dados.efetivo.find((e) => normTexto(e.nomeCompleto || '') === nComp);
    }
    if (!ef && nGuer.length >= 4) {
      ef = dados.efetivo.find((e) => !e.loginVinculado && normTexto(e.nome || '') === nGuer);
    }
    return ef || null;
  }

  function ehOperadorPlantaoAtual(e) {
    if (!dados || !dados.plantao || !dados.plantao.atual || !e) return false;
    const at = dados.plantao.atual;
    const lgE = String(e.loginVinculado || '').trim().toLowerCase();
    const lgA = String(at.login || '').trim().toLowerCase();
    if (lgE && lgA && lgE === lgA) return true;
    const mE = String(e.matricula || '').trim();
    const mA = String(at.matricula || '').trim();
    if (mE && mA && mE === mA) return true;
    if (lgA && mE && mE.toLowerCase() === lgA) return true;
    const ncE = normTexto(e.nomeCompleto || '');
    const ncA = normTexto(at.nomeCompleto || '');
    if (ncE.length >= 5 && ncA.length >= 5 && ncE === ncA) return true;
    return false;
  }

  function ehUsuarioLogado(e) {
    if (!e || !window.ccoAuth || !window.ccoAuth.usuarioAtual) return false;
    const u = window.ccoAuth.usuarioAtual();
    if (!u || !u.login) return false;
    const lgU = String(u.login).trim().toLowerCase();
    if (String(e.loginVinculado || '').trim().toLowerCase() === lgU) return true;
    if (u.matricula && String(e.matricula || '').trim() === String(u.matricula).trim()) return true;
    return false;
  }

  function sincronizarUmUsuarioNoEfetivo(u, forcar) {
    if (!dados || !Array.isArray(dados.efetivo) || !usuarioDeveIrProEfetivo(u)) return false;
    const lg = String(u.login).trim().toLowerCase();
    const ocultos = Array.isArray(dados.config.efetivoOcultosLogin) ? dados.config.efetivoOcultosLogin : [];
    if (forcar) {
      const pos = ocultos.indexOf(lg);
      if (pos >= 0) ocultos.splice(pos, 1);
    } else if (ocultos.includes(lg)) {
      return false;
    }

    const fotoUsr = u.foto || (window.ccoAuth && window.ccoAuth.fotoPorIdentificacao
      ? window.ccoAuth.fotoPorIdentificacao(u.matricula, u.login)
      : '') || '';
    const existente = encontrarEfetivoDoUsuario(u);

    if (existente) {
      let mudou = false;
      if (String(existente.loginVinculado || '').trim().toLowerCase() !== lg) {
        existente.loginVinculado = u.login;
        mudou = true;
      }
      if (fotoUsr && !existente.foto) {
        existente.foto = fotoUsr;
        mudou = true;
      } else if (forcar && fotoUsr && existente.foto !== fotoUsr) {
        existente.foto = fotoUsr;
        mudou = true;
      }
      if (!existente.nomeCompleto && u.nomeCompleto) {
        existente.nomeCompleto = u.nomeCompleto;
        mudou = true;
      }
      return mudou;
    }

    // Cria automaticamente o integrante no Efetivo vinculado ao login
    const matNova = gerarMatriculaUnicaParaLogin(u.login, u.matricula);
    const estaNoPlantao = !!(dados.plantao && dados.plantao.atual &&
      String(dados.plantao.atual.login || '').trim().toLowerCase() === lg);
    const novoEf = {
      matricula: matNova,
      nome: u.nome || u.login,
      nomeCompleto: u.nomeCompleto || u.nome || u.login,
      funcao: estaNoPlantao ? 'Operador CCO' : 'Patrulheiro',
      cargo: '',
      foto: fotoUsr,
      loginVinculado: u.login
    };
    dados.efetivo.push(novoEf);
    log('Efetivo vinculado automaticamente pelo acesso CCO: ' + novoEf.matricula + ' - ' + novoEf.nomeCompleto + ' (login: ' + u.login + ')');
    return true;
  }

  function sincronizarListaUsuariosNoEfetivo(lista) {
    if (!dados || !Array.isArray(dados.efetivo)) return false;
    let mudou = false;
    const arr = Array.isArray(lista) ? lista.slice() : [];
    // Inclui sempre o proprio usuario logado nesta sessao
    if (window.ccoAuth && window.ccoAuth.usuarioAtual) {
      const eu = window.ccoAuth.usuarioAtual();
      if (eu && eu.login && !arr.some((x) => String(x.login || '').toLowerCase() === String(eu.login).toLowerCase())) {
        arr.push(Object.assign({}, eu, { status: 'ativo' }));
      }
    }
    arr.forEach((u) => {
      if (sincronizarUmUsuarioNoEfetivo(u, false)) mudou = true;
    });
    return mudou;
  }

  function renderOperacao() {
    const lista = $('listaOperacao');
    const topo = lista.scrollTop;
    const at = dados.plantao && dados.plantao.atual;
    let bannerPlt = '';
    if (at) {
      const ftCam = (at.temFotoComprovacao && window.ccoAuth && window.ccoAuth.fotoPlantao) ? window.ccoAuth.fotoPlantao(at.id) : '';
      const ft = ftCam || resolverFotoAuditoriaAoVivo(at);
      const avHtml = ft
        ? '<img class="avatar m" src="' + esc(ft) + '" alt="">'
        : '<span class="avatar m sem-foto">' + esc(iniciais({ nomeCompleto: at.nomeCompleto || at.nome || at.login })) + '</span>';
      const restInfo = infoTempoRestantePlantao(at);
      const pausaAt = pausaAtivaDoPlantao(at);
      const clsUrg = restInfo && restInfo.nivel === 'vencido'
        ? ' vencido'
        : (restInfo && restInfo.nivel === 'aviso30'
          ? ' alerta-30'
          : (pausaAt ? ' em-pausa' : (restInfo && restInfo.nivel === 'aviso60' ? ' alerta-60' : '')));
      const euLog = resolverAutorAtualParaAuditoria();
      const podeEnc = !ehLeitura() && (ehAdmin() || (euLog.login && String(at.login || '').toLowerCase() === String(euLog.login).toLowerCase()));
      bannerPlt = '<div class="card-operador-cco ativo' + clsUrg + '">' +
        avHtml +
        '<div class="coc-info">' +
          '<div class="coc-topo">' +
            (pausaAt
              ? '<span class="badge st-manutencao">OPERADOR EM PAUSA · ' + esc(up(pausaAt.motivo)) + '</span>'
              : '<span class="badge st-operacao">OPERADOR CCO EM SERVIÇO</span>') +
            (at.plantao ? '<span class="coc-escala">' + esc(up(at.plantao)) + '</span>' : '') + '</div>' +
          '<b>' + esc(up(at.nomeCompleto || at.nome || at.login)) + '</b>' +
          '<div class="sub">' + (at.matricula ? 'Mat. ' + esc(at.matricula) + ' · ' : '') + 'Login: ' + esc(at.login || '-') + ' · Início: ' + esc(fmt(at.assumidoEm).slice(0, 16)) + '</div>' +
          (pausaAt ? '<div class="sub coc-pausa-txt">Em pausa (' + esc(pausaAt.motivo) + ') desde ' + esc(fmtHora(pausaAt.inicioEm).slice(0, 5)) + ' — escala continua ativa</div>' : '') +
          (restInfo ? '<div class="sub coc-tempo ' + restInfo.nivel + '">' + esc(restInfo.textoCurto) + '</div>' : '') +
        '</div>' +
        '<div class="coc-btns">' +
          (podeEnc
            ? (pausaAt
              ? '<button type="button" class="btn btn-mini btn-primario" data-acao="retornar-pausa">Retornar</button>'
              : '<button type="button" class="btn btn-mini btn-pausa" data-acao="pausa-plantao">Pausa</button>')
            : '') +
          (podeEnc ? '<button type="button" class="btn btn-mini btn-perigo" data-acao="encerrar-plantao">Encerrar</button>' : '') +
          '<button type="button" class="btn btn-mini" data-acao="abrir-plantao">Plantão CCO</button>' +
        '</div>' +
      '</div>';
    } else {
      const permAss = podeAssumirPlantaoCCO();
      if (permAss.ok) {
        bannerPlt = '<div class="card-operador-cco vazio-op">' +
          '<div class="coc-info"><b>Operador CCO não assumido</b><div class="sub">' +
            (permAss.elevacaoPlantao
              ? 'Com sua matrícula vinculada, ao assumir o plantão seu perfil ativa automaticamente os acessos de Operador CCO durante o turno.'
              : 'Clique em Assumir Plantão para registrar o responsável da base neste turno.') +
          '</div></div>' +
          '<button type="button" class="btn btn-mini btn-assumir-vermelho" data-acao="abrir-plantao">Assumir Plantão</button>' +
        '</div>';
      } else {
        bannerPlt = '<div class="card-operador-cco vazio-op">' +
          '<div class="coc-info"><b>Operador CCO não assumido</b><div class="sub">Para assumir o posto de Operador CCO, vincule sua Matrícula em <b>Menu -> Minha conta</b>.</div></div>' +
          '<button type="button" class="btn btn-mini" data-acao="abrir-plantao">Ver Plantão CCO</button>' +
        '</div>';
      }
    }
    const itens = dados.frota.filter(passaFiltro);
    lista.innerHTML = bannerPlt + (itens.length ? itens.map(htmlCard).join('') : '<div class="vazio">Nenhuma viatura encontrada.</div>');
    lista.scrollTop = topo;
  }

  function renderEfetivo() {
    const b = $('buscaEfetivo').value.trim().toLowerCase();
    const embarcado = (m) => dados.frota.find((v) => v.composicao.some((c) => c.matricula === m));
    const at = dados.plantao && dados.plantao.atual;
    const listaUsrs = (window.ccoAuth && window.ccoAuth.listarUsuarios) ? window.ccoAuth.listarUsuarios() : [];
    const itens = dados.efetivo
      .filter((e) => !b || [e.matricula, e.nome, e.nomeCompleto, e.cargo, e.funcao, e.loginVinculado].join(' ').toLowerCase().includes(b))
      .slice()
      .sort((a, b2) => {
        const score = (x) => (ehOperadorPlantaoAtual(x) ? 2 : 0) + (ehUsuarioLogado(x) ? 1 : 0);
        const diff = score(b2) - score(a);
        if (diff !== 0) return diff;
        return String(a.nomeCompleto || a.nome).localeCompare(String(b2.nomeCompleto || b2.nome), 'pt-BR');
      });

    $('listaEfetivo').innerHTML = itens.length ? itens.map((e) => {
      const v = embarcado(e.matricula);
      const opAtivo = ehOperadorPlantaoAtual(e);
      const souEu = ehUsuarioLogado(e);
      const contaVinc = listaUsrs.find((u) =>
        (e.loginVinculado && String(u.login || '').toLowerCase() === String(e.loginVinculado).toLowerCase()) ||
        (u.matricula && String(u.matricula).trim() === String(e.matricula).trim())
      );
      const loginMostrar = (contaVinc && contaVinc.login) || e.loginVinculado || '';
      const fotoEf = e.foto || (contaVinc && contaVinc.foto) || (loginMostrar && window.ccoAuth && window.ccoAuth.fotoPorIdentificacao ? window.ccoAuth.fotoPorIdentificacao(e.matricula, loginMostrar) : '');
      const pessoaFoto = Object.assign({}, e, { foto: fotoEf });

      const partesSit = [];
      const pausaOpAt = (opAtivo && at) ? pausaAtivaDoPlantao(at) : null;
      if (opAtivo && at) {
        partesSit.push(pausaOpAt
          ? 'Em pausa temporária (' + pausaOpAt.motivo + ' desde ' + fmtHora(pausaOpAt.inicioEm).slice(0, 5) + ') · Operador CCO' + (at.plantao ? ' (' + up(at.plantao) + ')' : '')
          : 'Em serviço: Operador CCO' + (at.plantao ? ' (' + up(at.plantao) + ')' : '') + ' · desde ' + fmt(at.assumidoEm).slice(0, 16));
      }
      if (v) {
        const ch = v.composicao.some((c) => c.matricula === e.matricula && c.chefe);
        partesSit.push('Empenhado em ' + v.prefixo + ' (' + v.setor + (ch ? ' · Chefe' : '') + ')');
      }
      const sitTxt = partesSit.length ? partesSit.join(' | ') : 'Livre';

      return '<div class="item-linha pessoa' + (opAtivo ? ' efetivo-op-cco' : (souEu ? ' efetivo-voce' : '')) + '">' +
        avatarHtml(pessoaFoto, 'm') +
        '<div class="pessoa-info">' +
          '<div class="pessoa-titulo-linha"><b>' + esc(e.nomeCompleto || e.nome) + '</b>' +
            (souEu ? ' <span class="badge st-disponivel">VOCÊ</span>' : '') +
            (opAtivo ? (pausaOpAt ? ' <span class="badge st-manutencao">OPERADOR EM PAUSA (' + esc(up(pausaOpAt.motivo)) + ')</span>' : ' <span class="badge st-operacao">OPERADOR CCO EM SERVIÇO</span>') : '') +
          '</div>' +
          '<div class="sub">Mat. ' + esc(e.matricula) + ' · Guerra: ' + esc(e.nome) + ' · ' + esc(opAtivo ? 'Operador CCO (' + e.funcao + ')' : e.funcao) + '</div>' +
          (e.cargo ? '<div class="sub cargo">' + esc(e.cargo) + '</div>' : '') +
          (loginMostrar ? '<div class="sub">Acesso CCO vinculado: <b>' + esc(loginMostrar) + '</b></div>' : '') +
          '<div class="sub' + (opAtivo ? ' sit-cco-ativo' : '') + '">' + esc(sitTxt) + '</div>' +
        '</div>' +
        '<div class="pessoa-acoes"><button class="btn btn-mini" data-acao="editar-efetivo" data-id="' + esc(e.matricula) + '">Editar</button>' +
        (ehAdminMestre() ? '<button class="btn btn-mini btn-perigo" data-acao="excluir-efetivo" data-id="' + esc(e.matricula) + '">Excluir</button>' : '') + '</div></div>';
    }).join('') : '<div class="vazio">Nenhum integrante encontrado.</div>';
  }

  function renderFrota() {
    $('listaFrota').innerHTML = dados.frota.length ? dados.frota.map((v) => {
      const equipeMini = v.composicao.length
        ? '<div class="frota-equipe-mini">' + v.composicao.map((c) => {
          const e = efetivoPor(c.matricula) || { matricula: c.matricula, nome: '?', foto: '' };
          return '<span class="frota-eq-chip">' + avatarHtml(e, 'p') + esc(c.matricula + ' ' + e.nome) + '</span>';
        }).join('') + '</div>'
        : '';
      return '<div class="item-linha"><div><b>' + esc(v.prefixo) + '</b> <span class="badge ' + CLASSE_ST[v.status] + '">' + esc(v.status) + '</span>' +
      '<div class="sub">' + esc(v.placa || '-') + ' · ' + esc(v.modelo || '-') + ' · ' + esc(v.setor) + ' · ' + esc(v.origem) + '</div>' +
      equipeMini + '</div>' +
      (ehAdminMestre()
        ? '<div><button class="btn btn-mini" data-acao="editar-frota" data-id="' + esc(v.id) + '">Editar</button> ' +
          '<button class="btn btn-mini btn-perigo" data-acao="excluir-frota" data-id="' + esc(v.id) + '">Excluir</button></div>'
        : '') + '</div>';
    }).join('') : '<div class="vazio">Nenhuma viatura cadastrada.</div>';
  }

  function renderHistorico() {
    const b = $('buscaHistorico').value.trim().toLowerCase();
    const itens = dados.historico.filter((h) => !b || h.texto.toLowerCase().includes(b)).slice(0, 400);
    $('listaHistorico').innerHTML = itens.length
      ? itens.map((h) => '<div class="hist-item"><span class="data">' + esc(fmt(h.em)) + '</span> · ' + esc(h.texto) + '</div>').join('')
      : '<div class="vazio">Sem registros.</div>';
  }

  function renderTudo() {
    popularSelects();
    renderContadores();
    renderOperacao();
    renderEfetivo();
    renderFrota();
    renderHistorico();
    renderOcorrencias();
    renderCamadaSetores();
    renderPainelSetoresMapa();
    renderManchaCriminal();
    renderMapa();
    const bb = $('btnBiblioteca');
    if (bb) {
      const nt = (dados.turnos || []).length;
      bb.textContent = nt ? ('Biblioteca de Turnos (' + nt + ')') : 'Biblioteca de Turnos';
    }
    renderIndicadorPlantao();
    verificarAlertaBackupAdmin();
    verificarAlertaPerimetroValparaiso();
  }

  // ================= Mapa =================
  function mostrarOffline(sim) { $('avisoOffline').classList.toggle('oculto', !sim); }

  function iniciarMapa() {
    if (typeof L === 'undefined') { mostrarOffline(true); return; }
    mapa = L.map('mapa').setView([dados.config.lat, dados.config.lon], dados.config.zoom);
    const tiles = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap' });
    tiles.on('tileerror', () => mostrarOffline(true));
    tiles.on('tileload', () => mostrarOffline(false));
    tiles.addTo(mapa);
    mapa.on('click', aoClicarMapa);
    ['painelSetoresMapa', 'painelManchaMapa', 'legendaMancha', 'barraDesenhoSetor', 'avisoReposicionar', 'legendaOc', 'mapaModos'].forEach((elId) => {
      const el = $(elId);
      if (el && L && L.DomEvent) {
        L.DomEvent.disableClickPropagation(el);
        L.DomEvent.disableScrollPropagation(el);
      }
    });
    const dirCtrl = document.querySelector('.mapa-controles-dir');
    if (dirCtrl && L && L.DomEvent) L.DomEvent.disableClickPropagation(dirCtrl);
    window.addEventListener('offline', () => mostrarOffline(true));
    window.addEventListener('online', () => mapa.invalidateSize());
  }

  function iconeVtr(v) {
    return L.divIcon({
      className: 'vtr-pino',
      html: '<div class="pino-corpo" style="--cor:' + COR_ST[v.status] + '">' + esc(v.prefixo) + '</div>',
      iconSize: [0, 0], iconAnchor: [0, 0]
    });
  }

  function htmlCartao(id) {
    const v = viaturaPorId(id);
    if (!v) return '';
    const linhas = v.composicao.map((c) => {
      const e = efetivoPor(c.matricula) || { matricula: c.matricula, nome: '(não cadastrado)', funcao: '-' };
      return '<tr class="' + (c.chefe ? 'chefe' : '') + '"><td>' + avatarHtml(e, 'p') + esc(c.matricula) + '</td><td>' + esc(e.nome) + (e.cargo ? '<br><small>' + esc(e.cargo) + '</small>' : '') + '</td><td>' + esc(e.funcao) + (c.chefe ? ' ★ Chefe de Equipe' : '') + '</td></tr>';
    }).join('');
    const permGps = podeControlarGpsViatura(v);
    const podeVerExt = podeVerInfoExternaViatura(v);
    const foraAgora = (v.lat != null && v.lon != null && !pontoDentroDeValparaiso(Number(v.lat), Number(v.lon)));
    const ocultarExterna = foraAgora && !podeVerExt;
    const posExib = posicaoExibidaViatura(v);
    const ultValp = v.ultimaPosValparaiso;

    let btnGpsPopup = '';
    if (!ehLeitura()) {
      if (gpsTransmissaoAtual && gpsTransmissaoAtual.vtrId === v.id) {
        btnGpsPopup = '<button class="btn btn-mini btn-gps-ligado" data-acao="desligar-gps-vtr" data-id="' + esc(v.id) + '">GPS Ligado (Desligar)</button> ';
      } else if (permGps.ok) {
        btnGpsPopup = '<button class="btn btn-mini btn-gps-assumir" data-acao="assumir-gps-vtr" data-id="' + esc(v.id) + '">Ligar GPS (Chefe/CCO)</button> ';
      }
    }

    return '<div class="cartao-tatico"><h3>' + esc(v.prefixo) + '</h3>' +
      '<div><b>Placa:</b> ' + esc(v.placa || '-') + ' &nbsp; <b>Setor:</b> ' + esc(ocultarExterna ? ((ultValp && ultValp.setor) || v.setor) : v.setor) +
      (!ocultarExterna && v.lat != null && v.lon != null && setorDoPonto(v.lat, v.lon) && setorDoPonto(v.lat, v.lon) !== v.setor ? ' (no mapa: ' + esc(setorDoPonto(v.lat, v.lon)) + ')' : '') + '</div>' +
      '<div><b>Status:</b> ' + esc(v.status) + '</div>' +
      (v.motivo ? '<div><b>Motivo:</b> ' + esc(v.motivo) + '</div>' : '') +
      (ocultarExterna
        ? '<div><b>Localização:</b> Último registro em Valparaíso (' + esc((ultValp && ultValp.setor) || v.setor) + ')</div>' +
          '<div><b>Último horário no setor:</b> ' + ((ultValp && ultValp.em) ? esc(fmt(ultValp.em)) : (v.atualizadoEm ? esc(fmt(v.atualizadoEm)) : '-')) + '</div>'
        : htmlPainelGpsVivoVtr(v) +
          '<div><b>Origem da localização:</b> ' + esc(v.fonteLoc || '-') + '</div>' +
          '<div><b>Última atualização:</b> ' + (v.atualizadoEm ? esc(fmt(v.atualizadoEm)) : '-') + '</div>') +
      htmlRelato(v) +
      (linhas ? '<table><tr><th>Matrícula</th><th>Nome de Guerra</th><th>Função</th></tr>' + linhas + '</table>' : '<div><i>Sem composição empenhada.</i></div>') +
      btnGpsPopup +
      '<button class="btn btn-mini" data-acao="endereco-vtr" data-id="' + esc(v.id) + '">Por Endereço</button> ' +
      '<button class="btn btn-mini" data-acao="reposicionar" data-id="' + esc(v.id) + '">Reposicionar</button> ' +
      '<button class="btn btn-mini" data-acao="editar" data-id="' + esc(v.id) + '">Setor/Equipe</button>' +
      (posExib ? ' <a class="btn btn-mini" style="text-decoration:none;display:inline-block" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=' + posExib.lat + ',' + posExib.lon + '">Maps</a>' : '') +
      '</div>';
  }

  function renderMapa() {
    if (!mapa) return;
    const visiveis = new Set();
    dados.frota.forEach((v) => {
      const posExib = posicaoExibidaViatura(v);
      if (!posExib || !passaFiltro(v) || modoMapa === 'ocorrencias') return;
      visiveis.add(v.id);
      let m = marcadores[v.id];
      if (!m) {
        const id = v.id;
        m = L.marker([posExib.lat, posExib.lon], { icon: iconeVtr(v) });
        m.bindPopup(() => htmlCartao(id), { maxWidth: 360 });
        marcadores[v.id] = m;
        m.addTo(mapa);
      } else {
        m.setLatLng([posExib.lat, posExib.lon]);
        m.setIcon(iconeVtr(v));
        if (!mapa.hasLayer(m)) m.addTo(mapa);
      }
    });
    Object.keys(marcadores).forEach((id) => {
      if (!visiveis.has(id)) {
        mapa.removeLayer(marcadores[id]);
        if (!viaturaPorId(id)) delete marcadores[id];
      }
    });
  }
  function moverMarcador(v) {
    const m = marcadores[v.id];
    const posExib = posicaoExibidaViatura(v);
    if (m && posExib) m.setLatLng([posExib.lat, posExib.lon]);
  }

  // ================= Reposicionar =================
  function iniciarReposicionar(id) {
    if (ehLeitura()) { avisarLeitura(); return; }
    const v = viaturaPorId(id);
    if (window.ccoMobile) window.ccoMobile.irParaMapa();
    if (!v) return;
    if (!mapa) { toast('Mapa indisponível (sem conexão com a biblioteca do mapa).', true); return; }
    reposicionandoId = id;
    mapa.closePopup();
    mapa.getContainer().style.cursor = 'crosshair';
    $('textoReposicionar').textContent = 'Clique no mapa para posicionar ' + v.prefixo;
    $('avisoReposicionar').classList.remove('oculto');
  }
  function cancelarReposicionar() {
    if (desenhandoSetor) { cancelarDesenhoSetor(); return; }
    if (marcandoOc) { cancelarMarcacaoOc(); return; }
    reposicionandoId = null;
    if (mapa) mapa.getContainer().style.cursor = '';
    $('avisoReposicionar').classList.add('oculto');
  }
  function aoClicarMapa(e) {
    if (desenhandoSetor) { adicionarPontoSetor(e.latlng); return; }
    if (marcandoOc) { concluirMarcacaoOc(e.latlng); return; }
    if (!reposicionandoId) return;
    const v = viaturaPorId(reposicionandoId);
    if (v) {
      v.lat = e.latlng.lat; v.lon = e.latlng.lng;
      v.fonteLoc = 'Manual'; v.atualizadoEm = new Date().toISOString();
      v.enderecoAtual = ''; v.regiaoAtual = '';
      registrarPontoMapeamentoTurno(v, 'Posicionamento manual no mapa', { forcar: true });
      reverterEnderecoCompleto(v.lat, v.lon).then((geo) => {
        if (!geo) return;
        v.enderecoAtual = geo.enderecoCompleto || '';
        v.regiaoAtual = geo.regiaoCidade || '';
        if (geo.confirmado) salvar();
        renderOperacao();
        verificarAlertaPerimetroValparaiso();
      }).catch(() => {});
      log(v.prefixo + ': reposicionada manualmente no mapa (' + v.lat.toFixed(5) + ', ' + v.lon.toFixed(5) + ')');
      salvar();
    }
    cancelarReposicionar();
    renderMapa();
    renderOperacao();
  }
  function centralizar(id) {
    const v = viaturaPorId(id);
    if (!v || !mapa) return;
    const posExib = posicaoExibidaViatura(v);
    if (!posExib) { toast('Viatura sem localização no mapa (é opcional). Use "Reposicionar" se quiser marcá-la.', true); return; }
    if (window.ccoMobile) window.ccoMobile.irParaMapa();
    setTimeout(() => { if (mapa) { mapa.invalidateSize(); mapa.setView([posExib.lat, posExib.lon], Math.max(mapa.getZoom(), 15)); if (marcadores[id]) marcadores[id].openPopup(); } }, 100);
    mapa.setView([posExib.lat, posExib.lon], Math.max(mapa.getZoom(), 15));
    renderMapa();
    if (marcadores[id]) marcadores[id].openPopup();
  }

  // ================= Status (travas) =================
  function mudarStatus(id, novo) {
    if (ehLeitura()) { avisarLeitura(); renderOperacao(); return; }
    const v = viaturaPorId(id);
    if (!v || v.status === novo) { renderTudo(); return; }
    if (RESTRITOS.includes(novo)) {
      abrirModal(novo + ': ' + v.prefixo,
        '<label>Motivo (obrigatório)</label><textarea id="mMotivo" rows="3" placeholder="Ex.: problema mecânico, revisão, sinistro"></textarea>' +
        (v.composicao.length ? '<p class="motivo">Os ' + v.composicao.length + ' integrante(s) embarcado(s) serão liberados automaticamente.</p>' : '') +
        '<div class="motivo" id="mErro"></div>',
        [{ rotulo: 'Cancelar', fn: () => { fecharModal(); renderTudo(); } },
          { rotulo: 'Confirmar', classe: 'btn-primario', fn: () => {
            const m = $('mMotivo').value.trim();
            if (!m) { erroInline('Informe o motivo para continuar.'); return; }
            aplicarStatus(v, novo, m);
            fecharModal();
          } }]);
      setTimeout(() => { const t = $('mMotivo'); if (t) t.focus(); }, 50);
    } else {
      aplicarStatus(v, novo, '');
    }
  }
  function aplicarStatus(v, novo, motivo) {
    const antigo = v.status;
    let extra = '';
    if (RESTRITOS.includes(novo) && v.composicao.length) {
      extra = ' Integrantes liberados: ' + resumoComp(v) + '.';
      v.composicao = [];
    }
    v.status = novo;
    v.motivo = motivo;
    if (novo !== 'Em Operação') v.relato = RELATO_VAZIO();
    log(v.prefixo + ': status ' + antigo + ' → ' + novo + (motivo ? ' | Motivo: ' + motivo : '') + extra);
    salvar();
    renderTudo();
  }

  // ================= Posicionar viatura por endereço (estilo Uber) =================
  function posicionarPorEndereco(id) {
    if (ehLeitura()) { avisarLeitura(); return; }
    const v = viaturaPorId(id);
    if (!v) return;
    let coordSel = null;
    abrirModal('Posicionar ' + v.prefixo + ' por Endereço',
      '<label>Digite o endereço, Etapa, Rua ou CEP (estilo Uber)</label>' +
      '<div class="auto-wrap"><div class="auto-input-linha">' +
        '<input type="text" id="vEndInput" value="' + esc((v.relato && v.relato.local) || '') + '" placeholder="Ex.: Etapa A, Rua 18, Casa 11 ou Parque Esplanada III">' +
        '<button type="button" class="btn btn-mini" id="vEndBuscar">Buscar</button>' +
      '</div><div id="vEndLista" class="auto-lista oculto"></div></div>' +
      '<div class="card-meta auto-status" id="vEndStatus">Digite e clique na sugestão para fixar a viatura automaticamente no mapa.</div>' +
      '<label class="chip" style="margin-top:8px"><input type="checkbox" id="vEndAtualizarRelato" checked> Atualizar também o local no Relato do Chefe</label>',
      [{ rotulo: 'Cancelar', fn: fecharModal },
        { rotulo: 'Marcar no mapa (manual)', fn: () => { fecharModal(); iniciarReposicionar(id); } },
        { rotulo: 'Fixar Viatura', classe: 'btn-primario', fn: async () => {
          const txt = $('vEndInput').value.trim();
          if (!coordSel && txt.length >= 3) {
            $('vEndStatus').textContent = 'Localizando endereço automaticamente...';
            const achados = await buscarEnderecos(txt);
            if (achados.length) {
              let lat = achados[0].lat, lon = achados[0].lon;
              if ((lat == null || lon == null) && achados[0].placeId) {
                const det = await resolverPlaceGoogle(achados[0].placeId);
                if (det) { lat = det.lat; lon = det.lon; }
              }
              if (isFinite(lat) && isFinite(lon)) coordSel = { lat, lon, rotulo: txt };
            }
          }
          if (!coordSel) { toast('Selecione um endereço da lista ou use "Marcar no mapa (manual)".', true); return; }
          v.lat = coordSel.lat; v.lon = coordSel.lon;
          v.fonteLoc = 'Endereço: ' + (txt || coordSel.rotulo);
          v.atualizadoEm = new Date().toISOString();
          registrarPontoMapeamentoTurno(v, 'Posicionamento por endereço', { forcar: true, localTexto: txt || coordSel.rotulo });
          if ($('vEndAtualizarRelato').checked && !RESTRITOS.includes(v.status)) {
            v.relato = Object.assign({}, v.relato || RELATO_VAZIO(), { local: txt || coordSel.rotulo, em: v.atualizadoEm });
          }
          log(v.prefixo + ': posicionada no endereço "' + (txt || coordSel.rotulo) + '" (' + v.lat.toFixed(5) + ', ' + v.lon.toFixed(5) + ')');
          salvar(); fecharModal(); renderTudo();
          if (mapa) {
            if (window.ccoMobile) window.ccoMobile.irParaMapa();
            setTimeout(() => { mapa.invalidateSize(); mapa.setView([v.lat, v.lon], 16); if (marcadores[v.id]) marcadores[v.id].openPopup(); }, 150);
          }
          toast(v.prefixo + ' fixada no mapa com sucesso!');
        } }]);

    const auto = ligarAutocompleteEndereco($('vEndInput'), $('vEndLista'), $('vEndStatus'), (sel) => {
      coordSel = sel;
      $('vEndStatus').innerHTML = '<span class="auto-ok">Endereço fixado: ' + sel.lat.toFixed(5) + ', ' + sel.lon.toFixed(5) + '</span>';
    });
    $('vEndBuscar').addEventListener('click', () => auto.buscarAgora());
    setTimeout(() => { const inp = $('vEndInput'); if (inp) inp.focus(); }, 60);
  }

  // ================= Relato do chefe (com busca de endereço automática) =================
  function abrirRelato(id) {
    if (ehLeitura()) { avisarLeitura(); return; }
    const v = viaturaPorId(id);
    if (!v) return;
    if (RESTRITOS.includes(v.status)) { alerta('Viatura "' + v.status + '": não há equipe em serviço para relatar.'); return; }
    const r = v.relato || RELATO_VAZIO();
    const sits = ['Em deslocamento', 'No local', 'Em atendimento', 'Aguardando apoio', 'Resolvido'];
    let coordRelato = null;
    abrirModal('Relato do Chefe: ' + v.prefixo,
      '<label>Onde está (digite o endereço, Etapa ou Rua — busca automática estilo Uber)</label>' +
      '<div class="auto-wrap"><div class="auto-input-linha">' +
        '<input type="text" id="rLocal" value="' + esc(r.local) + '" placeholder="Ex.: Etapa A, Rua 18, Casa 11">' +
        '<button type="button" class="btn btn-mini" id="rBuscarEnd">Buscar</button>' +
      '</div><div id="rEndLista" class="auto-lista oculto"></div></div>' +
      '<div class="card-meta auto-status" id="rEndStatus">Selecione uma sugestão para mover a viatura automaticamente no mapa.</div>' +
      '<label class="chip" style="margin-top:4px"><input type="checkbox" id="rMoverMapa" checked> Fixar posição da viatura no mapa neste endereço</label>' +
      '<label>O que está fazendo</label><textarea id="rDesc" rows="3" placeholder="Ex.: abordagem, ronda preventiva, apoio a ocorrência">' + esc(r.descricao) + '</textarea>' +
      '<label>Situação</label><select id="rSit"><option value="">(sem situação)</option>' +
      sits.map((s) => '<option' + (s === r.situacao ? ' selected' : '') + '>' + s + '</option>').join('') + '</select>',
      [{ rotulo: 'Cancelar', fn: fecharModal },
        { rotulo: 'Limpar relato', fn: () => { v.relato = RELATO_VAZIO(); log(v.prefixo + ': relato do chefe limpo'); salvar(); fecharModal(); renderTudo(); } },
        { rotulo: 'Salvar', classe: 'btn-primario', fn: async () => {
          const localTxt = $('rLocal').value.trim();
          const mover = $('rMoverMapa').checked;
          if (mover && !coordRelato && localTxt.length >= 4 && localTxt !== r.local) {
            const achados = await buscarEnderecos(localTxt);
            if (achados.length) {
              let lat = achados[0].lat, lon = achados[0].lon;
              if ((lat == null || lon == null) && achados[0].placeId) {
                const det = await resolverPlaceGoogle(achados[0].placeId);
                if (det) { lat = det.lat; lon = det.lon; }
              }
              if (isFinite(lat) && isFinite(lon)) coordRelato = { lat, lon };
            }
          }
          const agoraIso = new Date().toISOString();
          v.relato = { local: localTxt, descricao: $('rDesc').value.trim(), situacao: $('rSit').value, em: agoraIso };
          if (mover && coordRelato) {
            v.lat = coordRelato.lat; v.lon = coordRelato.lon;
            v.fonteLoc = 'Endereço (Relato)'; v.atualizadoEm = agoraIso;
            registrarPontoMapeamentoTurno(v, 'Relato do Chefe' + (v.relato.situacao ? ' (' + v.relato.situacao + ')' : ''), { forcar: true, localTexto: localTxt });
          }
          log(v.prefixo + ': relato do chefe | Situação: ' + (v.relato.situacao || '-') + ' | Local: ' + (v.relato.local || '-') + ' | Atividade: ' + (v.relato.descricao || '-'));
          salvar(); fecharModal(); renderTudo();
        } }]);
    const autoR = ligarAutocompleteEndereco($('rLocal'), $('rEndLista'), $('rEndStatus'), (sel) => {
      coordRelato = sel;
      $('rEndStatus').innerHTML = '<span class="auto-ok">Endereço encontrado e pronto para fixar no mapa (' + sel.lat.toFixed(5) + ', ' + sel.lon.toFixed(5) + ')</span>';
    });
    $('rBuscarEnd').addEventListener('click', () => autoR.buscarAgora());
  }

  // ================= Editar setor / composição =================
  function editarViatura(id) {
    if (ehLeitura()) { avisarLeitura(); return; }
    const v = viaturaPorId(id);
    if (!v) return;
    const bloqueada = RESTRITOS.includes(v.status);
    let linhas = v.composicao.map((c) => ({ matricula: c.matricula, chefe: !!c.chefe }));
    const setores = listaSetores();

    const corpo =
      '<label>Setor</label><select id="mSetor">' + setores.map((s) => '<option' + (s === v.setor ? ' selected' : '') + '>' + esc(s) + '</option>').join('') + '</select>' +
      (bloqueada
        ? '<p class="motivo">Viatura "' + esc(v.status) + '": é proibido empenhar integrantes. Altere o status antes de montar a equipe.</p>'
        : '<label>Composição da equipe — marque <b>Chefe (01)</b> no responsável que poderá ligar o GPS desta viatura</label><div id="mLinhas"></div><button class="btn btn-mini" id="mAdd">+ Adicionar integrante</button>') +
      '<div class="motivo" id="mErro"></div>';

    function desenhar() {
      const cont = $('mLinhas');
      if (!cont) return;
      cont.innerHTML = linhas.map((l, i) =>
        '<div class="linha-composicao">' +
        '<input type="text" data-i="' + i + '" class="mMat" placeholder="Matrícula" value="' + esc(l.matricula) + '">' +
        '<span id="mn' + i + '"></span><span id="mf' + i + '"></span>' +
        '<label style="margin:0"><input type="radio" name="mChefe" data-i="' + i + '" style="width:auto"' + (l.chefe ? ' checked' : '') + '> Chefe</label>' +
        '<button class="btn btn-mini btn-perigo" data-rm="' + i + '">X</button></div>').join('');
      linhas.forEach((l, i) => preencher(i));
      cont.querySelectorAll('.mMat').forEach((inp) => inp.addEventListener('input', () => {
        const i = Number(inp.dataset.i);
        linhas[i].matricula = inp.value.trim();
        preencher(i);
      }));
      cont.querySelectorAll('input[type=radio]').forEach((r) => r.addEventListener('change', () => {
        linhas.forEach((l, i) => { l.chefe = Number(r.dataset.i) === i; });
      }));
      cont.querySelectorAll('[data-rm]').forEach((b) => b.addEventListener('click', () => { linhas.splice(Number(b.dataset.rm), 1); desenhar(); }));
    }
    function preencher(i) {
      const e = efetivoPor(linhas[i].matricula);
      const n = $('mn' + i), f = $('mf' + i);
      if (!n || !f) return;
      n.innerHTML = e ? avatarHtml(e, 'p', true) + esc(e.nome) : esc(linhas[i].matricula ? 'não cadastrada' : '');
      f.textContent = e ? e.funcao + (e.cargo ? ' · ' + e.cargo : '') : '';
    }

    abrirModal('Setor e equipe: ' + v.prefixo, corpo, [
      { rotulo: 'Cancelar', fn: fecharModal },
      { rotulo: 'Salvar', classe: 'btn-primario', fn: () => {
        const setor = $('mSetor').value;
        let comps = [];
        if (!bloqueada) {
          comps = linhas.map((l) => ({ matricula: l.matricula.trim(), chefe: !!l.chefe })).filter((l) => l.matricula);
          const vistos = new Set();
          for (const c of comps) {
            const e = efetivoPor(c.matricula);
            if (!e) { erroInline('Matrícula ' + c.matricula + ' não está cadastrada no Efetivo.'); return; }
            if (vistos.has(c.matricula)) { erroInline('Matrícula ' + c.matricula + ' repetida nesta equipe.'); return; }
            vistos.add(c.matricula);
            const outra = dados.frota.find((o) => o.id !== v.id && o.composicao.some((x) => x.matricula === c.matricula));
            if (outra) { erroInline('DUPLICIDADE: ' + e.nome + ' (matrícula ' + c.matricula + ') já está empenhado na viatura ' + outra.prefixo + '.'); return; }
          }
          if (comps.length && !comps.some((c) => c.chefe)) {
            const sugerido = comps.find((c) => (efetivoPor(c.matricula) || {}).funcao === 'Chefe de Equipe');
            if (sugerido) sugerido.chefe = true;
          }
        }
        const antes = resumoComp(v) || 'vazia';
        const setorAntes = v.setor;
        v.setor = setor;
        if (!bloqueada) v.composicao = comps;
        const partes = [];
        if (setorAntes !== setor) partes.push('setor ' + setorAntes + ' → ' + setor);
        if (!bloqueada && antes !== (resumoComp(v) || 'vazia')) partes.push('composição: ' + (resumoComp(v) || 'vazia'));
        if (partes.length) log(v.prefixo + ': ' + partes.join(' | '));
        salvar(); fecharModal(); renderTudo();
      } }
    ]);
    if (!bloqueada) {
      desenhar();
      $('mAdd').addEventListener('click', () => { linhas.push({ matricula: '', chefe: false }); desenhar(); });
    }
  }

  // ================= Ficha, foto e identificação do integrante =================

  function iniciais(e) {
    const p = (e.nomeCompleto || e.nome || '?').trim().split(/\s+/);
    return ((p[0] || '?')[0] + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase();
  }
  function avatarHtml(e, tam, semAcao) {
    const cls = 'avatar ' + (tam || 'p');
    const acao = semAcao ? '' : ' data-acao="ficha" data-id="' + esc(e.matricula) + '" title="Ver ficha"';
    return e.foto
      ? '<img class="' + cls + '" src="' + esc(e.foto) + '" alt=""' + acao + '>'
      : '<span class="' + cls + ' sem-foto"' + acao + '>' + esc(iniciais(e)) + '</span>';
  }
  function abrirAba(nome) {
    document.querySelectorAll('.aba').forEach((a) => a.classList.toggle('ativa', a.dataset.aba === nome));
    document.querySelectorAll('.painel-aba').forEach((p) => p.classList.toggle('oculto', p.id !== 'aba-' + nome));
  }
  function redimensionarFoto(arquivo) {
    return new Promise((resolve, reject) => {
      if (!arquivo || !arquivo.type || !arquivo.type.startsWith('image/')) { reject(new Error('Escolha um arquivo de imagem (JPG ou PNG).')); return; }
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
          const sy = (img.height - min) * 0.25; // recorte quadrado, favorece o rosto (parte de cima)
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
  function abrirFicha(matricula) {
    const e = efetivoPor(matricula);
    if (!e) { toast('Integrante não encontrado no Efetivo.', true); return; }
    const v = dados.frota.find((x) => x.composicao.some((c) => c.matricula === matricula));
    const chefe = v && v.composicao.some((c) => c.matricula === matricula && c.chefe);
    abrirModal('Ficha do integrante',
      '<div class="ficha">' +
      (e.foto ? '<img class="avatar-grande" src="' + esc(e.foto) + '" alt="">' : '<div class="avatar-grande sem-foto">' + esc(iniciais(e)) + '</div>') +
      '<div class="ficha-dados"><h3>' + esc(e.nomeCompleto || e.nome) + '</h3>' +
      '<div><b>Matrícula:</b> ' + esc(e.matricula) + '</div>' +
      '<div><b>Nome de guerra:</b> ' + esc(e.nome) + '</div>' +
      '<div><b>Função:</b> ' + esc(e.funcao) + '</div>' +
      '<div><b>Cargo / observação:</b> ' + esc(e.cargo || '-') + '</div>' +
      (e.loginVinculado ? '<div><b>Login CCO vinculado:</b> ' + esc(e.loginVinculado) + '</div>' : '') +
      '<div><b>Situação:</b> ' + (
        ehOperadorPlantaoAtual(e)
          ? 'Em serviço: Operador CCO' + (dados.plantao.atual.plantao ? ' (' + esc(up(dados.plantao.atual.plantao)) + ')' : '') + ' · desde ' + esc(fmt(dados.plantao.atual.assumidoEm).slice(0, 16)) + (v ? ' | Empenhado em ' + esc(v.prefixo) + ' · ' + esc(v.setor) : '')
          : (v ? 'Empenhado em ' + esc(v.prefixo) + ' · ' + esc(v.setor) + (chefe ? ' (Chefe de Equipe neste turno)' : '') : 'Livre')
      ) + '</div>' +
      '</div></div>',
      ehLeitura() ? [{ rotulo: 'Fechar', fn: fecharModal }] : [{ rotulo: 'Fechar', fn: fecharModal },
        { rotulo: 'Editar cadastro', classe: 'btn-primario', fn: () => { abrirModalEfetivo(matricula); } }]);
  }

  // ================= Efetivo (Modal dedicado com Foto Grande) =================
  function abrirModalEfetivo(matriculaEditar) {
    if (ehLeitura()) { avisarLeitura(); return; }
    const e = matriculaEditar ? efetivoPor(matriculaEditar) : null;
    const editando = !!e;
    const listaUsrs = (window.ccoAuth && window.ccoAuth.listarUsuarios) ? window.ccoAuth.listarUsuarios() : [];
    const usrVinc = e && e.loginVinculado
      ? listaUsrs.find((u) => String(u.login || '').toLowerCase() === String(e.loginVinculado).toLowerCase())
      : null;
    const fotoInicial = e
      ? (e.foto || (window.ccoAuth && window.ccoAuth.resolverFoto ? window.ccoAuth.resolverFoto(e.matricula, e.loginVinculado) : '') || (usrVinc && usrVinc.foto) || '')
      : '';

    const funcoes = ['Chefe de Equipe', 'Motorista', 'Patrulheiro', 'Operador CCO'];
    const funcaoAtual = e && e.funcao ? e.funcao : 'Patrulheiro';

    const corpo =
      '<div class="ef-modal-foto-bloco">' +
        '<div id="mEfFotoBox" class="ef-modal-foto-box" title="Clique para ampliar a foto"></div>' +
        '<div class="ef-modal-foto-acoes">' +
          '<div class="ef-modal-foto-tit">Foto de Identificação do Integrante</div>' +
          '<div class="card-meta" style="margin-bottom:6px">Tire pela câmera ao vivo ou anexe da galeria. Clique na foto para ampliar.</div>' +
          '<div class="linha-botoes" style="flex-wrap:wrap">' +
            '<button type="button" class="btn btn-primario" id="mEfBtnCamera">Tirar foto (Câmera)</button>' +
            '<input type="file" id="mEfFotoCam" accept="image/*" capture="user" class="oculto-input">' +
            '<label class="btn" for="mEfFotoArq">Anexar foto (Galeria)</label>' +
            '<input type="file" id="mEfFotoArq" accept="image/*" class="oculto-input">' +
            '<button type="button" class="btn btn-perigo oculto" id="mEfBtnRemoverFoto">Remover foto</button>' +
          '</div>' +
        '</div>' +
      '</div>' +
      (e && e.loginVinculado
        ? '<div class="bib-det-meta" style="margin:8px 0">Acesso CCO vinculado: <b>' + esc(e.loginVinculado) + '</b> — ao alterar matrícula, nome ou foto aqui, o perfil vinculado também será atualizado.</div>'
        : '') +
      '<div class="grade-2">' +
        '<div><label for="mEfMatricula">Matrícula (obrigatória e única)</label><input type="text" id="mEfMatricula" value="' + esc(e ? e.matricula : '') + '" placeholder="Ex.: 2005"></div>' +
        '<div><label for="mEfNome">Nome de Guerra (obrigatório)</label><input type="text" id="mEfNome" value="' + esc(e ? e.nome : '') + '" placeholder="Ex.: Pereira"></div>' +
      '</div>' +
      '<label for="mEfNomeCompleto">Nome Completo (obrigatório)</label>' +
      '<input type="text" id="mEfNomeCompleto" value="' + esc(e ? (e.nomeCompleto || '') : '') + '" placeholder="Nome completo do integrante">' +
      '<div class="grade-2">' +
        '<div><label for="mEfFuncao">Função principal</label><select id="mEfFuncao">' +
          funcoes.map((f) => '<option value="' + esc(f) + '"' + (f === funcaoAtual ? ' selected' : '') + '>' + esc(f) + '</option>').join('') +
        '</select></div>' +
        '<div><label for="mEfCargo">Cargo / Observação (opcional)</label><input type="text" id="mEfCargo" value="' + esc(e ? (e.cargo || '') : '') + '" placeholder="Ex.: Comando, Subcomando, Inspetor"></div>' +
      '</div>' +
      '<div id="mEfErro" class="motivo" style="margin-top:8px"></div>';

    let fotoModal = fotoInicial;
    const atualizarPrevModal = () => {
      const box = $('mEfFotoBox');
      const btnRm = $('mEfBtnRemoverFoto');
      if (!box) return;
      if (fotoModal) {
        box.innerHTML = '<img class="ef-modal-foto-img" src="' + esc(fotoModal) + '" alt="Foto do integrante">';
        if (btnRm) btnRm.classList.remove('oculto');
      } else {
        box.innerHTML = '<div class="ef-modal-foto-vazio">Sem foto<br>cadastrada</div>';
        if (btnRm) btnRm.classList.add('oculto');
      }
    };

    abrirModal(
      editando ? ('Editar Integrante — ' + (e.nome || e.matricula)) : 'Cadastrar Novo Integrante no Efetivo',
      corpo,
      [
        { rotulo: 'Cancelar', fn: fecharModal },
        {
          rotulo: editando ? 'Salvar alterações' : 'Salvar integrante',
          classe: 'btn-primario',
          fn: () => {
            const err = $('mEfErro');
            const original = e ? e.matricula : '';
            const matricula = $('mEfMatricula').value.trim();
            const nome = $('mEfNome').value.trim();
            const nomeCompleto = $('mEfNomeCompleto').value.trim();
            const funcao = $('mEfFuncao').value;
            const cargo = $('mEfCargo').value.trim();
            if (!matricula || !nome || !nomeCompleto) {
              err.textContent = 'Matrícula, Nome Completo e Nome de Guerra são obrigatórios.';
              return;
            }
            const existe = efetivoPor(matricula);
            if (existe && matricula !== original) {
              err.textContent = 'Já existe um integrante com a matrícula ' + matricula + '.';
              return;
            }
            const pessoa = { matricula, nome, nomeCompleto, funcao, cargo, foto: fotoModal };
            if (original && e) {
              const loginAnt = e.loginVinculado || '';
              Object.assign(e, pessoa, { loginVinculado: loginAnt });
              if (matricula !== original) dados.frota.forEach((v) => v.composicao.forEach((c) => { if (c.matricula === original) c.matricula = matricula; }));
              if (loginAnt && window.ccoAuth && window.ccoAuth.atualizarVinculoUsuario) {
                window.ccoAuth.atualizarVinculoUsuario(loginAnt, matricula, fotoModal, nome, nomeCompleto);
              }
              log('Efetivo alterado: ' + matricula + ' - ' + nomeCompleto + ' (' + nome + ', ' + funcao + (cargo ? ', ' + cargo : '') + ')');
              toast('Integrante atualizado com sucesso!');
            } else {
              pessoa.loginVinculado = '';
              dados.efetivo.push(pessoa);
              log('Efetivo cadastrado: ' + matricula + ' - ' + nomeCompleto + ' (' + nome + ', ' + funcao + (cargo ? ', ' + cargo : '') + ')');
              toast('Integrante cadastrado no Efetivo!');
            }
            fecharModal();
            salvar();
            renderTudo();
          }
        }
      ]
    );

    atualizarPrevModal();

    if ($('mEfFotoBox')) {
      $('mEfFotoBox').addEventListener('click', () => {
        if (fotoModal && window.ccoAuth && window.ccoAuth.abrirZoomFoto) {
          window.ccoAuth.abrirZoomFoto(fotoModal, $('mEfNomeCompleto').value || $('mEfNome').value || 'Integrante', 'Matrícula: ' + ($('mEfMatricula').value || '-'));
        }
      });
    }
    if ($('mEfBtnCamera')) {
      $('mEfBtnCamera').addEventListener('click', async () => {
        if (!window.ccoAuth || !window.ccoAuth.capturarFotoCamera) return;
        const cap = await window.ccoAuth.capturarFotoCamera($('mEfFotoCam'));
        if (cap) { fotoModal = cap; atualizarPrevModal(); }
      });
    }
    if ($('mEfFotoArq')) {
      $('mEfFotoArq').addEventListener('change', async (ev) => {
        const arq = ev.target.files && ev.target.files[0];
        if (!arq) return;
        try { fotoModal = await redimensionarFoto(arq); atualizarPrevModal(); }
        catch (errFoto) { toast(errFoto.message, true); ev.target.value = ''; }
      });
    }
    if ($('mEfBtnRemoverFoto')) {
      $('mEfBtnRemoverFoto').addEventListener('click', () => {
        fotoModal = '';
        if ($('mEfFotoArq')) $('mEfFotoArq').value = '';
        if ($('mEfFotoCam')) $('mEfFotoCam').value = '';
        atualizarPrevModal();
      });
    }
  }

  function editarEfetivoForm(m) {
    abrirModalEfetivo(m);
  }

  async function excluirEfetivo(m) {
    if (!ehAdminMestre()) { avisarMestre(); return; }
    const e = efetivoPor(m);
    if (!e) return;
    const v = dados.frota.find((x) => x.composicao.some((c) => c.matricula === m));
    if (v) { alerta(e.nome + ' está empenhado na viatura ' + v.prefixo + '. Remova-o da equipe antes de excluir.'); return; }
    if (!(await confirmar('Excluir ' + m + ' - ' + e.nome + '?', 'Excluir'))) return;
    if (e.loginVinculado) {
      dados.config.efetivoOcultosLogin = Array.isArray(dados.config.efetivoOcultosLogin) ? dados.config.efetivoOcultosLogin : [];
      const lgEx = String(e.loginVinculado).trim().toLowerCase();
      if (!dados.config.efetivoOcultosLogin.includes(lgEx)) dados.config.efetivoOcultosLogin.push(lgEx);
    }
    dados.efetivo = dados.efetivo.filter((x) => x.matricula !== m);
    log('Efetivo excluído: ' + m + ' - ' + e.nome);
    salvar(); renderTudo();
  }

  // ================= Frota =================
  function limparFrota() {
    ['fId', 'fPrefixo', 'fPlaca', 'fModelo', 'fImei', 'fImeiCelular'].forEach((i) => { $(i).value = ''; });
    $('fOrigem').selectedIndex = 0;
    $('fStatus').value = 'Disponível';
    if ($('fSetor').options.length) $('fSetor').selectedIndex = 0;
  }
  function salvarFrota() {
    if (!ehAdminMestre()) { avisarMestre(); return; }
    const id = $('fId').value;
    const prefixo = $('fPrefixo').value.trim().toUpperCase();
    if (!prefixo) { toast('Informe o Inicial/Prefixo.', true); return; }
    if (dados.frota.some((v) => v.id !== id && v.prefixo.toUpperCase() === prefixo)) { toast('Já existe uma viatura com este prefixo.', true); return; }
    const campos = {
      prefixo, placa: $('fPlaca').value.trim().toUpperCase(), modelo: $('fModelo').value.trim(),
      origem: $('fOrigem').value, imei: $('fImei').value.trim(), imeiCelular: $('fImeiCelular').value.trim(), setor: $('fSetor').value
    };
    const novoStatus = $('fStatus').value;
    let v;
    if (id) {
      v = viaturaPorId(id);
      Object.assign(v, campos);
      log('Viatura alterada: ' + v.prefixo + ' (' + v.setor + ', ' + v.origem + ')');
    } else {
      v = Object.assign({ id: uid(), status: 'Disponível', motivo: '', lat: null, lon: null, fonteLoc: '', atualizadoEm: null, composicao: [], relato: RELATO_VAZIO() }, campos);
      dados.frota.push(v);
      log('Viatura cadastrada: ' + v.prefixo + ' (' + v.setor + ')');
    }
    salvar(); limparFrota(); renderTudo();
    if (novoStatus !== v.status) mudarStatus(v.id, novoStatus);
  }
  function editarFrotaForm(id) {
    if (!ehAdminMestre()) { avisarMestre(); return; }
    const v = viaturaPorId(id);
    if (!v) return;
    $('fId').value = v.id; $('fPrefixo').value = v.prefixo; $('fPlaca').value = v.placa; $('fModelo').value = v.modelo;
    $('fOrigem').value = v.origem; $('fImei').value = v.imei; $('fImeiCelular').value = v.imeiCelular;
    $('fSetor').value = v.setor; $('fStatus').value = v.status;
  }
  async function excluirFrota(id) {
    if (!ehAdminMestre()) { avisarMestre(); return; }
    const v = viaturaPorId(id);
    if (!v) return;
    if (!(await confirmar('Excluir a viatura ' + v.prefixo + '? A equipe embarcada será liberada.', 'Excluir'))) return;
    dados.frota = dados.frota.filter((x) => x.id !== id);
    if (mapa && marcadores[id]) { mapa.removeLayer(marcadores[id]); delete marcadores[id]; }
    log('Viatura excluída: ' + v.prefixo);
    salvar(); renderTudo();
  }

  // ================= GPS Ao Vivo Opcional, Controle por Viatura (01/CCO) e Perímetro Valparaíso =================
  function distanciaKm(lat1, lon1, lat2, lon2) {
    const r = 6371;
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
      Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return r * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function pontoDentroDeValparaiso(lat, lon, areasOpcional, geoOpcional) {
    const la = Number(lat);
    const lo = Number(lon);
    if (!isFinite(la) || !isFinite(lo)) return true;

    // 1. Prioridade absoluta: consulta geográfica real confirmada (Google Maps / Nominatim / Photon / BigDataCloud)
    const geo = geoOpcional || obterGeoCacheConfirmado(la, lo);
    if (geo && geo.confirmado && typeof geo.ehValparaisoReal === 'boolean') {
      return geo.ehValparaisoReal;
    }

    // 2. Polígonos oficiais dos setores de Valparaíso de Goiás desenhados no mapa
    const areas = areasOpcional || (dados && dados.config && dados.config.areasSetores) || AREAS_SETORES_SUGERIDAS;
    if (areas && typeof areas === 'object') {
      const chaves = Object.keys(areas);
      for (let i = 0; i < chaves.length; i++) {
        const pts = areas[chaves[i]];
        if (Array.isArray(pts) && pts.length >= 3 && pontoNoPoligono(la, lo, pts)) return true;
      }
    }

    // 3. Limite municipal estrito de Valparaíso de Goiás - GO (sem englobar Gama - DF, Santa Maria - DF, Novo Gama - GO ou Cidade Ocidental - GO)
    return la >= -16.1080 && la <= -16.0380 && lo >= -48.0220 && lo <= -47.9480;
  }

  function matriculaDoUsuarioLogado() {
    if (!window.ccoAuth || !window.ccoAuth.usuarioAtual) return '';
    const u = window.ccoAuth.usuarioAtual();
    if (!u) return '';
    const mDireta = String(u.matricula || '').trim();
    if (mDireta) return mDireta;
    const ef = encontrarEfetivoDoUsuario(u);
    return ef ? String(ef.matricula || '').trim() : '';
  }

  function podeAssumirPlantaoCCO() {
    if (!window.ccoAuth || !window.ccoAuth.usuarioAtual) return { ok: false, motivo: 'Faça login primeiro.' };
    const u = window.ccoAuth.usuarioAtual();
    if (!u || !u.login) return { ok: false, motivo: 'Faça login primeiro.' };
    if (ehAdmin() || u.perfil === 'operador') return { ok: true, elevacaoPlantao: false };
    const mat = matriculaDoUsuarioLogado();
    if (mat) {
      return { ok: true, elevacaoPlantao: true, matricula: mat };
    }
    return {
      ok: false,
      motivo: 'Para assumir o Plantão CCO e ativar os acessos de Operador, vincule primeiro sua Matrícula (ou Nº Provisório) em Menu -> Minha conta (ou solicite ao Administrador).'
    };
  }

  function sincronizarStatusOperadorPlantao() {
    if (!window.ccoAuth || typeof window.ccoAuth.definirPlantaoAtivoMeu !== 'function') return;
    window.ccoAuth.definirPlantaoAtivoMeu(souOperadorPlantaoAtivo());
  }

  function souOperadorPlantaoAtivo() {
    if (!dados || !dados.plantao || !dados.plantao.atual) return false;
    const at = dados.plantao.atual;
    const u = window.ccoAuth ? window.ccoAuth.usuarioAtual() : null;
    if (!u || !u.login) return false;
    const lgU = String(u.login).trim().toLowerCase();
    const lgA = String(at.login || '').trim().toLowerCase();
    if (lgU && lgA && lgU === lgA) return true;
    const efU = encontrarEfetivoDoUsuario(u);
    if (efU && at.matricula && String(efU.matricula).trim() === String(at.matricula).trim()) return true;
    return false;
  }

  function souDaEquipeDaViatura(v) {
    if (!v || !Array.isArray(v.composicao) || !v.composicao.length) return false;
    const u = window.ccoAuth ? window.ccoAuth.usuarioAtual() : null;
    if (!u) return false;
    const efU = encontrarEfetivoDoUsuario(u);
    const matU = efU ? String(efU.matricula).trim() : String(u.matricula || '').trim();
    if (!matU) return false;
    return v.composicao.some((c) => String(c.matricula).trim() === matU);
  }

  function souChefeDaViatura(v) {
    if (!v || !Array.isArray(v.composicao) || !v.composicao.length) return false;
    const u = window.ccoAuth ? window.ccoAuth.usuarioAtual() : null;
    if (!u) return false;
    const efU = encontrarEfetivoDoUsuario(u);
    const matU = efU ? String(efU.matricula).trim() : String(u.matricula || '').trim();
    if (!matU) return false;
    return v.composicao.some((c) => c.chefe && String(c.matricula).trim() === matU);
  }

  // Separação estrita por viatura:
  // - Admin Mestre (admin) e Operador de Plantão CCO ativo podem acionar/testar qualquer viatura
  // - Na equipe da viatura: somente o Chefe de Equipe (01) daquela viatura (ou integrante dela se ainda não houver chefe marcado) pode ligar/desligar o GPS daquela viatura
  // - Integrantes de outra viatura (ex.: VTR-02) ficam impossibilitados de mexer no GPS da VTR-01
  function podeControlarGpsViatura(v) {
    if (!v || ehLeitura()) return { ok: false, motivo: 'Acesso somente leitura.' };
    if (ehAdminMestre()) return { ok: true, dica: 'Admin Mestre: controle operacional da viatura' };
    if (souOperadorPlantaoAtivo()) return { ok: true, dica: 'Operador CCO em serviço: controle da viatura' };

    const comp = Array.isArray(v.composicao) ? v.composicao : [];
    const chefeComp = comp.find((c) => c.chefe);
    if (chefeComp) {
      if (souChefeDaViatura(v)) {
        return { ok: true, dica: 'Chefe de Equipe (01) desta viatura: ligar/desligar GPS opcional' };
      }
      const efCh = efetivoPor(chefeComp.matricula);
      const nomeCh = efCh ? efCh.nome : ('Mat. ' + chefeComp.matricula);
      return {
        ok: false,
        motivo: 'GPS exclusivo do Chefe de Equipe (01) desta viatura (' + nomeCh + '), do Operador CCO ou do Admin Mestre.'
      };
    }

    if (comp.length > 0) {
      if (souDaEquipeDaViatura(v)) {
        return { ok: true, dica: 'Integrante escalado nesta viatura: ligar/desligar GPS opcional' };
      }
      return {
        ok: false,
        motivo: 'Você não está escalado na ' + v.prefixo + '. Cada equipe controla apenas o GPS da própria viatura.'
      };
    }

    return {
      ok: false,
      motivo: 'Escale a equipe e o Chefe (01) em "Setor/Equipe" primeiro (ou assuma o Plantão CCO).'
    };
  }

  // Sigilo entre equipes:
  // Quando uma viatura sai de Valparaíso, somente Admin Mestre, Comando (Admin), o Operador CCO do momento
  // e a própria equipe da viatura veem a posição externa. Outras equipes veem apenas o último registro dentro de Valparaíso.
  function podeVerInfoExternaViatura(v) {
    if (!v) return false;
    if (ehAdminMestre() || ehAdmin()) return true;
    if (souOperadorPlantaoAtivo()) return true;
    if (souDaEquipeDaViatura(v)) return true;
    return false;
  }

  function posicaoExibidaViatura(v) {
    if (!v || v.lat == null || v.lon == null) return null;
    const lat = Number(v.lat);
    const lon = Number(v.lon);
    if (!isFinite(lat) || !isFinite(lon)) return null;
    if (pontoDentroDeValparaiso(lat, lon) || podeVerInfoExternaViatura(v)) {
      return { lat, lon, mascarada: false };
    }
    if (v.ultimaPosValparaiso && isFinite(Number(v.ultimaPosValparaiso.lat)) && isFinite(Number(v.ultimaPosValparaiso.lon))) {
      return { lat: Number(v.ultimaPosValparaiso.lat), lon: Number(v.ultimaPosValparaiso.lon), mascarada: true };
    }
    return null;
  }

  function registrarPontoValidoValparaisoSeDentro(v, lat, lon, agoraIso) {
    if (!v || !isFinite(lat) || !isFinite(lon)) return false;
    if (pontoDentroDeValparaiso(lat, lon)) {
      v.ultimaPosValparaiso = {
        lat,
        lon,
        setor: setorDoPonto(lat, lon) || v.setor,
        em: agoraIso || new Date().toISOString()
      };
      return true;
    }
    return false;
  }

  function verificarAlertaPerimetroValparaiso() {
    const banner = $('alertaPerimetroBanner');
    const txt = $('alertaPerimetroTexto');
    if (!banner || !txt || !dados) return;

    // Aviso discreto restrito EXCLUSIVAMENTE ao Comando / Admin Mestre / Operador CCO ativo
    const autorizadoVerAviso = ehAdminMestre() || ehAdmin() || souOperadorPlantaoAtivo();
    if (!autorizadoVerAviso || Date.now() < alertaPerimetroSilenciadoAte) {
      banner.classList.add('oculto');
      return;
    }

    const alertas = [];
    dados.frota.forEach((v) => {
      if (v.lat == null || v.lon == null) return;
      const lat = Number(v.lat);
      const lon = Number(v.lon);
      if (pontoDentroDeValparaiso(lat, lon)) return;
      const g = gpsVivoMapa[v.id];
      const st = statusGpsVivoViatura(v.id);
      if (!st || !st.emDia) return;
      const desdeIso = (g && g.foraValparaisoDesde) ? g.foraValparaisoDesde : v.atualizadoEm;
      const desdeMs = Date.parse(desdeIso || 0);
      if (isNaN(desdeMs)) return;
      const minFora = Math.floor((Date.now() - desdeMs) / 60000);
      if (minFora >= 30) {
        const ultSetor = (v.ultimaPosValparaiso && v.ultimaPosValparaiso.setor) ? v.ultimaPosValparaiso.setor : v.setor;
        alertas.push({
          vtrId: v.id,
          prefixo: v.prefixo,
          minFora,
          desdeHora: fmtHora(desdeIso).slice(0, 5),
          ultSetor
        });
      }
    });

    if (!alertas.length) {
      banner.classList.add('oculto');
      return;
    }

    alertas.sort((a, b) => b.minFora - a.minFora);
    const pr = alertas[0];
    const nivelTxt = pr.minFora >= 60 ? 'AVISO OPERACIONAL (1H+ FORA DO PERÍMETRO · COMANDO/CCO)' : 'AVISO OPERACIONAL (30+ MIN FORA DO PERÍMETRO · COMANDO/CCO)';
    const extraOutros = alertas.length > 1 ? (' (+ ' + (alertas.length - 1) + ' viatura(s))') : '';
    txt.textContent = nivelTxt + ': ' + pr.prefixo + ' está fora do entorno de Valparaíso de Goiás há ' + pr.minFora + ' min (desde ' + pr.desdeHora + ' · último setor: ' + pr.ultSetor + ')' + extraOutros + '.';
    banner.dataset.vtrId = pr.vtrId;
    banner.classList.remove('oculto');
  }

  function detectarTipoDispositivoGps() {
    if (window.ccoAPI && !window.ccoAPI.ehWeb) return 'Executável PC (.exe)';
    const ua = navigator.userAgent || '';
    const minLado = Math.min(window.screen ? window.screen.width : window.innerWidth, window.screen ? window.screen.height : window.innerHeight);
    const ehStandalone = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
    const ehTablet = /iPad|Tablet/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua)) || (minLado >= 600 && 'ontouchstart' in window);
    if (ehTablet) return ehStandalone ? 'App Tablet (Tela Cheia)' : 'Tablet';
    if (/Android|iPhone|iPod/i.test(ua) || minLado < 600) {
      return ehStandalone ? 'App APK / Celular' : 'Celular (Navegador)';
    }
    return 'Navegador Web / Notebook';
  }

  function viaturaTemRastreadorFisicoAtivo(v) {
    if (!v || !dados || !dados.config || !dados.config.gps || !dados.config.gps.ativo) return false;
    if (v.origem !== O_TRK && v.origem !== O_HIB) return false;
    if (!String(v.imei || '').trim()) return false;
    if (!String(v.fonteLoc || '').startsWith('GPS Instalado')) return false;
    const t = Date.parse(v.atualizadoEm || 0);
    return !isNaN(t) && (Date.now() - t) < LIMITE_RASTREADOR_MS;
  }

  function statusGpsVivoViatura(vtrId) {
    const g = gpsVivoMapa[vtrId];
    if (!g || !g.atualizadoEm) return null;
    const t = Date.parse(g.atualizadoEm);
    if (isNaN(t)) return null;
    const idadeSeg = Math.max(0, Math.round((Date.now() - t) / 1000));
    const emDia = !!g.ativo && idadeSeg <= 150;
    const semSinal = !!g.ativo && idadeSeg > 150;
    return Object.assign({}, g, { idadeSeg, emDia, semSinal });
  }

  function htmlPainelGpsVivoVtr(v) {
    if (!podeVerInfoExternaViatura(v) && v.lat != null && v.lon != null && !pontoDentroDeValparaiso(Number(v.lat), Number(v.lon))) {
      return '';
    }
    const st = statusGpsVivoViatura(v.id);
    if (!st) return '';
    const velTxt = (typeof st.velocidadeKmh === 'number' && st.velocidadeKmh >= 2) ? (st.velocidadeKmh + ' km/h') : 'Parada';
    const precTxt = (typeof st.precisao === 'number' && st.precisao > 0) ? ('±' + Math.round(st.precisao) + 'm') : '';
    const respTxt = st.responsavelNome ? (' · ' + esc(st.responsavelNome)) : '';
    const dispTxt = st.dispositivo ? (' · ' + esc(st.dispositivo)) : '';
    const latN = Number(st.lat);
    const lonN = Number(st.lon);
    const dentroValp = (isFinite(latN) && isFinite(lonN)) ? pontoDentroDeValparaiso(latN, lonN) : true;
    const setorMapa = (isFinite(latN) && isFinite(lonN)) ? setorDoPonto(latN, lonN) : null;
    const setorTxt = setorMapa ? (' · ' + esc(setorMapa)) : (!dentroValp ? ' · Fora do perímetro de Valparaíso' : '');

    let avisoForaHtml = '';
    if (!dentroValp && st.emDia && (ehAdminMestre() || ehAdmin() || souOperadorPlantaoAtivo())) {
      const desdeIso = st.foraValparaisoDesde || st.atualizadoEm;
      const minFora = Math.max(0, Math.floor((Date.now() - Date.parse(desdeIso)) / 60000));
      if (minFora >= 30) {
        avisoForaHtml = '<div style="width:100%;margin-top:3px;font-weight:700">Aviso Comando/CCO: fora de Valparaíso há ' + minFora + ' min (desde ' + fmtHora(desdeIso).slice(0, 5) + ').</div>';
      }
    }

    if (st.emDia) {
      return '<div class="gps-vivo-box ' + (!dentroValp && (ehAdminMestre() || ehAdmin() || souOperadorPlantaoAtivo()) ? 'alerta' : 'ativo') + '">' +
        '<span class="gps-vivo-dot"></span>' +
        '<b>GPS AO VIVO (OPCIONAL)</b>' + setorTxt + ' · ' + esc(velTxt) + (precTxt ? ' (' + esc(precTxt) + ')' : '') + dispTxt + respTxt +
        ' · ' + fmtHora(st.atualizadoEm) +
        avisoForaHtml +
      '</div>';
    }
    if (st.semSinal) {
      const min = Math.max(2, Math.round(st.idadeSeg / 60));
      return '<div class="gps-vivo-box alerta">' +
        '<b>SINAL GPS SEM RESPOSTA HÁ ' + min + ' MIN</b>' + setorTxt + dispTxt + respTxt +
        ' · Última pos.: ' + fmtHora(st.atualizadoEm) +
      '</div>';
    }
    return '<div class="gps-vivo-box inativo">' +
      'GPS desligado pelo operador (Intervalo/Pausa) · Última pos.: ' + fmtHora(st.atualizadoEm) + setorTxt + dispTxt + respTxt +
    '</div>';
  }

  async function ativarWakeLockGps() {
    try {
      if (gpsTransmissaoAtual && 'wakeLock' in navigator && !gpsTransmissaoAtual.wakeLock) {
        gpsTransmissaoAtual.wakeLock = await navigator.wakeLock.request('screen');
        gpsTransmissaoAtual.wakeLock.addEventListener('release', () => {
          if (gpsTransmissaoAtual) gpsTransmissaoAtual.wakeLock = null;
        });
      }
    } catch (e) { /* aparelho nao suporta ou bateria fraca */ }
  }

  function liberarWakeLockGps() {
    try {
      if (gpsTransmissaoAtual && gpsTransmissaoAtual.wakeLock) {
        gpsTransmissaoAtual.wakeLock.release().catch(() => {});
        gpsTransmissaoAtual.wakeLock = null;
      }
    } catch (e) { /* ignora */ }
  }

  function atualizarBannerGpsTransmissao() {
    const banner = $('alertaGpsAtivoBanner');
    const txt = $('alertaGpsAtivoTexto');
    if (!banner || !txt) return;
    if (!gpsTransmissaoAtual) {
      banner.classList.add('oculto');
      return;
    }
    const v = viaturaPorId(gpsTransmissaoAtual.vtrId);
    const pref = v ? v.prefixo : gpsTransmissaoAtual.vtrId;
    const p = gpsTransmissaoAtual.ultimaPos;
    const setorAg = (p && isFinite(p.lat) && isFinite(p.lon))
      ? (setorDoPonto(p.lat, p.lon) || (pontoDentroDeValparaiso(p.lat, p.lon) ? 'Valparaíso de Goiás' : 'Fora do perímetro de Valparaíso'))
      : null;
    const infoExtra = p
      ? ((setorAg ? ' · ' + setorAg : '') + ' · Precisão ±' + Math.round(p.precisao || 0) + 'm · ' + (p.velocidadeKmh >= 2 ? p.velocidadeKmh + ' km/h' : 'Parada') + ' · ' + fmtHora(p.atualizadoEm))
      : ' · Obtendo sinal de satélite GPS...';
    txt.textContent = 'GPS OPCIONAL LIGADO (' + detectarTipoDispositivoGps() + '): Transmitindo posição da ' + pref + infoExtra;
    banner.classList.remove('oculto');
  }

  async function enviarPosicaoGpsLocalParaNuvem(coords, forcarSalvarDados) {
    if (!gpsTransmissaoAtual || !coords) return;
    const v = viaturaPorId(gpsTransmissaoAtual.vtrId);
    if (!v) {
      desligarGpsAoVivoLocal(true);
      return;
    }
    const lat = Number(coords.latitude);
    const lon = Number(coords.longitude);
    if (!isFinite(lat) || !isFinite(lon)) return;
    const precisao = typeof coords.accuracy === 'number' ? Math.round(coords.accuracy) : null;
    const velocidadeKmh = (typeof coords.speed === 'number' && coords.speed >= 0) ? Math.round(coords.speed * 3.6) : 0;
    const direcao = (typeof coords.heading === 'number' && isFinite(coords.heading)) ? Math.round(coords.heading) : null;
    const agoraIso = new Date().toISOString();
    const disp = detectarTipoDispositivoGps();
    const autor = resolverAutorAtualParaAuditoria();
    const respNome = autor.nome || (window.ccoAuth && window.ccoAuth.usuarioAtual().nome) || 'Operador';

    const dentroValp = registrarPontoValidoValparaisoSeDentro(v, lat, lon, agoraIso);
    const prevGps = gpsVivoMapa[v.id] || {};
    const foraDesde = dentroValp ? null : (prevGps.foraValparaisoDesde || agoraIso);

    const payload = {
      vtrId: v.id,
      prefixo: v.prefixo,
      lat,
      lon,
      precisao,
      velocidadeKmh,
      direcao,
      dispositivo: disp,
      responsavelNome: respNome,
      responsavelMat: autor.matricula || '',
      responsavelLogin: autor.login || '',
      dentroValparaiso: dentroValp,
      foraValparaisoDesde: foraDesde,
      ativo: true,
      atualizadoEm: agoraIso
    };

    gpsTransmissaoAtual.ultimaPos = payload;
    gpsVivoMapa[v.id] = payload;

    if (!viaturaTemRastreadorFisicoAtivo(v)) {
      v.lat = lat;
      v.lon = lon;
      v.fonteLoc = 'GPS Ao Vivo (' + disp + ' · ' + respNome + ')';
      v.atualizadoEm = agoraIso;
      registrarPontoMapeamentoTurno(v, forcarSalvarDados ? 'Início de GPS opcional no turno' : 'Passagem em setor (GPS opcional)', { forcar: !!forcarSalvarDados });
      moverMarcador(v);
    }

    atualizarBannerGpsTransmissao();
    verificarAlertaPerimetroValparaiso();
    atualizarIndicador();

    if (window.ccoCloud && typeof window.ccoCloud.publicarGpsAoVivo === 'function') {
      window.ccoCloud.publicarGpsAoVivo(v.id, payload);
    }

    const agoraMs = Date.now();
    if (forcarSalvarDados || !gpsTransmissaoAtual.ultimoSaveDadosMs || (agoraMs - gpsTransmissaoAtual.ultimoSaveDadosMs) >= 30000) {
      gpsTransmissaoAtual.ultimoSaveDadosMs = agoraMs;
      salvar();
    }
  }

  async function assumirViaturaELigarGps(vtrId) {
    if (ehLeitura()) { avisarLeitura(); return; }
    const v = viaturaPorId(vtrId);
    if (!v) return;

    const perm = podeControlarGpsViatura(v);
    if (!perm.ok) {
      toast(perm.motivo, true);
      return;
    }

    if (!navigator.geolocation) {
      toast('Este aparelho/navegador não possui suporte a GPS.', true);
      return;
    }

    if (gpsTransmissaoAtual && gpsTransmissaoAtual.vtrId !== v.id) {
      const ant = viaturaPorId(gpsTransmissaoAtual.vtrId);
      const okTroca = await confirmar(
        'Este aparelho já está transmitindo o GPS da ' + (ant ? ant.prefixo : 'outra viatura') + '. Deseja desligar nela e ligar na ' + v.prefixo + '?',
        'Trocar Viatura GPS'
      );
      if (!okTroca) return;
      await desligarGpsAoVivoLocal(true);
    }

    const disp = detectarTipoDispositivoGps();
    const autor = resolverAutorAtualParaAuditoria();
    const uAtual = window.ccoAuth ? window.ccoAuth.usuarioAtual() : null;
    const respNome = autor.nome || (uAtual && uAtual.nome) || 'Operador';

    if (gpsTransmissaoAtual) await desligarGpsAoVivoLocal(true);

    gpsTransmissaoAtual = {
      vtrId: v.id,
      watchId: null,
      timerId: null,
      wakeLock: null,
      ultimaPos: null,
      ultimoSaveDadosMs: 0
    };

    ativarWakeLockGps();
    atualizarBannerGpsTransmissao();
    log(v.prefixo + ': ' + respNome + ' ligou o GPS opcional (' + disp + ').');
    salvar();
    renderTudo();
    toast('Obtendo localização GPS opcional para ' + v.prefixo + ' (pode desligar a qualquer momento)...');

    const opcoesGeo = { enableHighAccuracy: true, maximumAge: 3000, timeout: 15000 };

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        enviarPosicaoGpsLocalParaNuvem(pos.coords, true);
        renderMapa();
        renderOperacao();
        toast('GPS opcional ligado na ' + v.prefixo + '!');
      },
      (err) => {
        const msg = err && err.code === 1
          ? 'Permissão de localização negada neste aparelho. Libere a localização nas configurações do navegador se quiser transmitir.'
          : 'Aguardando sinal de satélite GPS (vá para área aberta)...';
        toast(msg, err && err.code === 1);
      },
      opcoesGeo
    );

    gpsTransmissaoAtual.watchId = navigator.geolocation.watchPosition(
      (pos) => { enviarPosicaoGpsLocalParaNuvem(pos.coords, false); },
      () => { /* continua tentando pelo heartbeat */ },
      opcoesGeo
    );

    gpsTransmissaoAtual.timerId = setInterval(() => {
      if (!gpsTransmissaoAtual) return;
      navigator.geolocation.getCurrentPosition(
        (pos) => { enviarPosicaoGpsLocalParaNuvem(pos.coords, false); },
        () => {
          if (gpsTransmissaoAtual && gpsTransmissaoAtual.ultimaPos) {
            enviarPosicaoGpsLocalParaNuvem({
              latitude: gpsTransmissaoAtual.ultimaPos.lat,
              longitude: gpsTransmissaoAtual.ultimaPos.lon,
              accuracy: gpsTransmissaoAtual.ultimaPos.precisao,
              speed: (gpsTransmissaoAtual.ultimaPos.velocidadeKmh || 0) / 3.6,
              heading: gpsTransmissaoAtual.ultimaPos.direcao
            }, false);
          }
        },
        opcoesGeo
      );
    }, 6000);
  }

  async function desligarGpsAoVivoLocal(silencioso) {
    if (!gpsTransmissaoAtual) return;
    const vtrId = gpsTransmissaoAtual.vtrId;
    if (gpsTransmissaoAtual.watchId != null && navigator.geolocation) {
      navigator.geolocation.clearWatch(gpsTransmissaoAtual.watchId);
    }
    if (gpsTransmissaoAtual.timerId) {
      clearInterval(gpsTransmissaoAtual.timerId);
    }
    liberarWakeLockGps();
    gpsTransmissaoAtual = null;
    atualizarBannerGpsTransmissao();

    const v = viaturaPorId(vtrId);
    if (window.ccoCloud && typeof window.ccoCloud.encerrarGpsAoVivo === 'function') {
      await window.ccoCloud.encerrarGpsAoVivo(vtrId, {});
    }
    if (gpsVivoMapa[vtrId]) {
      gpsVivoMapa[vtrId].ativo = false;
      gpsVivoMapa[vtrId].encerradoEm = new Date().toISOString();
    }
    if (v && !viaturaTemRastreadorFisicoAtivo(v)) {
      const disp = detectarTipoDispositivoGps();
      v.fonteLoc = 'GPS desligado (' + disp + ' · última pos.)';
    }
    verificarAlertaPerimetroValparaiso();
    atualizarIndicador();
    if (!silencioso) {
      if (v) log(v.prefixo + ': GPS opcional desligado pelo operador (intervalo/pausa).');
      salvar();
      renderTudo();
      toast('GPS desligado. A viatura continua ativa normalmente.');
    }
  }

  function aoReceberGpsAoVivoRemoto(mapaRemoto) {
    gpsVivoMapa = mapaRemoto || {};
    let moveu = false;
    Object.keys(gpsVivoMapa).forEach((vtrId) => {
      const g = gpsVivoMapa[vtrId];
      const v = viaturaPorId(vtrId);
      if (!v || !g || !isFinite(Number(g.lat)) || !isFinite(Number(g.lon))) return;
      if (gpsTransmissaoAtual && gpsTransmissaoAtual.vtrId === vtrId) return;
      if (viaturaTemRastreadorFisicoAtivo(v)) return;
      const tGps = Date.parse(g.atualizadoEm || 0);
      const tVtr = Date.parse(v.atualizadoEm || 0);
      if (!isNaN(tGps) && (isNaN(tVtr) || tGps >= tVtr || g.ativo)) {
        const nLat = Number(g.lat);
        const nLon = Number(g.lon);
        registrarPontoValidoValparaisoSeDentro(v, nLat, nLon, g.atualizadoEm || new Date().toISOString());
        if (v.lat !== nLat || v.lon !== nLon) moveu = true;
        v.lat = nLat;
        v.lon = nLon;
        v.atualizadoEm = g.atualizadoEm || v.atualizadoEm;
        const disp = g.dispositivo || 'Aparelho';
        const resp = g.responsavelNome || 'Operador';
        v.fonteLoc = g.ativo
          ? ('GPS Ao Vivo (' + disp + ' · ' + resp + ')')
          : ('GPS desligado (' + disp + ' · ' + resp + ')');
        if (g.ativo) {
          registrarPontoMapeamentoTurno(v, 'Passagem em setor (GPS opcional)', { em: g.atualizadoEm });
        }
        moverMarcador(v);
      }
    });
    verificarAlertaPerimetroValparaiso();
    atualizarIndicador();
    if (moveu) renderMapa();
    renderOperacao();
  }

  // ================= GPS (rastreador instalado, celular do chefe, Traccar ou API genérica) =================
  function cabecalhosGps(g) {
    const h = {};
    if (g.auth === 'basic' && g.usuario) h.Authorization = 'Basic ' + btoa(unescape(encodeURIComponent(g.usuario + ':' + g.senha)));
    else if (g.auth === 'token' && g.token) h.Authorization = 'Bearer ' + g.token;
    return h;
  }
  function parseTempo(t) {
    if (t == null) return Date.now();
    const n = typeof t === 'number' ? (t < 1e12 ? t * 1000 : t) : Date.parse(t);
    return isNaN(n) ? Date.now() : n;
  }
  async function buscarPosicoes(g) {
    if (!g.url) return { ok: false, erro: 'Informe a URL do servidor.' };
    const cab = cabecalhosGps(g);
    if (g.modo === 'traccar') {
      const base = g.url.trim().replace(/\/+$/, '').replace(/\/api$/, '');
      const dev = await window.ccoAPI.requisitarGPS({ url: base + '/api/devices', cabecalhos: cab });
      if (!dev.ok) return { ok: false, erro: dev.erro || ('/api/devices respondeu HTTP ' + dev.status + (dev.status === 401 ? ' (credenciais inválidas)' : '')) };
      const pos = await window.ccoAPI.requisitarGPS({ url: base + '/api/positions', cabecalhos: cab });
      if (!pos.ok) return { ok: false, erro: pos.erro || ('/api/positions respondeu HTTP ' + pos.status) };
      if (!Array.isArray(dev.json) || !Array.isArray(pos.json)) return { ok: false, erro: 'Resposta inesperada: o servidor não retornou listas JSON do Traccar.' };
      const idPara = {};
      dev.json.forEach((d) => { idPara[d.id] = String(d.uniqueId); });
      return { ok: true, itens: pos.json.map((p) => ({ id: idPara[p.deviceId] || String(p.deviceId), lat: p.latitude, lon: p.longitude, t: parseTempo(p.fixTime || p.deviceTime || p.serverTime) })) };
    }
    const r = await window.ccoAPI.requisitarGPS({ url: g.url.trim(), cabecalhos: cab });
    if (!r.ok) return { ok: false, erro: r.erro || ('Servidor respondeu HTTP ' + r.status) };
    const arr = Array.isArray(r.json) ? r.json : ((r.json && (r.json.data || r.json.positions || r.json.items || r.json.vehicles)) || []);
    const itens = arr.map((o) => {
      const id = o.imei != null ? o.imei : (o.uniqueId != null ? o.uniqueId : (o.deviceId != null ? o.deviceId : o.id));
      const lat = o.lat != null ? o.lat : o.latitude;
      const lon = o.lon != null ? o.lon : (o.lng != null ? o.lng : o.longitude);
      return { id: String(id), lat: Number(lat), lon: Number(lon), t: parseTempo(o.timestamp || o.time || o.fixTime || o.updated_at) };
    }).filter((i) => i.id !== 'undefined' && isFinite(i.lat) && isFinite(i.lon));
    if (!itens.length) return { ok: false, erro: 'Nenhuma posição válida (esperado lista com imei/uniqueId, lat e lon).' };
    return { ok: true, itens };
  }
  function casar(itens) {
    const porId = {};
    itens.forEach((i) => { porId[String(i.id).trim()] = i; });
    return porId;
  }
  function aplicarPosicoes(itens) {
    const porId = casar(itens);
    let alteradas = 0;
    dados.frota.forEach((v) => {
      const trk = v.imei ? porId[String(v.imei).trim()] : null;
      const cel = v.imeiCelular ? porId[String(v.imeiCelular).trim()] : null;
      let usar = null, fonte = '';
      if (v.origem === O_TRK) { if (trk) { usar = trk; fonte = 'GPS Instalado'; } }
      else if (v.origem === O_CEL) { if (cel) { usar = cel; fonte = 'Celular Chefe'; } }
      else if (v.origem === O_HIB) {
        if (trk && Date.now() - trk.t < LIMITE_RASTREADOR_MS) { usar = trk; fonte = 'GPS Instalado'; }
        else if (cel) { usar = cel; fonte = 'Celular Chefe'; }
        else if (trk) { usar = trk; fonte = 'GPS Instalado'; }
      }
      if (!usar) return;
      if (v.lat !== usar.lat || v.lon !== usar.lon) alteradas++;
      v.lat = usar.lat; v.lon = usar.lon; v.fonteLoc = fonte; v.atualizadoEm = new Date(usar.t).toISOString();
      moverMarcador(v);
    });
    return alteradas;
  }
  function atualizarIndicador() {
    const el = $('indicadorGps');
    if (!el || !dados) return;
    const g = dados.config.gps;
    el.className = 'marca-sub';
    const vivos = Object.keys(gpsVivoMapa).filter((id) => {
      const st = statusGpsVivoViatura(id);
      return st && st.emDia;
    });
    if (vivos.length > 0) {
      const trkTxt = (g.ativo && estadoGps && estadoGps.ok) ? ' + Rastreador VTR' : '';
      el.textContent = 'GPS Ao Vivo: ' + vivos.length + ' viatura(s) transmitindo' + trkTxt;
      el.classList.add('conectado');
      return;
    }
    if (!g.ativo) {
      el.textContent = 'GPS Opcional: disponível' + (simulando ? ' · simulação ligada' : '');
      return;
    }
    if (!estadoGps) { el.textContent = 'GPS VTR: conectando...'; return; }
    if (estadoGps.ok) { el.textContent = 'GPS VTR: conectado · ' + estadoGps.n + ' posição(ões) · ' + fmtHora(estadoGps.hora.toISOString()); el.classList.add('conectado'); }
    else { el.textContent = 'GPS VTR: erro · ' + estadoGps.erro; el.classList.add('erro'); }
  }
  function pararGps() { clearInterval(timerGps); timerGps = null; }
  function iniciarGps() {
    pararGps();
    estadoGps = null;
    const g = dados.config.gps;
    if (!g.ativo || !g.url) { atualizarIndicador(); return; }
    const tick = async () => {
      try {
        const r = await buscarPosicoes(g);
        if (r.ok) {
          const n = aplicarPosicoes(r.itens);
          estadoGps = { ok: true, hora: new Date(), n };
          if (n) { renderMapa(); salvar(); }
        } else estadoGps = { ok: false, erro: r.erro };
      } catch (e) { estadoGps = { ok: false, erro: e.message }; }
      atualizarIndicador();
    };
    atualizarIndicador();
    tick();
    timerGps = setInterval(tick, Math.max(3, Number(g.intervalo) || 10) * 1000);
  }
  function lerFormGps() {
    return {
      ativo: dados.config.gps.ativo, modo: $('gModo').value, url: $('gUrl').value.trim(), auth: $('gAuth').value,
      token: $('gToken').value.trim(), usuario: $('gUsuario').value.trim(), senha: $('gSenha').value,
      intervalo: Math.max(3, Number($('gIntervalo').value) || 10)
    };
  }
  function abrirConfigGps() {
    if (!ehAdminMestre()) { avisarMestre(); return; }
    const g = dados.config.gps;
    abrirModal('Configurar GPS',
      '<label>Modo da API</label><select id="gModo"><option value="traccar"' + (g.modo === 'traccar' ? ' selected' : '') + '>Traccar (/api/positions + /api/devices)</option><option value="generico"' + (g.modo === 'generico' ? ' selected' : '') + '>API REST JSON genérica</option></select>' +
      '<label>URL do servidor/API (ex.: https://gps.suaprefeitura.gov.br:8082)</label><input type="text" id="gUrl" value="' + esc(g.url) + '">' +
      '<label>Autenticação</label><select id="gAuth"><option value="token"' + (g.auth === 'token' ? ' selected' : '') + '>Token (Bearer)</option><option value="basic"' + (g.auth === 'basic' ? ' selected' : '') + '>Usuário e senha (Basic Auth)</option><option value="nenhuma"' + (g.auth === 'nenhuma' ? ' selected' : '') + '>Nenhuma</option></select>' +
      '<label>Token</label><input type="text" id="gToken" value="' + esc(g.token) + '">' +
      '<div class="grade-2"><div><label>Usuário</label><input type="text" id="gUsuario" value="' + esc(g.usuario) + '"></div><div><label>Senha</label><input type="password" id="gSenha" value="' + esc(g.senha) + '"></div></div>' +
      '<label>Intervalo de atualização (segundos)</label><input type="number" id="gIntervalo" min="3" value="' + esc(g.intervalo) + '">' +
      '<p class="card-meta">O sistema cruza o uniqueId/IMEI recebido com o campo "ID / IMEI do Rastreador" (ou "ID do Celular do Chefe") de cada viatura. No modo Híbrido, o rastreador tem prioridade e o celular assume se o rastreador ficar 3 minutos sem sinal.</p>' +
      '<div id="gTeste" class="card-meta"></div>',
      [{ rotulo: 'Testar Conexão', fn: async () => {
        const alvo = $('gTeste');
        alvo.textContent = 'Testando...';
        const r = await buscarPosicoes(lerFormGps());
        if (!r.ok) { alvo.innerHTML = '<span class="motivo">Falha: ' + esc(r.erro) + '</span>'; return; }
        const porId = casar(r.itens);
        const casadas = dados.frota.filter((v) => (v.imei && porId[String(v.imei).trim()]) || (v.imeiCelular && porId[String(v.imeiCelular).trim()])).length;
        alvo.innerHTML = '<span style="color:var(--verde)">Conexão OK: ' + r.itens.length + ' posição(ões) recebida(s); ' + casadas + ' viatura(s) casada(s) por ID/IMEI.</span>';
      } },
      { rotulo: 'Desativar', fn: () => { dados.config.gps = Object.assign(lerFormGps(), { ativo: false }); salvar(); iniciarGps(); fecharModal(); toast('Integração GPS desativada.'); } },
      { rotulo: 'Salvar e Ativar', classe: 'btn-primario', fn: () => {
        const novo = lerFormGps();
        if (!novo.url) { toast('Informe a URL do servidor.', true); return; }
        dados.config.gps = Object.assign(novo, { ativo: true });
        log('Integração GPS configurada e ativada (' + novo.modo + ', intervalo ' + novo.intervalo + 's)');
        salvar(); iniciarGps(); fecharModal(); toast('Integração GPS ativada.');
      } }]);
  }

  // ================= Simulação =================
  function alternarSimulacao() {
    if (ehLeitura()) { avisarLeitura(); return; }
    simulando = !simulando;
    const b = $('btnSimular');
    b.textContent = 'Simular Movimento GPS: ' + (simulando ? 'ON' : 'OFF');
    b.classList.toggle('ligado', simulando);
    if (simulando) { timerSim = setInterval(passoSimulacao, 500); log('Simulação de movimento GPS ligada'); }
    else { clearInterval(timerSim); log('Simulação de movimento GPS desligada'); salvar(); renderOperacao(); }
    atualizarIndicador();
  }
  function passoSimulacao() {
    let moveu = false;
    dados.frota.forEach((v) => {
      if (v.status !== 'Em Operação') return;
      if (v.lat == null) return;
      let r = rumos[v.id] == null ? Math.random() * Math.PI * 2 : rumos[v.id];
      r += (Math.random() - 0.5) * 0.6;
      const nlat = v.lat + Math.sin(r) * 0.00004;
      const nlon = v.lon + Math.cos(r) * 0.00004;
      if (Math.abs(nlat - dados.config.lat) > 0.06 || Math.abs(nlon - dados.config.lon) > 0.06) { rumos[v.id] = r + Math.PI; return; }
      rumos[v.id] = r;
      v.lat = nlat; v.lon = nlon; v.fonteLoc = 'Simulação (teste)'; v.atualizadoEm = new Date().toISOString();
      moverMarcador(v);
      moveu = true;
    });
    if (moveu) { if (!mapa) return; salvar(); }
  }

  // ================= Operador de Serviço CCO (Assunção de Plantão + Livro de Escala) =================
  function formatarAutorCurto(a) {
    if (!a) return 'NÃO IDENTIFICADO';
    const nome = up(a.nomeCompleto || a.nome || a.login || 'NÃO IDENTIFICADO');
    const mat = a.matricula ? (' (MAT. ' + up(a.matricula) + ')') : '';
    const lg = a.login ? (' [' + up(a.login) + ']') : '';
    return nome + mat + lg;
  }

  function resolverAutorOcorrencia() {
    const a = resolverAutorAtualParaAuditoria();
    return {
      login: a.login,
      matricula: a.matricula,
      nome: a.nome,
      nomeCompleto: a.nomeCompleto,
      em: new Date().toISOString()
    };
  }

  function fmtMinutosRestantes(minTot) {
    const abs = Math.max(0, Math.round(Math.abs(minTot)));
    const h = Math.floor(abs / 60);
    const m = abs % 60;
    if (h > 0 && m > 0) return h + 'h ' + p2(m) + 'min';
    if (h > 0) return h + 'h';
    return m + ' min';
  }

  function infoTempoRestantePlantao(at) {
    if (!at || !at.previstoFimEm) return null;
    const fimMs = new Date(at.previstoFimEm).getTime();
    if (!isFinite(fimMs)) return null;
    const minRest = (fimMs - Date.now()) / 60000;
    const horaPrev = fmt(at.previstoFimEm).slice(0, 16);
    if (minRest <= 0) {
      return {
        minRest,
        nivel: 'vencido',
        horaPrev,
        textoCurto: 'Término previsto às ' + horaPrev + ' (ultrapassado há ' + fmtMinutosRestantes(minRest) + ' — encerrar plantão)',
        textoBanner: 'ATENÇÃO OPERADOR CCO: O horário previsto do seu plantão (' + horaPrev + ') já foi ultrapassado há ' + fmtMinutosRestantes(minRest) + '. Finalize o encerramento com sua foto e arquive o turno.'
      };
    }
    if (minRest <= 30) {
      return {
        minRest,
        nivel: 'aviso30',
        horaPrev,
        textoCurto: 'Término previsto às ' + horaPrev + ' (faltam ' + fmtMinutosRestantes(minRest) + ')',
        textoBanner: 'ATENÇÃO: Faltam ' + fmtMinutosRestantes(minRest) + ' para encerrar seu plantão CCO (previsto às ' + horaPrev + '). Prepare o encerramento com a foto final e o Resumo do Turno.'
      };
    }
    if (minRest <= 60) {
      return {
        minRest,
        nivel: 'aviso60',
        horaPrev,
        textoCurto: 'Término previsto às ' + horaPrev + ' (falta ' + fmtMinutosRestantes(minRest) + ')',
        textoBanner: 'AVISO DE PLANTÃO: Falta ' + fmtMinutosRestantes(minRest) + ' para encerrar seu plantão CCO (previsto às ' + horaPrev + '). Lembre-se de revisar as ocorrências antes de fechar o turno.'
      };
    }
    return {
      minRest,
      nivel: 'normal',
      horaPrev,
      textoCurto: 'Término previsto: ' + horaPrev + ' (faltam ' + fmtMinutosRestantes(minRest) + ')',
      textoBanner: ''
    };
  }

  function tocarSinalDiscretoPlantao(urgente) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      const tocarTom = (freq, inicio, dur) => {
        const osc = ctx.createOscillator();
        const ganho = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        ganho.gain.setValueAtTime(0.001, ctx.currentTime + inicio);
        ganho.gain.exponentialRampToValueAtTime(0.08, ctx.currentTime + inicio + 0.02);
        ganho.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + inicio + dur);
        osc.connect(ganho);
        ganho.connect(ctx.destination);
        osc.start(ctx.currentTime + inicio);
        osc.stop(ctx.currentTime + inicio + dur + 0.02);
      };
      tocarTom(740, 0, 0.16);
      if (urgente) tocarTom(880, 0.22, 0.2);
      setTimeout(() => { try { ctx.close(); } catch (e) { /* ignora */ } }, 900);
    } catch (e) { /* navegador sem audio liberado */ }
  }

  function verificarAlertaPlantao() {
    const banner = $('alertaPlantaoBanner');
    const txtEl = $('alertaPlantaoTexto');
    const btnEnc = $('btnAlertaEncerrarPlantao');
    if (!banner || !txtEl || !dados) return;

    const at = dados.plantao && dados.plantao.atual;
    const info = infoTempoRestantePlantao(at);
    if (!at || !info || info.nivel === 'normal') {
      banner.classList.add('oculto');
      return;
    }

    const eu = resolverAutorAtualParaAuditoria();
    const souOAtual = !!(eu.login && String(at.login || '').toLowerCase() === String(eu.login).toLowerCase());
    const souAdm = ehAdmin();

    // Mostra aviso para o proprio operador do plantao e para o Administrador
    if (!souOAtual && !souAdm) {
      banner.classList.add('oculto');
      return;
    }

    const marcoAtual = info.nivel;
    const mudouMarco = ultimoMarcoPlantao.id !== at.id || ultimoMarcoPlantao.marco !== marcoAtual;
    if (mudouMarco) {
      alertaPlantaoSilenciadoAte = 0;
      ultimoMarcoPlantao = { id: at.id, marco: marcoAtual };
      if (souOAtual) {
        toast(info.textoBanner, marcoAtual === 'vencido');
        tocarSinalDiscretoPlantao(marcoAtual !== 'aviso60');
      }
    }

    if (Date.now() < alertaPlantaoSilenciadoAte) {
      banner.classList.add('oculto');
      return;
    }

    const prefixoAdm = (!souOAtual && souAdm)
      ? '[ADMIN · Operador: ' + (at.nomeCompleto || at.nome || at.login) + '] '
      : '';
    txtEl.textContent = prefixoAdm + info.textoBanner;
    banner.className = 'alerta-plantao-banner ' + marcoAtual;
    if (btnEnc) btnEnc.classList.toggle('oculto', ehLeitura());
  }

  function renderIndicadorPlantao() {
    const el = $('indicadorPlantao');
    const btn = $('btnPlantao');
    if (!el || !dados) return;
    const at = dados.plantao && dados.plantao.atual;
    if (at) {
      const mat = at.matricula ? (' · Mat. ' + at.matricula) : '';
      const pl = at.plantao ? (' · ' + at.plantao) : '';
      const info = infoTempoRestantePlantao(at);
      const pausaAt = pausaAtivaDoPlantao(at);
      const fimTxt = info ? (' · Fim prev.: ' + info.horaPrev.slice(11, 16)) : '';
      const pausaTxt = pausaAt ? (' · EM PAUSA: ' + up(pausaAt.motivo) + ' desde ' + fmtHora(pausaAt.inicioEm).slice(0, 5)) : '';
      el.textContent = 'Operador de Serviço CCO: ' + (at.nomeCompleto || at.nome || at.login) + mat + pl + pausaTxt + ' (desde ' + fmt(at.assumidoEm).slice(0, 16) + fimTxt + ')';
      el.className = 'marca-sub ' + (info && info.nivel === 'vencido' ? 'plantao-alerta' : (pausaAt ? 'plantao-vazio' : 'plantao-ativo'));
      const txtPlt = info && (info.nivel === 'aviso30' || info.nivel === 'vencido') ? 'Plantão CCO (Encerrar)' : 'Plantão CCO (Ativo)';
      if (btn) {
        btn.textContent = txtPlt;
        btn.classList.add('ligado');
      }
      if ($('btnGavetaPlantao')) {
        $('btnGavetaPlantao').textContent = txtPlt;
        $('btnGavetaPlantao').classList.add('ligado');
      }
    } else {
      el.textContent = 'Operador de Serviço CCO: não assumido (clique em "Assumir Plantão")';
      el.className = 'marca-sub plantao-vazio';
      if (btn) {
        btn.textContent = 'Assumir Plantão';
        btn.classList.remove('ligado');
      }
      if ($('btnGavetaPlantao')) {
        $('btnGavetaPlantao').textContent = 'Assumir Plantão CCO';
        $('btnGavetaPlantao').classList.remove('ligado');
      }
    }
    verificarAlertaPlantao();
  }

  function plantoesNoIntervalo(iniMs, fimMs) {
    const hist = (dados.plantao && Array.isArray(dados.plantao.historico)) ? dados.plantao.historico : [];
    const lista = hist.filter((p) => {
      const pIni = new Date(p.assumidoEm || 0).getTime();
      const pFim = p.encerradoEm ? new Date(p.encerradoEm).getTime() : Date.now();
      return pIni <= fimMs && pFim >= iniMs;
    });
    if (lista.length) return lista.sort((a, b) => new Date(a.assumidoEm) - new Date(b.assumidoEm));
    return [];
  }

  function dataLocalParaInput(dt) {
    const d = dt instanceof Date ? dt : new Date(dt);
    return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()) + 'T' + p2(d.getHours()) + ':' + p2(d.getMinutes());
  }

  // ================= Pausas do Operador CCO & Confirmação Inteligente de Saída =================
  function pausaAtivaDoPlantao(plt) {
    if (!plt || !Array.isArray(plt.pausas)) return null;
    return plt.pausas.find((p) => p && !p.fimEm) || null;
  }

  function resumoPausasTexto(plt) {
    if (!plt || !Array.isArray(plt.pausas) || !plt.pausas.length) return '';
    return plt.pausas.map((p) => {
      const ini = fmtHora(p.inicioEm).slice(0, 5);
      if (p.fimEm) {
        const mins = Math.max(1, Math.round((new Date(p.fimEm).getTime() - new Date(p.inicioEm).getTime()) / 60000));
        return up(p.motivo) + ' (' + ini + '-' + fmtHora(p.fimEm).slice(0, 5) + ', ' + mins + ' MIN)';
      }
      return up(p.motivo) + ' (DESDE ' + ini + ', EM ANDAMENTO)';
    }).join('; ');
  }

  function fecharPausaAbertaNoPlantao(plt, agoraIso) {
    if (!plt || !Array.isArray(plt.pausas)) return false;
    let fechou = false;
    plt.pausas.forEach((p) => {
      if (p && !p.fimEm) {
        p.fimEm = agoraIso;
        fechou = true;
      }
    });
    return fechou;
  }

  function registrarInicioPausaDados(motivoTxt, obsTxt) {
    const at = dados.plantao && dados.plantao.atual;
    if (!at) return false;
    const agoraIso = new Date().toISOString();
    const motivoFinal = String(motivoTxt || 'Intervalo curto').trim();
    const novaPausa = {
      id: 'pau_' + Date.now().toString(36),
      motivo: motivoFinal,
      obs: String(obsTxt || '').trim(),
      inicioEm: agoraIso,
      fimEm: null
    };
    at.pausas = Array.isArray(at.pausas) ? at.pausas : [];
    fecharPausaAbertaNoPlantao(at, agoraIso);
    at.pausas.push(novaPausa);
    const itemHist = dados.plantao.historico.find((x) => x.id === at.id);
    if (itemHist) {
      itemHist.pausas = JSON.parse(JSON.stringify(at.pausas));
    }
    log('PAUSA DO OPERADOR CCO: ' + formatarAutorCurto(at) + ' iniciou pausa (' + motivoFinal + ')' + (novaPausa.obs ? ' | ' + novaPausa.obs : '') + ' — escala continua ativa.');
    return true;
  }

  async function retornarDaPausaCCO(reabrirModalPlantao) {
    if (ehLeitura()) { avisarLeitura(); return; }
    const at = dados.plantao && dados.plantao.atual;
    if (!at) return;
    const aberta = pausaAtivaDoPlantao(at);
    if (!aberta) { toast('Não há pausa ativa no momento.'); return; }
    const agoraIso = new Date().toISOString();
    const mins = Math.max(1, Math.round((new Date(agoraIso).getTime() - new Date(aberta.inicioEm).getTime()) / 60000));
    fecharPausaAbertaNoPlantao(at, agoraIso);
    const itemHist = dados.plantao.historico.find((x) => x.id === at.id);
    if (itemHist) itemHist.pausas = JSON.parse(JSON.stringify(at.pausas));
    log('RETORNO DE PAUSA CCO: ' + formatarAutorCurto(at) + ' retornou de "' + aberta.motivo + '" (duração: ' + mins + ' min).');
    await salvarAgora();
    renderTudo();
    if (reabrirModalPlantao) abrirPlantaoCCO('atual');
    toast('Retorno registrado (' + aberta.motivo + ' · ' + mins + ' min). Operador de volta à base!');
  }

  function abrirModalPausaCCO(voltarParaPlantao) {
    if (ehLeitura()) { avisarLeitura(); return; }
    const at = dados.plantao && dados.plantao.atual;
    if (!at) { toast('Assuma o Plantão CCO primeiro para registrar uma pausa.', true); return; }
    const aberta = pausaAtivaDoPlantao(at);
    if (aberta) {
      retornarDaPausaCCO(voltarParaPlantao);
      return;
    }

    const corpo =
      '<p>Registrar uma pausa temporária para <b>' + esc(up(at.nomeCompleto || at.nome || at.login)) + '</b>:</p>' +
      '<div class="bib-det-meta">' +
        '<div>Sua escala de <b>' + esc(up(at.plantao || 'PLANTÃO CCO')) + '</b> continua ativa e vinculada a você normalmente durante a pausa. O Comando e demais usuários verão o aviso <b>EM PAUSA</b> até você retornar.</div>' +
      '</div>' +
      '<label for="pauMotivo">Motivo da pausa</label>' +
      '<select id="pauMotivo">' +
        '<option value="Almoço / Refeição">Almoço / Refeição</option>' +
        '<option value="Banheiro / Necessidades">Banheiro / Necessidades</option>' +
        '<option value="Intervalo curto / Café">Intervalo curto / Café</option>' +
        '<option value="Apoio operacional na base">Apoio operacional na base</option>' +
        '<option value="Outro motivo">Outro motivo</option>' +
      '</select>' +
      '<label for="pauObs">Observação (opcional)</label>' +
      '<input type="text" id="pauObs" placeholder="Ex.: Retorno em 20 minutos; rádio na escuta">' +
      '<label class="login-check" style="margin-top:8px">' +
        '<input type="checkbox" id="pauSairTela"> ' +
        'Também sair temporariamente da conta neste aparelho (trava a tela enquanto estiver fora)' +
      '</label>';

    abrirModal('Registrar Pausa do Operador CCO', corpo, [
      { rotulo: 'Cancelar', fn: () => { if (voltarParaPlantao) abrirPlantaoCCO('atual'); else fecharModal(); } },
      {
        rotulo: 'Confirmar Pausa',
        classe: 'btn-primario',
        fn: async () => {
          const mot = $('pauMotivo') ? $('pauMotivo').value : 'Intervalo curto';
          const obs = $('pauObs') ? $('pauObs').value.trim() : '';
          const sairJunto = !!($('pauSairTela') && $('pauSairTela').checked);
          registrarInicioPausaDados(mot, obs);
          await salvarAgora();
          renderTudo();
          if (sairJunto) {
            log('SAÍDA TEMPORÁRIA DE SESSÃO (EM PAUSA): ' + formatarAutorCurto(at) + ' travou a sessão durante pausa (' + mot + '). Plantão continua ativo.');
            await salvarAgora();
            if (window.ccoAuth) window.ccoAuth.sair();
            return;
          }
          if (voltarParaPlantao) abrirPlantaoCCO('atual');
          else fecharModal();
          toast('Pausa registrada (' + mot + '). Clique em "Retornar" quando voltar.');
        }
      }
    ]);
  }

  function abrirConfirmacaoSaidaConta() {
    const u = (window.ccoAuth && window.ccoAuth.usuarioAtual)
      ? window.ccoAuth.usuarioAtual()
      : { login: '', nome: '', nomeCompleto: '' };
    const at = dados && dados.plantao && dados.plantao.atual;
    const souOperadorAtivo = !!(at && u.login && String(at.login || '').trim().toLowerCase() === String(u.login || '').trim().toLowerCase());
    const pausaAt = souOperadorAtivo ? pausaAtivaDoPlantao(at) : null;

    if (!souOperadorAtivo) {
      abrirModal(
        'Sair da Conta',
        '<p>Você quer sair da sua conta <b>' + esc(u.nomeCompleto || u.nome || u.login) + '</b>' + (u.login ? ' (' + esc(u.login) + ')' : '') + ' neste aparelho?</p>' +
        '<p class="card-meta">Todos os dados já sincronizados permanecem salvos na nuvem. Você poderá entrar novamente a qualquer momento.</p>',
        [
          { rotulo: 'Não', fn: fecharModal },
          {
            rotulo: 'Sim, sair da conta',
            classe: 'btn-perigo',
            fn: async () => {
              fecharModal();
              if (!ehLeitura()) await salvarAgora();
              if (window.ccoAuth) window.ccoAuth.sair();
            }
          }
        ]
      );
      return;
    }

    const corpo =
      '<p>Você quer sair da sua conta <b>' + esc(up(at.nomeCompleto || at.nome || at.login)) + '</b> agora?</p>' +
      '<div class="aviso-saida-operador">' +
        '<b>ATENÇÃO — VOCÊ ESTÁ COMO OPERADOR DE SERVIÇO CCO ATIVO</b>' +
        '<div>Sair da conta é <b>temporário</b> e <b>NÃO encerra o seu plantão</b> (' + esc(up(at.plantao || 'PLANTÃO CCO')) + '). Sua escala, os avisos de término e sua responsabilidade continuam vinculados a você na nuvem até o encerramento oficial com foto final.</div>' +
      '</div>' +
      (pausaAt
        ? '<p class="card-meta" style="margin-top:8px">Você já está com a pausa <b>' + esc(pausaAt.motivo) + '</b> ativa desde ' + esc(fmtHora(pausaAt.inicioEm).slice(0, 5)) + '. Ela permanecerá registrada enquanto você estiver fora.</p>'
        : '<div class="usr-secao" style="margin-top:10px">' +
            '<label class="login-check" style="margin:0">' +
              '<input type="checkbox" id="chkSaidaPausa"> ' +
              'Registrar uma pausa temporária (ex.: almoço, banheiro ou intervalo) antes de sair da tela' +
            '</label>' +
            '<div id="boxMotivoSaidaPausa" class="oculto" style="margin-top:8px">' +
              '<label for="selMotivoSaidaPausa">Motivo da pausa</label>' +
              '<select id="selMotivoSaidaPausa">' +
                '<option value="Almoço / Refeição">Almoço / Refeição</option>' +
                '<option value="Banheiro / Necessidades">Banheiro / Necessidades</option>' +
                '<option value="Intervalo curto / Café">Intervalo curto / Café</option>' +
                '<option value="Apoio operacional na base">Apoio operacional na base</option>' +
              '</select>' +
            '</div>' +
          '</div>');

    abrirModal('Sair da Conta — Plantão CCO Ativo', corpo, [
      { rotulo: 'Não', fn: fecharModal },
      {
        rotulo: 'Encerrar Plantão (Foto Final)',
        classe: 'btn-primario',
        fn: () => abrirEncerrarPlantaoCCO()
      },
      {
        rotulo: 'Sim, sair temporariamente',
        classe: 'btn-perigo',
        fn: async () => {
          const marcarPausa = !!($('chkSaidaPausa') && $('chkSaidaPausa').checked);
          if (marcarPausa) {
            const mot = $('selMotivoSaidaPausa') ? $('selMotivoSaidaPausa').value : 'Intervalo curto';
            registrarInicioPausaDados(mot, 'Sessão bloqueada temporariamente');
          }
          log('SAÍDA TEMPORÁRIA DE SESSÃO: ' + formatarAutorCurto(at) + ' saiu da conta neste aparelho mantendo o Plantão CCO ativo e vinculado.');
          await salvarAgora();
          if (window.ccoAuth) window.ccoAuth.sair();
        }
      }
    ]);

    if ($('chkSaidaPausa') && $('boxMotivoSaidaPausa')) {
      $('chkSaidaPausa').addEventListener('change', () => {
        $('boxMotivoSaidaPausa').classList.toggle('oculto', !$('chkSaidaPausa').checked);
      });
    }
  }

  function abrirEncerrarPlantaoCCO() {
    if (ehLeitura()) { avisarLeitura(); return; }
    const at = dados.plantao && dados.plantao.atual;
    if (!at) { toast('Não há nenhum plantão ativo para encerrar.', true); return; }

    const eu = resolverAutorAtualParaAuditoria();
    const mesmoOp = String(at.login || '').trim().toLowerCase() === String(eu.login || '').trim().toLowerCase();
    const ftIni = (window.ccoAuth && window.ccoAuth.fotoPlantao ? window.ccoAuth.fotoPlantao(at.id, 'ini') : '') || resolverFotoAuditoriaAoVivo(at);
    const ftIniHtml = ftIni
      ? '<img class="aud-foto clicavel" id="encFotoIniImg" src="' + esc(ftIni) + '" alt="" title="Foto tirada no início do plantão">'
      : '<div class="aud-foto sem-foto">' + esc(iniciais({ nomeCompleto: at.nomeCompleto || at.nome || at.login })) + '</div>';

    const corpo =
      '<div class="plt-card-atual">' +
        ftIniHtml +
        '<div class="aud-autor-info">' +
          '<div class="aud-autor-nome">' + esc(up(at.nomeCompleto || at.nome || at.login)) + ' <span class="badge st-operacao">ABRIU O PLANTÃO</span></div>' +
          '<div class="aud-linha"><b>Plantão:</b> ' + esc(up(at.plantao || 'PLANTÃO CCO')) + ' · <b>Início:</b> ' + esc(fmt(at.assumidoEm)) + '</div>' +
          (at.previstoFimEm ? '<div class="aud-linha"><b>Previsão de término:</b> ' + esc(fmt(at.previstoFimEm)) + '</div>' : '') +
          '<div class="aud-linha"><b>Protocolo de início:</b> <code>' + esc(at.protocolo || '-') + '</code></div>' +
        '</div>' +
      '</div>' +

      (!mesmoOp
        ? '<div class="aud-motivo" style="margin:8px 0;padding:7px 9px;border:1px solid var(--amarelo);border-radius:6px;background:var(--bg)">' +
            '<b>Atenção:</b> Você está logado como <b>' + esc(up(eu.nomeCompleto)) + ' (' + esc(eu.login) + ')</b>, diferente do operador que abriu o plantão. O sistema registrará essa diferença no Livro de Assunções para o Administrador.' +
          '</div>'
        : '') +

      '<div class="usr-secao" style="margin-top:10px">' +
        '<h3>Comprovação de Encerramento do Plantão (Foto Final + Senha)</h3>' +
        '<p class="card-meta">Tire uma nova foto agora para comprovar que é o mesmo operador encerrando o turno e confirme sua senha pessoal.</p>' +
        '<div class="cad-foto-area">' +
          '<div id="encFotoFimBox" class="cad-foto-box" title="Clique para ampliar"><div class="cad-foto-vazio">Foto final<br>obrigatória</div></div>' +
          '<div class="cad-foto-acoes">' +
            '<button type="button" class="btn btn-mini btn-primario" id="btnEncCamera">Tirar foto de encerramento (Câmera)</button>' +
            '<input type="file" id="encFotoCam" accept="image/*" capture="user" class="oculto-input">' +
            '<label class="btn btn-mini" for="encFotoArq">Anexar foto (se PC sem câmera)</label>' +
            '<input type="file" id="encFotoArq" accept="image/*" class="oculto-input">' +
            '<button type="button" class="btn btn-mini oculto" id="btnEncRmFoto">Remover foto</button>' +
          '</div>' +
        '</div>' +
        '<div id="encFotoStatus" class="cad-foto-dica">Tire a foto de encerramento pela câmera agora.</div>' +
        '<label for="encSenhaConf">Confirme sua senha pessoal (obrigatório)</label>' +
        '<input type="password" id="encSenhaConf" placeholder="Digite sua própria senha de acesso">' +
        '<label for="encObsFim">Observações finais / Passagem de serviço (opcional)</label>' +
        '<textarea id="encObsFim" rows="2" placeholder="Ex.: Serviço encerrado sem alteração; todas as ocorrências lançadas."></textarea>' +
        '<label class="login-check" style="margin-top:8px">' +
          '<input type="checkbox" id="chkEncArquivarBib" checked> ' +
          'Arquivar automaticamente o Resumo Oficial deste Turno na Biblioteca de Turnos' +
        '</label>' +
        '<label class="login-check">' +
          '<input type="checkbox" id="chkEncLimparRelatos" checked> ' +
          'Limpar os "Relatos do Chefe" temporários das viaturas para o próximo turno' +
        '</label>' +
        '<div id="encErro" class="motivo" style="margin-top:6px"></div>' +
      '</div>';

    abrirModal('Encerrar Plantão CCO — Comprovação Final', corpo, [
      { rotulo: 'Voltar', fn: () => abrirPlantaoCCO('atual') },
      {
        rotulo: 'Confirmar Encerramento do Plantão',
        classe: 'btn-perigo',
        fn: async () => {
          const err = $('encErro');
          const senha = $('encSenhaConf').value || '';
          const obsFim = $('encObsFim').value.trim();
          const arquivarBib = !!($('chkEncArquivarBib') && $('chkEncArquivarBib').checked);
          const limparRel = !!($('chkEncLimparRelatos') && $('chkEncLimparRelatos').checked);

          if (!fotoFim) {
            err.textContent = 'A foto de encerramento é obrigatória para comprovar quem está finalizando o plantão.';
            return;
          }
          if (!senha) {
            err.textContent = 'Confirme sua senha pessoal para encerrar o plantão.';
            return;
          }
          if (window.ccoAuth && window.ccoAuth.verificarSenhaAtual && !window.ccoAuth.verificarSenhaAtual(senha)) {
            err.textContent = 'Senha incorreta. Digite a senha da sua conta logada.';
            $('encSenhaConf').select();
            return;
          }

          const agoraIso = new Date().toISOString();
          const autorFim = resolverAutorAtualParaAuditoria();
          const mesmo = String(at.login || '').trim().toLowerCase() === String(autorFim.login || '').trim().toLowerCase();
          const rawProtoFim = [at.id, 'FIM', autorFim.login, autorFim.matricula, autorFim.nomeCompleto, agoraIso].join('|');
          const protocoloFim = (window.ccoAuth && window.ccoAuth.gerarProtocolo)
            ? window.ccoAuth.gerarProtocolo(rawProtoFim)
            : ('CCO-F' + Date.now().toString(36).toUpperCase());

          if (window.ccoAuth && window.ccoAuth.salvarFotoPlantao) {
            try { await window.ccoAuth.salvarFotoPlantao(at.id, fotoFim, 'fim'); } catch (e) { /* segue */ }
          }

          const dadosEncerramento = {
            login: autorFim.login,
            matricula: autorFim.matricula,
            nome: autorFim.nome,
            nomeCompleto: autorFim.nomeCompleto,
            em: agoraIso,
            obs: obsFim,
            protocoloFim: protocoloFim,
            temFotoFim: true,
            origemFotoFim: origemFotoFim || 'camera',
            mesmoOperador: mesmo,
            modo: 'encerramento_formal'
          };

          fecharPausaAbertaNoPlantao(at, agoraIso);

          // Atualiza registro no historico do Livro de Assuncoes
          const itemHist = dados.plantao.historico.find((x) => x.id === at.id);
          if (itemHist) {
            itemHist.encerradoEm = agoraIso;
            itemHist.encerradoPor = dadosEncerramento;
            itemHist.pausas = Array.isArray(at.pausas) ? JSON.parse(JSON.stringify(at.pausas)) : (itemHist.pausas || []);
          } else {
            const copia = JSON.parse(JSON.stringify(at));
            copia.encerradoEm = agoraIso;
            copia.encerradoPor = dadosEncerramento;
            dados.plantao.historico.unshift(copia);
          }

          // Opcional: ja congela e arquiva o Resumo Oficial do Turno na Biblioteca de Turnos
          if (arquivarBib) {
            const cfgTurno = {
              ini: dataLocalParaInput(at.assumidoEm),
              fim: dataLocalParaInput(agoraIso),
              dataTurno: dataLocalParaInput(at.assumidoEm).slice(0, 10),
              plantao: at.plantao || 'PLANTÃO CCO',
              operador: formatarAutorCurto(at),
              obs: obsFim
            };
            const snap = coletarDadosResumo(cfgTurno);
            const dtLimpa = cfgTurno.dataTurno.replace(/[^0-9-]/g, '');
            const plLimpo = String(at.plantao || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
            const regTurno = {
              id: 'trn_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6),
              encerradoEm: agoraIso,
              dataTurno: cfgTurno.dataTurno,
              periodoIni: snap.periodoIni,
              periodoFim: snap.periodoFim,
              plantao: snap.plantao,
              operador: snap.operador,
              obs: snap.obs,
              nomeArquivo: 'Resumo-Turno-GCM-' + dtLimpa + (plLimpo ? '-' + plLimpo : '') + '.pdf',
              resumoNumeros: {
                totalFrota: snap.totalFrota,
                emOperacao: snap.op.length,
                disponiveis: snap.disp.length,
                manutencao: snap.man.length,
                baixadas: snap.bx.length,
                efetivoEmpenhado: snap.efetivoEmpenhado,
                totalOcorrencias: snap.ocs.length
              },
              texto: textoResumo(cfgTurno),
              htmlDoc: htmlDocumentoResumo(cfgTurno)
            };
            dados.turnos = Array.isArray(dados.turnos) ? dados.turnos : [];
            dados.turnos.unshift(regTurno);
          }

          if (limparRel) dados.frota.forEach((v) => { v.relato = RELATO_VAZIO(); });
          dados.plantao.atual = null;
          alertaPlantaoSilenciadoAte = 0;

          log('ENCERRAMENTO DE PLANTÃO CCO: ' + formatarAutorCurto(autorFim) +
            ' encerrou plantão de ' + formatarAutorCurto(at) +
            ' (' + (mesmo ? 'MESMO OPERADOR' : 'OPERADOR DIFERENTE') + ') | Prot. Fim: ' + protocoloFim +
            (arquivarBib ? ' | Arquivado na Biblioteca de Turnos' : ''));

          await salvarAgora();
          // Ao encerrar o plantão, quem tem perfil base Visualizador retorna automaticamente ao modo Visualizador
          sincronizarStatusOperadorPlantao();
          renderTudo();
          abrirPlantaoCCO('livro');
          toast('Plantão encerrado com foto final e protocolo ' + protocoloFim + (arquivarBib ? ' (salvo na Biblioteca de Turnos)!' : '!'));
        }
      }
    ]);

    let fotoFim = '';
    let origemFotoFim = 'camera';
    const atualizarPrevFim = () => {
      const box = $('encFotoFimBox');
      const st = $('encFotoStatus');
      const btnRm = $('btnEncRmFoto');
      if (!box) return;
      if (fotoFim) {
        box.innerHTML = '<img class="cad-foto-img" src="' + esc(fotoFim) + '" alt="Foto final">';
        if (st) {
          st.textContent = 'Foto final carregada (' + (origemFotoFim === 'camera' ? 'Câmera ao vivo' : 'Galeria') + ').';
          st.className = 'cad-foto-dica ok';
        }
        if (btnRm) btnRm.classList.remove('oculto');
      } else {
        box.innerHTML = '<div class="cad-foto-vazio">Foto final<br>obrigatória</div>';
        if (st) {
          st.textContent = 'Tire a foto de encerramento pela câmera agora.';
          st.className = 'cad-foto-dica';
        }
        if (btnRm) btnRm.classList.add('oculto');
      }
    };
    atualizarPrevFim();

    if ($('encFotoIniImg') && ftIni && window.ccoAuth && window.ccoAuth.abrirZoomFoto) {
      $('encFotoIniImg').addEventListener('click', () => {
        window.ccoAuth.abrirZoomFoto(ftIni, 'Foto de Início — ' + (at.nomeCompleto || at.nome), 'Assumiu em: ' + fmt(at.assumidoEm) + ' | Prot.: ' + (at.protocolo || '-'));
      });
    }
    $('encFotoFimBox').addEventListener('click', () => {
      if (fotoFim && window.ccoAuth && window.ccoAuth.abrirZoomFoto) {
        window.ccoAuth.abrirZoomFoto(fotoFim, 'Prévia da Foto de Encerramento', 'Operador encerrando: ' + (eu.nomeCompleto || eu.nome));
      }
    });
    $('btnEncCamera').addEventListener('click', async () => {
      if (!window.ccoAuth || !window.ccoAuth.capturarFotoCamera) return;
      const cap = await window.ccoAuth.capturarFotoCamera($('encFotoCam'));
      if (cap) { fotoFim = cap; origemFotoFim = 'camera'; atualizarPrevFim(); }
    });
    $('encFotoArq').addEventListener('change', async (ev) => {
      const arq = ev.target.files && ev.target.files[0];
      if (!arq) return;
      try { fotoFim = await redimensionarFoto(arq); origemFotoFim = 'galeria'; atualizarPrevFim(); }
      catch (e) { toast(e.message, true); ev.target.value = ''; }
    });
    $('btnEncRmFoto').addEventListener('click', () => {
      fotoFim = '';
      $('encFotoArq').value = '';
      if ($('encFotoCam')) $('encFotoCam').value = '';
      atualizarPrevFim();
    });
  }

  function abrirPlantaoCCO(abaInicial) {
    const modo = abaInicial === 'livro' ? 'livro' : 'atual';
    const at = dados.plantao && dados.plantao.atual;
    const hist = (dados.plantao && Array.isArray(dados.plantao.historico)) ? dados.plantao.historico : [];
    const eu = resolverAutorAtualParaAuditoria();
    const permAssumir = podeAssumirPlantaoCCO();
    const souOAtual = !!(at && eu.login && String(at.login || '').toLowerCase() === String(eu.login || '').toLowerCase());
    const restInfo = infoTempoRestantePlantao(at);

    const fotoAtualHtml = () => {
      if (!at) return '';
      const ftCam = (window.ccoAuth && window.ccoAuth.fotoPlantao) ? window.ccoAuth.fotoPlantao(at.id, 'ini') : '';
      const ft = ftCam || resolverFotoAuditoriaAoVivo(at);
      if (ft) return '<img class="aud-foto clicavel" id="pltFotoAtualImg" src="' + esc(ft) + '" alt="" title="Clique para ampliar">';
      return '<div class="aud-foto sem-foto">' + esc(iniciais({ nomeCompleto: at.nomeCompleto || at.nome || at.login })) + '</div>';
    };

    const cardAtualHtml = at
      ? '<div class="plt-card-atual">' +
          fotoAtualHtml() +
          '<div class="aud-autor-info">' +
            '<div class="aud-autor-nome">' + esc(up(at.nomeCompleto || at.nome || at.login)) + ' <span class="badge st-operacao">EM SERVIÇO NA BASE</span></div>' +
            '<div class="aud-linha"><b>Nome de Guerra:</b> ' + esc(up(at.nome || '-')) + ' · <b>Matrícula:</b> ' + esc(at.matricula || 'Não vinculada') + ' · <b>Login:</b> ' + esc(at.login || '-') + '</div>' +
            '<div class="aud-linha"><b>Plantão / Escala:</b> ' + esc(up(at.plantao || 'NÃO INFORMADO')) + (at.duracaoHoras ? ' (' + at.duracaoHoras + 'h)' : '') + '</div>' +
            '<div class="aud-linha"><b>Início:</b> ' + esc(fmt(at.assumidoEm)) + ' · <b>Protocolo Início:</b> <code>' + esc(at.protocolo || '-') + '</code></div>' +
            (restInfo ? '<div class="aud-linha coc-tempo ' + restInfo.nivel + '"><b>' + esc(restInfo.textoCurto) + '</b></div>' : '') +
            (at.obs ? '<div class="aud-linha"><b>Observação:</b> ' + esc(at.obs) + '</div>' : '') +
            '<div class="aud-linha"><b>Comprovação de início:</b> Senha validada' + (at.temFotoComprovacao ? ' + Foto de início (' + (at.origemFotoInicio === 'galeria' ? 'Galeria' : 'Câmera ao vivo') + ')' : '') + '</div>' +
            (pausaAtivaDoPlantao(at)
              ? '<div class="aud-linha coc-pausa-txt"><b>EM PAUSA TEMPORÁRIA:</b> ' + esc(pausaAtivaDoPlantao(at).motivo) + ' (desde ' + esc(fmtHora(pausaAtivaDoPlantao(at).inicioEm).slice(0, 5)) + ')</div>'
              : '') +
            ((souOAtual || ehAdmin())
              ? '<div class="card-acoes" style="margin-top:8px">' +
                  (pausaAtivaDoPlantao(at)
                    ? '<button type="button" class="btn btn-mini btn-primario" id="btnPausaPosto">Retornar da Pausa</button>'
                    : '<button type="button" class="btn btn-mini btn-pausa" id="btnPausaPosto">Registrar Pausa (Almoço / Banheiro)</button>') +
                  '<button type="button" class="btn btn-mini btn-perigo" id="btnEncerrarPosto">Encerrar Plantão (Foto Final + Senha)</button>' +
                '</div>'
              : '') +
          '</div>' +
        '</div>'
      : '<div class="vazio" style="padding:12px">Nenhum Operador assumiu formalmente o Plantão CCO neste momento.</div>';

    const prev12h = dataLocalParaInput(new Date(Date.now() + 12 * 3600000));
    const formAssumirHtml = !permAssumir.ok
      ? '<div class="usr-secao" style="margin-top:10px"><h3>Assumir Posto de Operador CCO</h3><p class="card-meta">' + esc(permAssumir.motivo) + '</p></div>'
      : '<div class="usr-secao" style="margin-top:10px">' +
          '<h3>' + (at ? 'Assumir / Trocar Posto de Operador CCO' : 'Assumir Posto de Operador de Serviço CCO') + '</h3>' +
          '<p class="card-meta">Integrante logado: <b>' + esc(up(eu.nomeCompleto)) + '</b>' + (eu.matricula ? ' · Mat. <b>' + esc(eu.matricula) + '</b>' : '') + ' · Login: <b>' + esc(eu.login) + '</b>.' +
          (permAssumir.elevacaoPlantao ? ' <b>Ao confirmar a assunção, seu perfil de Visualizador será transformado automaticamente em Operador CCO em Serviço</b> durante o turno (com acesso operacional, alertas de perímetro e relatórios do turno), retornando a Visualizador ao encerrar o plantão.' : ' Tire a foto de início e escolha a duração prevista para receber os avisos de 1 hora e 30 minutos antes do encerramento.') + '</p>' +
          '<div class="cad-foto-area">' +
            '<div id="pltFotoPrev" class="cad-foto-box" title="Clique para ampliar"><div class="cad-foto-vazio">Foto início<br>obrigatória</div></div>' +
            '<div class="cad-foto-acoes">' +
              '<button type="button" class="btn btn-mini btn-primario" id="btnPltCamera">Tirar foto de início (Câmera)</button>' +
              '<input type="file" id="pltFotoCam" accept="image/*" capture="user" class="oculto-input">' +
              '<label class="btn btn-mini" for="pltFotoArq">Anexar foto (se PC sem câmera)</label>' +
              '<input type="file" id="pltFotoArq" accept="image/*" class="oculto-input">' +
              '<button type="button" class="btn btn-mini oculto" id="btnPltRmFoto">Remover foto</button>' +
            '</div>' +
          '</div>' +
          '<div id="pltFotoStatus" class="cad-foto-dica">Tire a foto de início pela câmera agora para comprovar a assunção.</div>' +
          '<div class="grade-2">' +
            '<div><label for="pltEscala">Plantão / Escala do dia</label><input type="text" id="pltEscala" value="' + esc(at && at.plantao ? at.plantao : '') + '" placeholder="EX.: PLANTÃO ALFA · 12X36 DIURNO"></div>' +
            '<div><label for="pltDuracao">Duração prevista (para avisos de 1h e 30min)</label>' +
              '<select id="pltDuracao">' +
                '<option value="12" selected>12 horas (avisa faltando 1h e 30min)</option>' +
                '<option value="24">24 horas (avisa faltando 1h e 30min)</option>' +
                '<option value="8">8 horas (avisa faltando 1h e 30min)</option>' +
                '<option value="6">6 horas (avisa faltando 1h e 30min)</option>' +
                '<option value="custom">Horário de término personalizado</option>' +
              '</select></div>' +
          '</div>' +
          '<div class="grade-2">' +
            '<div><label for="pltFimPrev">Previsão de encerramento do plantão</label><input type="datetime-local" id="pltFimPrev" value="' + esc(prev12h) + '"></div>' +
            '<div><label for="pltSenhaConf">Confirme sua senha pessoal (obrigatório)</label><input type="password" id="pltSenhaConf" placeholder="Digite sua própria senha de acesso"></div>' +
          '</div>' +
          '<label for="pltObs">Observação na Assunção / Recebimento do Posto (opcional)</label>' +
          '<input type="text" id="pltObs" placeholder="Ex.: Recebi a base, rádios e sistema CCO sem alteração">' +
          '<div id="pltErro" class="motivo" style="margin-top:6px"></div>' +
          '<div class="linha-botoes" style="margin-top:10px">' +
            '<button type="button" class="btn btn-primario" id="btnConfirmarAssuncao">' + (at ? 'Assumir / Trocar Operador Agora' : 'Assumir Plantão CCO Agora') + '</button>' +
          '</div>' +
        '</div>';

    const corpo =
      '<div class="res-nav-principal">' +
        '<button type="button" class="res-nav-btn' + (modo === 'atual' ? ' ativo' : '') + '" id="pltNavAtual">Operador em Serviço</button>' +
        '<button type="button" class="res-nav-btn' + (modo === 'livro' ? ' ativo' : '') + '" id="pltNavLivro">Livro de Assunções (' + hist.length + ')</button>' +
      '</div>' +
      '<div id="pltSecaoAtual"' + (modo !== 'atual' ? ' class="oculto"' : '') + '>' +
        cardAtualHtml +
        formAssumirHtml +
      '</div>' +
      '<div id="pltSecaoLivro"' + (modo !== 'livro' ? ' class="oculto"' : '') + '>' +
        '<div class="bib-filtros">' +
          '<input type="search" id="pltBusca" placeholder="Buscar por nome, matrícula, login, plantão ou protocolo...">' +
          '<input type="date" id="pltData" title="Filtrar por data da assunção">' +
          '<button type="button" class="btn btn-mini" id="pltLimparBusca">Todas as datas</button>' +
        '</div>' +
        '<div id="pltListaLivro" class="bib-lista"></div>' +
      '</div>';

    abrirModal('Plantão CCO — Operador de Serviço Responsável', corpo, [{ rotulo: 'Fechar', fn: fecharModal }]);

    let fotoComprovacao = '';
    let origemFotoInicio = 'camera';
    const atualizarPrevPlt = () => {
      const box = $('pltFotoPrev');
      const st = $('pltFotoStatus');
      const btnRm = $('btnPltRmFoto');
      if (!box) return;
      if (fotoComprovacao) {
        box.innerHTML = '<img class="cad-foto-img" src="' + esc(fotoComprovacao) + '" alt="Foto início">';
        if (st) {
          st.textContent = 'Foto de início carregada (' + (origemFotoInicio === 'camera' ? 'Câmera ao vivo' : 'Galeria') + ').';
          st.className = 'cad-foto-dica ok';
        }
        if (btnRm) btnRm.classList.remove('oculto');
      } else {
        box.innerHTML = '<div class="cad-foto-vazio">Foto início<br>obrigatória</div>';
        if (st) {
          st.textContent = 'Tire a foto de início pela câmera agora para comprovar a assunção.';
          st.className = 'cad-foto-dica';
        }
        if (btnRm) btnRm.classList.add('oculto');
      }
    };
    atualizarPrevPlt();

    if ($('pltDuracao') && $('pltFimPrev')) {
      $('pltDuracao').addEventListener('change', () => {
        const v = $('pltDuracao').value;
        if (v !== 'custom') {
          const hrs = Number(v) || 12;
          $('pltFimPrev').value = dataLocalParaInput(new Date(Date.now() + hrs * 3600000));
        }
      });
      $('pltFimPrev').addEventListener('change', () => {
        $('pltDuracao').value = 'custom';
      });
    }

    if ($('pltFotoAtualImg') && at) {
      $('pltFotoAtualImg').addEventListener('click', () => {
        const ftCam = (window.ccoAuth && window.ccoAuth.fotoPlantao) ? window.ccoAuth.fotoPlantao(at.id, 'ini') : '';
        const ft = ftCam || resolverFotoAuditoriaAoVivo(at);
        if (ft && window.ccoAuth && window.ccoAuth.abrirZoomFoto) {
          window.ccoAuth.abrirZoomFoto(ft, 'Foto de Início — ' + (at.nomeCompleto || at.nome), 'Operador de Serviço CCO | Protocolo: ' + (at.protocolo || '-') + ' | Assumido em: ' + fmt(at.assumidoEm));
        }
      });
    }

    if ($('pltFotoPrev')) {
      $('pltFotoPrev').addEventListener('click', () => {
        if (fotoComprovacao && window.ccoAuth && window.ccoAuth.abrirZoomFoto) {
          window.ccoAuth.abrirZoomFoto(fotoComprovacao, 'Prévia da Foto de Início', 'Operador: ' + (eu.nomeCompleto || eu.nome));
        }
      });
    }

    if ($('btnPltCamera')) {
      $('btnPltCamera').addEventListener('click', async () => {
        if (!window.ccoAuth || !window.ccoAuth.capturarFotoCamera) return;
        const cap = await window.ccoAuth.capturarFotoCamera($('pltFotoCam'));
        if (cap) { fotoComprovacao = cap; origemFotoInicio = 'camera'; atualizarPrevPlt(); }
      });
    }
    if ($('pltFotoArq')) {
      $('pltFotoArq').addEventListener('change', async (ev) => {
        const arq = ev.target.files && ev.target.files[0];
        if (!arq) return;
        try { fotoComprovacao = await redimensionarFoto(arq); origemFotoInicio = 'galeria'; atualizarPrevPlt(); }
        catch (e) { toast(e.message, true); ev.target.value = ''; }
      });
    }
    if ($('btnPltRmFoto')) {
      $('btnPltRmFoto').addEventListener('click', () => {
        fotoComprovacao = '';
        if ($('pltFotoCam')) $('pltFotoCam').value = '';
        if ($('pltFotoArq')) $('pltFotoArq').value = '';
        atualizarPrevPlt();
      });
    }

    if ($('btnPausaPosto')) {
      $('btnPausaPosto').addEventListener('click', () => abrirModalPausaCCO(true));
    }
    if ($('btnEncerrarPosto')) {
      $('btnEncerrarPosto').addEventListener('click', () => abrirEncerrarPlantaoCCO());
    }

    if ($('btnConfirmarAssuncao')) {
      $('btnConfirmarAssuncao').addEventListener('click', async () => {
        const err = $('pltErro');
        const escala = up($('pltEscala').value.trim()) || 'PLANTÃO CCO';
        const senha = $('pltSenhaConf').value || '';
        const obs = $('pltObs').value.trim();
        const durSel = $('pltDuracao') ? $('pltDuracao').value : '12';
        const fimPrevVal = $('pltFimPrev') ? $('pltFimPrev').value : '';
        const fimPrevDate = fimPrevVal ? new Date(fimPrevVal) : new Date(Date.now() + 12 * 3600000);

        if (!fotoComprovacao) {
          err.textContent = 'A foto de início é obrigatória para comprovar quem está assumindo o plantão CCO.';
          return;
        }
        if (isNaN(fimPrevDate.getTime()) || fimPrevDate.getTime() <= Date.now() + 300000) {
          err.textContent = 'Informe uma previsão de encerramento válida (futura).';
          return;
        }
        if (!senha) { err.textContent = 'Digite sua senha pessoal para comprovar a assunção de plantão.'; return; }
        if (window.ccoAuth && window.ccoAuth.verificarSenhaAtual && !window.ccoAuth.verificarSenhaAtual(senha)) {
          err.textContent = 'Senha incorreta. Para comprovação oficial, confirme com a senha da sua própria conta logada.';
          $('pltSenhaConf').select();
          return;
        }

        const agoraIso = new Date().toISOString();
        const autor = resolverAutorAtualParaAuditoria();
        const idPlt = 'plt_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
        const rawProto = [idPlt, autor.login, autor.matricula, autor.nomeCompleto, escala, agoraIso].join('|');
        const protocolo = (window.ccoAuth && window.ccoAuth.gerarProtocolo)
          ? window.ccoAuth.gerarProtocolo(rawProto)
          : ('CCO-' + Date.now().toString(36).toUpperCase());

        // Se havia um plantao anterior aberto sem encerramento formal, marca substituicao no Livro
        if (dados.plantao.atual && !dados.plantao.atual.encerradoEm) {
          const encerramentoSub = {
            login: autor.login,
            matricula: autor.matricula,
            nome: autor.nome,
            nomeCompleto: autor.nomeCompleto,
            em: agoraIso,
            obs: 'Encerrado automaticamente na troca de operador (sem foto final do operador anterior).',
            protocoloFim: '',
            temFotoFim: false,
            mesmoOperador: String(dados.plantao.atual.login || '').toLowerCase() === String(autor.login || '').toLowerCase(),
            modo: 'substituicao'
          };
          fecharPausaAbertaNoPlantao(dados.plantao.atual, agoraIso);
          dados.plantao.atual.encerradoEm = agoraIso;
          dados.plantao.atual.encerradoPor = encerramentoSub;
          const ant = dados.plantao.historico.find((x) => x.id === dados.plantao.atual.id);
          if (ant && !ant.encerradoEm) {
            ant.encerradoEm = agoraIso;
            ant.encerradoPor = encerramentoSub;
            ant.pausas = Array.isArray(dados.plantao.atual.pausas) ? JSON.parse(JSON.stringify(dados.plantao.atual.pausas)) : (ant.pausas || []);
          }
        }

        const durHoras = durSel !== 'custom'
          ? Number(durSel)
          : Math.max(1, Math.round((fimPrevDate.getTime() - Date.now()) / 3600000));

        const novoReg = {
          id: idPlt,
          assumidoEm: agoraIso,
          previstoFimEm: fimPrevDate.toISOString(),
          duracaoHoras: durHoras,
          encerradoEm: null,
          encerradoPor: null,
          pausas: [],
          dataYmd: agoraIso.slice(0, 10),
          plantao: escala,
          obs: obs,
          protocolo: protocolo,
          temFotoComprovacao: true,
          origemFotoInicio: origemFotoInicio,
          login: autor.login,
          matricula: autor.matricula,
          nome: autor.nome,
          nomeCompleto: autor.nomeCompleto,
          funcao: autor.funcao,
          cargo: autor.cargo
        };

        if (window.ccoAuth && window.ccoAuth.salvarFotoPlantao) {
          try { await window.ccoAuth.salvarFotoPlantao(idPlt, fotoComprovacao, 'ini'); } catch (e) { /* segue */ }
        }

        dados.plantao.atual = novoReg;
        dados.plantao.historico.unshift(JSON.parse(JSON.stringify(novoReg)));
        // Eleva imediatamente a sessão do integrante que assumiu para Operador CCO em Serviço (permite salvar no Firebase e libera os acessos operacionais do turno)
        sincronizarStatusOperadorPlantao();
        if (dados.plantao.historico.length > 400) dados.plantao.historico.length = 400;
        alertaPlantaoSilenciadoAte = 0;
        ultimoMarcoPlantao = { id: idPlt, marco: '' };

        // Garante automaticamente o operador no Efetivo com foto e situacao de Operador CCO em servico
        sincronizarUmUsuarioNoEfetivo({
          login: autor.login,
          nome: autor.nome,
          nomeCompleto: autor.nomeCompleto,
          matricula: autor.matricula,
          foto: autor.fotoSnapshot || fotoComprovacao || '',
          perfil: autor.perfil,
          status: 'ativo'
        }, true);

        log('ASSUNÇÃO DE PLANTÃO CCO: ' + formatarAutorCurto(novoReg) + ' | ' + escala + ' (' + durHoras + 'h, fim prev. ' + fmt(novoReg.previstoFimEm).slice(0, 16) + ') | Protocolo: ' + protocolo + (obs ? ' | Obs.: ' + obs : ''));
        await salvarAgora();
        renderTudo();
        abrirPlantaoCCO('atual');
        toast('Plantão CCO assumido com foto de início! Avisos configurados para 1h e 30min antes do término.');
      });
    }

    const renderLivro = () => {
      const b = normTexto(($('pltBusca') && $('pltBusca').value) || '').trim();
      const dt = ($('pltData') && $('pltData').value) || '';
      const lista = (dados.plantao && Array.isArray(dados.plantao.historico) ? dados.plantao.historico : []).filter((p) => {
        if (dt) {
          const dLocal = new Date(p.assumidoEm);
          const ymd = dLocal.getFullYear() + '-' + p2(dLocal.getMonth() + 1) + '-' + p2(dLocal.getDate());
          if (ymd !== dt) return false;
        }
        if (!b) return true;
        const ep = p.encerradoPor || {};
        const alvo = normTexto([p.nomeCompleto, p.nome, p.matricula, p.login, p.plantao, p.protocolo, p.obs, ep.nomeCompleto, ep.nome, ep.protocoloFim, ep.obs].join(' '));
        return alvo.includes(b);
      });

      if (!lista.length) {
        $('pltListaLivro').innerHTML = '<div class="vazio">Nenhum registro de assunção de plantão encontrado.</div>';
        return;
      }

      $('pltListaLivro').innerHTML = lista.map((p) => {
        const ftIni = (window.ccoAuth && window.ccoAuth.fotoPlantao ? window.ccoAuth.fotoPlantao(p.id, 'ini') : '') || resolverFotoAuditoriaAoVivo(p);
        const ftFim = (window.ccoAuth && window.ccoAuth.fotoPlantao ? window.ccoAuth.fotoPlantao(p.id, 'fim') : '') || '';
        const ativoAgora = !!(dados.plantao.atual && dados.plantao.atual.id === p.id);
        const ep = p.encerradoPor || null;

        let seloAutent = '';
        if (ativoAgora) {
          seloAutent = '<span class="badge st-operacao">EM SERVIÇO</span>';
        } else if (ep && ep.modo === 'encerramento_formal') {
          seloAutent = ep.mesmoOperador
            ? '<span class="badge st-operacao">MESMO OPERADOR CONFIRMADO</span>'
            : '<span class="badge st-baixada">ENCERRADO POR OUTRO OPERADOR</span>';
        } else if (ep && ep.modo === 'substituicao') {
          seloAutent = '<span class="badge st-manutencao">SUBSTITUÍDO SEM FOTO FINAL</span>';
        } else {
          seloAutent = '<span class="badge st-disponivel">ENCERRADO</span>';
        }

        const blocoFotos =
          '<div class="plt-fotos-par">' +
            '<div class="plt-foto-slot">' +
              (ftIni
                ? '<img class="plt-foto-mini" src="' + esc(ftIni) + '" alt="" data-plt-zoom="' + esc(p.id) + '" data-plt-tipo="ini" title="Ampliar foto de início">'
                : '<div class="plt-foto-mini sem-foto">' + esc(iniciais({ nomeCompleto: p.nomeCompleto || p.nome || p.login })) + '</div>') +
              '<span>Início</span>' +
            '</div>' +
            '<div class="plt-foto-slot">' +
              (ftFim
                ? '<img class="plt-foto-mini" src="' + esc(ftFim) + '" alt="" data-plt-zoom="' + esc(p.id) + '" data-plt-tipo="fim" title="Ampliar foto de encerramento">'
                : '<div class="plt-foto-mini sem-foto">' + (ativoAgora ? 'Ativo' : 'Sem') + '</div>') +
              '<span>Fim</span>' +
            '</div>' +
          '</div>';

        return '<div class="bib-card" style="border-left-color:' + (ativoAgora ? 'var(--verde)' : (ep && ep.modo === 'encerramento_formal' && !ep.mesmoOperador ? 'var(--vermelho)' : 'var(--azul)')) + '">' +
          '<div class="aud-topo">' +
            blocoFotos +
            '<div class="aud-autor-info">' +
              '<div class="aud-autor-nome">' + esc(up(p.nomeCompleto || p.nome || p.login)) + ' ' + seloAutent + '</div>' +
              '<div class="aud-linha"><b>Matrícula:</b> ' + esc(p.matricula || 'Não vinculada') + ' · <b>Login:</b> ' + esc(p.login || '-') + ' · <b>Plantão:</b> ' + esc(up(p.plantao || '-')) + '</div>' +
              '<div class="aud-linha"><b>Início:</b> ' + esc(fmt(p.assumidoEm)) +
                (p.previstoFimEm ? ' · <b>Prev. fim:</b> ' + esc(fmt(p.previstoFimEm).slice(0, 16)) : '') +
                ' · <b>Encerrado:</b> ' + (p.encerradoEm ? esc(fmt(p.encerradoEm)) : 'Em andamento') + '</div>' +
              '<div class="aud-linha"><b>Prot. Início:</b> <code>' + esc(p.protocolo || '-') + '</code>' +
                (ep && ep.protocoloFim ? ' · <b>Prot. Fim:</b> <code>' + esc(ep.protocoloFim) + '</code>' : '') + '</div>' +
              (ep
                ? '<div class="aud-linha"><b>Encerrado por:</b> ' + esc(formatarAutorCurto(ep)) +
                    (ep.temFotoFim ? ' (Foto final: ' + (ep.origemFotoFim === 'galeria' ? 'Galeria' : 'Câmera') + ')' : ' (Sem foto final)') + '</div>'
                : '') +
              (Array.isArray(p.pausas) && p.pausas.length ? '<div class="aud-linha"><b>Pausas registradas (' + p.pausas.length + '):</b> ' + esc(resumoPausasTexto(p)) + '</div>' : '') +
              (p.obs ? '<div class="aud-linha"><b>Obs. Início:</b> ' + esc(p.obs) + '</div>' : '') +
              (ep && ep.obs ? '<div class="aud-linha"><b>Obs. Fim:</b> ' + esc(ep.obs) + '</div>' : '') +
            '</div>' +
          '</div>' +
        '</div>';
      }).join('');

      $('pltListaLivro').querySelectorAll('[data-plt-zoom]').forEach((im) => {
        im.addEventListener('click', () => {
          const p = (dados.plantao.historico || []).find((x) => x.id === im.dataset.pltZoom);
          const tipo = im.dataset.pltTipo === 'fim' ? 'fim' : 'ini';
          if (!p || !window.ccoAuth || !window.ccoAuth.abrirZoomFoto) return;
          if (tipo === 'fim') {
            const ft = window.ccoAuth.fotoPlantao ? window.ccoAuth.fotoPlantao(p.id, 'fim') : '';
            const ep = p.encerradoPor || {};
            if (ft) window.ccoAuth.abrirZoomFoto(ft, 'Foto de Encerramento — ' + (ep.nomeCompleto || ep.nome || p.nome), 'Encerrado em: ' + fmt(p.encerradoEm) + ' | Prot. Fim: ' + (ep.protocoloFim || '-'));
          } else {
            const ft = (window.ccoAuth.fotoPlantao ? window.ccoAuth.fotoPlantao(p.id, 'ini') : '') || resolverFotoAuditoriaAoVivo(p);
            if (ft) window.ccoAuth.abrirZoomFoto(ft, 'Foto de Início — ' + (p.nomeCompleto || p.nome), 'Assumiu em: ' + fmt(p.assumidoEm) + ' | Prot. Início: ' + (p.protocolo || '-'));
          }
        });
      });
    };

    const trocarAbaPlt = (q) => {
      const emLivro = q === 'livro';
      $('pltNavAtual').classList.toggle('ativo', !emLivro);
      $('pltNavLivro').classList.toggle('ativo', emLivro);
      $('pltSecaoAtual').classList.toggle('oculto', emLivro);
      $('pltSecaoLivro').classList.toggle('oculto', !emLivro);
      if (emLivro) renderLivro();
    };

    $('pltNavAtual').addEventListener('click', () => trocarAbaPlt('atual'));
    $('pltNavLivro').addEventListener('click', () => trocarAbaPlt('livro'));
    $('pltBusca').addEventListener('input', renderLivro);
    $('pltData').addEventListener('change', renderLivro);
    $('pltLimparBusca').addEventListener('click', () => { $('pltBusca').value = ''; $('pltData').value = ''; renderLivro(); });

    if (modo === 'livro') renderLivro();
  }

  // ================= Resumo do turno (Institucional GCM · Caixa Alta · Sem Acumular Dias) =================
  const up = (s) => String(s == null ? '' : s).trim().toUpperCase();
  const p2 = (n) => String(n).padStart(2, '0');

  function formatarIntegranteCaixaAlta(c) {
    const e = efetivoPor(c.matricula) || {};
    const nomeCheio = up(e.nomeCompleto || e.nome || 'NÃO CADASTRADO');
    const guerra = e.nome && up(e.nome) !== nomeCheio ? ' (GUERRA: ' + up(e.nome) + ')' : '';
    const func = e.funcao ? ' — ' + up(e.funcao) : '';
    const cargo = e.cargo ? ' / ' + up(e.cargo) : '';
    return 'MAT. ' + up(c.matricula) + ' — ' + nomeCheio + guerra + func + cargo;
  }

  function snapshotEquipeViatura(v) {
    if (!v || !Array.isArray(v.composicao) || !v.composicao.length) return '';
    return v.composicao.map((c) => (c.chefe ? 'CHEFE: ' : '') + formatarIntegranteCaixaAlta(c)).join(' | ');
  }

  function calcularIntervaloTurno(preset, dataYmd) {
    const partes = (dataYmd || '').split('-').map(Number);
    const base = partes.length === 3 ? new Date(partes[0], partes[1] - 1, partes[2], 0, 0, 0, 0) : new Date();
    const y = base.getFullYear(), m = base.getMonth(), d = base.getDate();
    let ini, fim;
    if (preset === 'diurno') {
      ini = new Date(y, m, d, 7, 0, 0, 0);
      fim = new Date(y, m, d, 19, 0, 0, 0);
    } else if (preset === 'noturno') {
      ini = new Date(y, m, d, 19, 0, 0, 0);
      fim = new Date(y, m, d + 1, 7, 0, 0, 0);
    } else if (preset === '24h') {
      ini = new Date(y, m, d, 7, 0, 0, 0);
      fim = new Date(y, m, d + 1, 7, 0, 0, 0);
    } else {
      // 'dia': exatamente o dia selecionado (00:00 às 23:59) — nunca acumula o dia anterior
      ini = new Date(y, m, d, 0, 0, 0, 0);
      fim = new Date(y, m, d, 23, 59, 59, 999);
    }
    const toLocal = (dt) => dt.getFullYear() + '-' + p2(dt.getMonth() + 1) + '-' + p2(dt.getDate()) + 'T' + p2(dt.getHours()) + ':' + p2(dt.getMinutes());
    return { iniStr: toLocal(ini), fimStr: toLocal(fim) };
  }

  function coletarDadosResumo(cfg) {
    const iniMs = cfg.ini ? new Date(cfg.ini).getTime() : 0;
    const fimMs = cfg.fim ? new Date(cfg.fim).getTime() + 59999 : Date.now();
    const por = (s) => dados.frota.filter((v) => v.status === s);
    const op = por('Em Operação');
    const disp = por('Disponível');
    const man = por('Em Manutenção');
    const bx = por('Baixada');
    const efetivoEmpenhado = dados.frota.reduce((acc, v) => acc + (v.composicao ? v.composicao.length : 0), 0);
    const ocs = dados.ocorrencias
      .filter((o) => {
        const t = new Date(o.em).getTime();
        return t >= iniMs && t <= fimMs;
      })
      .sort((a, b) => new Date(a.em) - new Date(b.em));

    const porResultado = {};
    RESULTADOS.forEach((r) => { porResultado[r] = 0; });
    const porCategoria = {};
    const porSetor = {};
    const porOperadorOc = {};
    ocs.forEach((o) => {
      porResultado[o.resultado] = (porResultado[o.resultado] || 0) + 1;
      (o.categorias || [OUTROS_CAT]).forEach((cat) => { porCategoria[cat] = (porCategoria[cat] || 0) + 1; });
      porSetor[o.setor || 'SEM SETOR'] = (porSetor[o.setor || 'SEM SETOR'] || 0) + 1;
      if (o.registradoPor) {
        const chaveOp = formatarAutorCurto(o.registradoPor);
        porOperadorOc[chaveOp] = (porOperadorOc[chaveOp] || 0) + 1;
      }
    });

    const plantoes = plantoesNoIntervalo(iniMs, fimMs);
    const plantaoPrincipal = plantoes.length ? plantoes[plantoes.length - 1] : (dados.plantao && dados.plantao.atual ? dados.plantao.atual : null);
    const emitidoPor = formatarAutorCurto(resolverAutorAtualParaAuditoria());
    const operadorAuto = plantaoPrincipal
      ? formatarAutorCurto(plantaoPrincipal)
      : emitidoPor;
    const operador = up(cfg.operador || operadorAuto);
    const plantaoNome = up(cfg.plantao || (plantaoPrincipal && plantaoPrincipal.plantao) || 'NÃO INFORMADO');
    const protocoloDoc = plantaoPrincipal && plantaoPrincipal.protocolo
      ? plantaoPrincipal.protocolo
      : (window.ccoAuth && window.ccoAuth.gerarProtocolo
        ? window.ccoAuth.gerarProtocolo(operador + '|' + (cfg.ini || '') + '|' + (cfg.fim || '') + '|' + ocs.length)
        : 'SEM-ASSUNCAO');

    return {
      emitidoEm: new Date().toLocaleString('pt-BR'),
      emitidoPor: emitidoPor,
      periodoIni: cfg.ini ? new Date(cfg.ini).toLocaleString('pt-BR').slice(0, 16) : '-',
      periodoFim: cfg.fim ? new Date(cfg.fim).toLocaleString('pt-BR').slice(0, 16) : '-',
      plantao: plantaoNome,
      operador: operador,
      plantaoPrincipal: plantaoPrincipal,
      plantoesPeriodo: plantoes,
      protocoloDoc: protocoloDoc,
      operadoresOc: Object.entries(porOperadorOc).sort((a, b) => b[1] - a[1]),
      obs: up(cfg.obs || ''),
      op, disp, man, bx,
      totalFrota: dados.frota.length,
      efetivoEmpenhado,
      ocs,
      porResultado,
      porCategoria: Object.entries(porCategoria).sort((a, b) => b[1] - a[1]),
      porSetor: Object.entries(porSetor).sort((a, b) => b[1] - a[1])
    };
  }

  function textoResumo(cfg) {
    const r = coletarDadosResumo(cfg);
    const out = [
      'PREFEITURA MUNICIPAL DE VALPARAÍSO DE GOIÁS',
      'GUARDA CIVIL MUNICIPAL — CENTRO DE CONTROLE OPERACIONAL (CCO)',
      'RELATÓRIO OPERACIONAL — RESUMO DO TURNO',
      '====================================================================',
      'PERÍODO DO TURNO: ' + r.periodoIni + ' A ' + r.periodoFim,
      'PLANTÃO / EQUIPE: ' + r.plantao,
      'OPERADOR CCO RESPONSÁVEL: ' + r.operador,
      'PROTOCOLO DE AUTENTICIDADE: ' + r.protocoloDoc + (r.plantaoPrincipal ? ' (ASSUNÇÃO CONFIRMADA POR SENHA EM ' + fmt(r.plantaoPrincipal.assumidoEm).slice(0, 16) + ')' : ' (SEM ASSUNÇÃO FORMAL NO PERÍODO)'),
      'DOCUMENTO EMITIDO POR: ' + r.emitidoPor + ' EM ' + r.emitidoEm,
      '--------------------------------------------------------------------',
      'QUADRO GERAL: FROTA TOTAL ' + r.totalFrota + ' | EM OPERAÇÃO: ' + r.op.length + ' | DISPONÍVEIS: ' + r.disp.length + ' | MANUTENÇÃO: ' + r.man.length + ' | BAIXADAS: ' + r.bx.length,
      'EFETIVO EMPENHADO: ' + r.efetivoEmpenhado + ' INTEGRANTE(S) | OCORRÊNCIAS NO PERÍODO: ' + r.ocs.length,
      'DESFECHOS: RESOLVIDAS (' + (r.porResultado['Resolvida'] || 0) + ') | ENCAMINHADAS À POLÍCIA (' + (r.porResultado['Encaminhada à Polícia'] || 0) + ') | EM ANDAMENTO (' + (r.porResultado['Em andamento'] || 0) + ') | SEM ALTERAÇÃO (' + (r.porResultado['Sem alteração'] || 0) + ')',
      ''
    ];

    out.push('1. VIATURAS EM OPERAÇÃO E COMPOSIÇÃO DE EQUIPE (' + r.op.length + ')');
    if (!r.op.length) out.push('   - NENHUMA VIATURA EM OPERAÇÃO.');
    r.op.forEach((v) => {
      out.push('   * ' + up(v.prefixo) + ' | PLACA: ' + up(v.placa || '-') + ' | MODELO: ' + up(v.modelo || '-') + ' | SETOR: ' + up(v.setor));
      const chefe = v.composicao.find((c) => c.chefe);
      if (chefe) out.push('     CHEFE DE EQUIPE: ' + formatarIntegranteCaixaAlta(chefe));
      const resto = v.composicao.filter((c) => !c.chefe);
      if (resto.length) {
        resto.forEach((c) => out.push('     INTEGRANTE: ' + formatarIntegranteCaixaAlta(c)));
      } else if (!chefe) {
        out.push('     EQUIPE: SEM COMPOSIÇÃO CADASTRADA');
      }
      const rl = v.relato || {};
      if (rl.local || rl.descricao || rl.situacao) {
        out.push('     ÚLTIMO RELATO DO CHEFE' + (rl.em ? ' (' + fmtHora(rl.em) + ')' : '') + ': ' +
          [rl.situacao ? 'SITUAÇÃO: ' + up(rl.situacao) : '', rl.local ? 'LOCAL: ' + up(rl.local) : '', rl.descricao ? 'ATIVIDADE: ' + up(rl.descricao) : ''].filter(Boolean).join(' | '));
      }
    });

    out.push('', '2. VIATURAS DISPONÍVEIS NA BASE (' + r.disp.length + ')');
    if (!r.disp.length) out.push('   - NENHUMA.');
    r.disp.forEach((v) => out.push('   - ' + up(v.prefixo) + ' | PLACA: ' + up(v.placa || '-') + ' | MODELO: ' + up(v.modelo || '-') + ' | SETOR: ' + up(v.setor)));

    out.push('', '3. VIATURAS EM MANUTENÇÃO (' + r.man.length + ')');
    if (!r.man.length) out.push('   - NENHUMA.');
    r.man.forEach((v) => out.push('   - ' + up(v.prefixo) + ' | PLACA: ' + up(v.placa || '-') + ' | MOTIVO: ' + up(v.motivo || 'NÃO INFORMADO')));

    out.push('', '4. VIATURAS BAIXADAS (' + r.bx.length + ')');
    if (!r.bx.length) out.push('   - NENHUMA.');
    r.bx.forEach((v) => out.push('   - ' + up(v.prefixo) + ' | PLACA: ' + up(v.placa || '-') + ' | MOTIVO: ' + up(v.motivo || 'NÃO INFORMADO')));

    out.push('', '5. OCORRÊNCIAS ATENDIDAS NO PERÍODO (' + r.ocs.length + ')');
    if (!r.ocs.length) out.push('   - NENHUMA OCORRÊNCIA REGISTRADA NESTE PERÍODO.');
    r.ocs.forEach((o, i) => {
      const vAtual = viaturaPorId(o.viaturaId);
      const eq = o.equipeResumo || (vAtual ? snapshotEquipeViatura(vAtual) : '');
      out.push('   [' + p2(i + 1) + '] ' + new Date(o.em).toLocaleString('pt-BR').slice(0, 16) + ' | VIATURA: ' + up(o.prefixo) + ' | SETOR: ' + up(o.setor));
      out.push('        SITUAÇÃO / DESFECHO: ' + up(o.resultado));
      out.push('        CONDUTA(S) / CRIME(S): ' + up((o.condutas || [o.tipo]).join('; ')));
      out.push('        ENDEREÇO / LOCAL: ' + up(o.local || 'NÃO INFORMADO'));
      if (eq) out.push('        EQUIPE: ' + up(eq));
      if (o.registradoPor) out.push('        REGISTRADO NO CCO POR: ' + formatarAutorCurto(o.registradoPor));
      out.push('        RELATO / O QUE HOUVE: ' + up(o.descricao || 'SEM DESCRIÇÃO ADICIONAL'));
    });

    if (r.obs) {
      out.push('', '6. OBSERVAÇÕES / PASSAGEM DE SERVIÇO', '   ' + r.obs);
    }
    return out.join('\n');
  }

  function htmlDocumentoResumo(cfg) {
    const r = coletarDadosResumo(cfg);
    const linhasOp = r.op.length ? r.op.map((v) => {
      const chefe = v.composicao.find((c) => c.chefe);
      const resto = v.composicao.filter((c) => !c.chefe);
      const rl = v.relato || {};
      const relatoTxt = (rl.situacao || rl.local || rl.descricao)
        ? [rl.situacao ? '<b>SITUAÇÃO:</b> ' + esc(up(rl.situacao)) : '', rl.local ? '<b>LOCAL:</b> ' + esc(up(rl.local)) : '', rl.descricao ? '<b>ATIVIDADE:</b> ' + esc(up(rl.descricao)) : ''].filter(Boolean).join(' · ')
        : 'SEM RELATO REGISTRADO';
      return '<tr>' +
        '<td><b>' + esc(up(v.prefixo)) + '</b><br><span class="peq">' + esc(up(v.placa || '-')) + ' · ' + esc(up(v.modelo || '-')) + '</span></td>' +
        '<td>' + esc(up(v.setor)) + '</td>' +
        '<td>' +
          (chefe ? '<div class="chefe-doc">CHEFE: ' + esc(formatarIntegranteCaixaAlta(chefe)) + '</div>' : '<div class="peq">SEM CHEFE DEFINIDO</div>') +
          (resto.length ? resto.map((c) => '<div class="peq">• ' + esc(formatarIntegranteCaixaAlta(c)) + '</div>').join('') : '') +
        '</td>' +
        '<td class="peq">' + relatoTxt + '</td>' +
      '</tr>';
    }).join('') : '<tr><td colspan="4" class="vazio-doc">NENHUMA VIATURA EM OPERAÇÃO NESTE MOMENTO.</td></tr>';

    const outrasVtrs = []
      .concat(r.disp.map((v) => ({ st: 'DISPONÍVEL', v, info: 'PRONTA NA BASE' })))
      .concat(r.man.map((v) => ({ st: 'EM MANUTENÇÃO', v, info: up(v.motivo || 'MOTIVO NÃO INFORMADO') })))
      .concat(r.bx.map((v) => ({ st: 'BAIXADA', v, info: up(v.motivo || 'MOTIVO NÃO INFORMADO') })));

    const linhasOutras = outrasVtrs.length ? outrasVtrs.map((item) =>
      '<tr>' +
        '<td><b>' + esc(item.st) + '</b></td>' +
        '<td><b>' + esc(up(item.v.prefixo)) + '</b> (' + esc(up(item.v.placa || '-')) + ')</td>' +
        '<td>' + esc(up(item.v.setor)) + '</td>' +
        '<td>' + esc(item.info) + '</td>' +
      '</tr>'
    ).join('') : '<tr><td colspan="4" class="vazio-doc">TODAS AS VIATURAS ESTÃO EM OPERAÇÃO.</td></tr>';

    const blocosOc = r.ocs.length ? r.ocs.map((o, i) => {
      const vAtual = viaturaPorId(o.viaturaId);
      const eq = o.equipeResumo || (vAtual ? snapshotEquipeViatura(vAtual) : '');
      const sitCls = o.resultado === 'Resolvida' ? 'sit-ok' : (o.resultado === 'Encaminhada à Polícia' ? 'sit-pol' : 'sit-and');
      return '<div class="oc-bloco">' +
        '<div class="oc-cab">' +
          '<span><b>OCORRÊNCIA #' + p2(i + 1) + '</b> · ' + esc(new Date(o.em).toLocaleString('pt-BR').slice(0, 16)) + ' · <b>' + esc(up(o.prefixo)) + '</b> (' + esc(up(o.setor)) + ')</span>' +
          '<span class="sit-tag ' + sitCls + '">' + esc(up(o.resultado)) + '</span>' +
        '</div>' +
        '<div class="oc-linha"><b>CRIME(S) / CONDUTA(S):</b> ' + esc(up((o.condutas || [o.tipo]).join('; '))) + '</div>' +
        '<div class="oc-linha"><b>CATEGORIA(S):</b> ' + esc(up((o.categorias || [OUTROS_CAT]).join(' · '))) + '</div>' +
        '<div class="oc-linha"><b>ENDEREÇO / LOCAL:</b> ' + esc(up(o.local || 'NÃO INFORMADO')) + '</div>' +
        (eq ? '<div class="oc-linha"><b>EQUIPE ATENDENTE:</b> ' + esc(up(eq)) + '</div>' : '') +
        (o.registradoPor ? '<div class="oc-linha"><b>REGISTRADO NO CCO POR:</b> ' + esc(formatarAutorCurto(o.registradoPor)) + '</div>' : '') +
        '<div class="oc-linha"><b>RELATO / O QUE HOUVE:</b> ' + esc(up(o.descricao || 'SEM DESCRIÇÃO ADICIONAL REGISTRADA.')) + '</div>' +
      '</div>';
    }).join('') : '<div class="vazio-doc">NENHUMA OCORRÊNCIA REGISTRADA NO PERÍODO SELECIONADO.</div>';

    const estatHtml = r.ocs.length
      ? '<div class="estat-grade">' +
          '<div><b>OCORRÊNCIAS POR CATEGORIA:</b><br>' + r.porCategoria.map((x) => '• ' + esc(up(x[0])) + ': <b>' + x[1] + '</b>').join('<br>') + '</div>' +
          '<div><b>OCORRÊNCIAS POR SETOR:</b><br>' + r.porSetor.map((x) => '• ' + esc(up(x[0])) + ': <b>' + x[1] + '</b>').join('<br>') + '</div>' +
        '</div>'
      : '';

    return '<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><title>RELATÓRIO DO TURNO — GCM VALPARAÍSO DE GOIÁS</title>' +
      '<style>' +
      '*{box-sizing:border-box} body{font-family:Arial,Helvetica,sans-serif;font-size:11px;color:#111;background:#fff;margin:0;padding:16px 20px;line-height:1.38}' +
      '.cab{display:flex;align-items:center;gap:14px;border-bottom:3px solid #0C1B45;padding-bottom:10px;margin-bottom:12px}' +
      '.cab img{height:72px;width:auto}' +
      '.cab-txt{flex:1} .cab-pref{font-size:11px;font-weight:700;letter-spacing:.6px;color:#0C1B45}' +
      '.cab-gcm{font-size:15px;font-weight:800;color:#0C1B45;margin:2px 0}' +
      '.cab-tit{font-size:12px;font-weight:700;background:#0C1B45;color:#fff;display:inline-block;padding:3px 9px;border-radius:3px;margin-top:3px}' +
      '.meta-box{display:flex;flex-wrap:wrap;gap:4px 14px;border:1px solid #0C1B45;background:#F4F7FC;padding:8px 10px;border-radius:4px;margin-bottom:10px;font-size:10.5px}' +
      '.meta-box>div{width:calc(50% - 8px);min-width:0;word-break:break-word}' +
      '.kpis{display:flex;flex-wrap:nowrap;gap:6px;margin-bottom:12px}' +
      '.kpi{flex:1;min-width:0;border:1px solid #B5C3DE;border-top:3px solid #0C1B45;border-radius:4px;padding:5px 4px;text-align:center;background:#fff}' +
      '.kpi b{display:block;font-size:15px;color:#0C1B45} .kpi span{font-size:8.8px;font-weight:700;color:#333}' +
      'h2{font-size:11.5px;color:#0C1B45;border-bottom:1.5px solid #0C1B45;padding-bottom:3px;margin:13px 0 7px;text-transform:uppercase;letter-spacing:.4px}' +
      'table{width:100%;border-collapse:collapse;table-layout:fixed;margin-bottom:8px;font-size:10px;word-wrap:break-word;overflow-wrap:anywhere}' +
      'th{background:#0C1B45;color:#fff;text-align:left;padding:5px 6px;font-size:9.5px;text-transform:uppercase}' +
      'td{border:1px solid #C6D1E6;padding:5px 6px;vertical-align:top} tr:nth-child(even) td{background:#F9FBFF}' +
      '.chefe-doc{font-weight:700;color:#0C1B45;margin-bottom:2px} .peq{font-size:9.5px}' +
      '.vazio-doc{text-align:center;color:#555;padding:10px;border:1px dashed #B5C3DE;font-style:italic}' +
      '.oc-bloco{border:1px solid #9EB0D2;border-left:4px solid #0C1B45;border-radius:4px;padding:7px 9px;margin-bottom:8px;page-break-inside:avoid}' +
      '.oc-cab{display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #DDE5F4;padding-bottom:4px;margin-bottom:4px;font-size:10.5px}' +
      '.oc-linha{margin:2.5px 0;font-size:10px}' +
      '.sit-tag{font-weight:800;font-size:9.5px;padding:2px 7px;border-radius:3px;border:1px solid #0C1B45}' +
      '.sit-ok{background:#E6F7ED;color:#0E6B35;border-color:#0E6B35}' +
      '.sit-pol{background:#EAF2FF;color:#0C1B45;border-color:#0C1B45}' +
      '.sit-and{background:#FFF7DF;color:#8A5A00;border-color:#8A5A00}' +
      '.estat-grade{display:flex;gap:12px;border:1px solid #C6D1E6;background:#F9FBFF;padding:7px 10px;border-radius:4px;font-size:9.8px;margin-top:6px;page-break-inside:avoid}' +
      '.estat-grade>div{flex:1}' +
      '.obs-box{border:1px solid #0C1B45;padding:8px 10px;border-radius:4px;background:#F9FBFF;font-size:10.5px;white-space:pre-wrap;page-break-inside:avoid}' +
      '.assinaturas{display:flex;gap:30px;margin-top:26px;text-align:center;page-break-inside:avoid}' +
      '.assinaturas>div{flex:1}' +
      '.ass-linha{border-top:1px solid #111;padding-top:4px;font-size:9.8px;font-weight:700}' +
      '.rodape-doc{margin-top:14px;border-top:1px solid #CCC;padding-top:5px;font-size:8.8px;color:#555;display:flex;justify-content:space-between}' +
      '@media print{html,body{margin:0;padding:0;width:100%}@page{size:A4 portrait;margin:10mm}}' +
      '</style></head><body>' +
      '<div class="cab">' +
        '<img src="__LOGO__" alt="GCM Valparaíso de Goiás">' +
        '<div class="cab-txt">' +
          '<div class="cab-pref">PREFEITURA MUNICIPAL DE VALPARAÍSO DE GOIÁS — ESTADO DE GOIÁS</div>' +
          '<div class="cab-gcm">GUARDA CIVIL MUNICIPAL — CENTRO DE CONTROLE OPERACIONAL (CCO)</div>' +
          '<div class="cab-tit">RELATÓRIO OPERACIONAL — RESUMO DO TURNO</div>' +
        '</div>' +
      '</div>' +
      '<div class="meta-box">' +
        '<div><b>PERÍODO DO TURNO:</b> ' + esc(r.periodoIni) + ' A ' + esc(r.periodoFim) + '</div>' +
        '<div><b>PLANTÃO / EQUIPE:</b> ' + esc(r.plantao) + '</div>' +
        '<div><b>OPERADOR CCO RESPONSÁVEL:</b> ' + esc(r.operador) + '</div>' +
        '<div><b>PROTOCOLO DE AUTENTICIDADE:</b> ' + esc(r.protocoloDoc) + '</div>' +
        '<div><b>EMITIDO POR:</b> ' + esc(r.emitidoPor) + '</div>' +
        '<div><b>DATA/HORA DE EMISSÃO:</b> ' + esc(r.emitidoEm) + '</div>' +
      '</div>' +
      '<div class="kpis">' +
        '<div class="kpi"><b>' + r.totalFrota + '</b><span>FROTA TOTAL</span></div>' +
        '<div class="kpi"><b>' + r.op.length + '</b><span>EM OPERAÇÃO</span></div>' +
        '<div class="kpi"><b>' + r.disp.length + '</b><span>DISPONÍVEIS</span></div>' +
        '<div class="kpi"><b>' + (r.man.length + r.bx.length) + '</b><span>MANUT. / BAIXA</span></div>' +
        '<div class="kpi"><b>' + r.efetivoEmpenhado + '</b><span>EFETIVO EM RUA</span></div>' +
        '<div class="kpi"><b>' + r.ocs.length + '</b><span>OCORRÊNCIAS</span></div>' +
      '</div>' +
      '<h2>1. Viaturas em Operação e Composição das Equipes (' + r.op.length + ')</h2>' +
      '<table><thead><tr><th style="width:18%">VIATURA / PLACA</th><th style="width:12%">SETOR</th><th style="width:42%">CHEFE E INTEGRANTES (MATRÍCULA / NOME)</th><th style="width:28%">ÚLTIMO RELATO DO CHEFE</th></tr></thead><tbody>' + linhasOp + '</tbody></table>' +
      '<h2>2. Viaturas Disponíveis, em Manutenção e Baixadas (' + outrasVtrs.length + ')</h2>' +
      '<table><thead><tr><th style="width:18%">SITUAÇÃO</th><th style="width:22%">VIATURA / PLACA</th><th style="width:14%">SETOR</th><th style="width:46%">OBSERVAÇÃO / MOTIVO</th></tr></thead><tbody>' + linhasOutras + '</tbody></table>' +
      '<h2>3. Ocorrências Atendidas no Período (' + r.ocs.length + ') — Desfechos: Resolvidas (' + (r.porResultado['Resolvida'] || 0) + ') · Polícia (' + (r.porResultado['Encaminhada à Polícia'] || 0) + ') · Andamento (' + (r.porResultado['Em andamento'] || 0) + ') · Sem Alteração (' + (r.porResultado['Sem alteração'] || 0) + ')</h2>' +
      blocosOc + estatHtml +
      '<h2>4. Comprovação de Responsabilidade e Rastreabilidade do Operador CCO</h2>' +
      '<div class="estat-grade">' +
        '<div><b>ASSUNÇÃO DE PLANTÃO NO PERÍODO (SENHA VALIDADA):</b><br>' +
          (r.plantoesPeriodo.length
            ? r.plantoesPeriodo.map((p) => {
                const ep = p.encerradoPor || null;
                const fotoIniTxt = p.temFotoComprovacao ? ('FOTO INÍCIO: ' + (p.origemFotoInicio === 'galeria' ? 'GALERIA' : 'CÂMERA')) : 'SEM FOTO INÍCIO';
                const fimDet = ep
                  ? (' | ENCERRADO POR: <b>' + esc(formatarAutorCurto(ep)) + '</b>' +
                      (ep.protocoloFim ? ' | PROT. FIM: <b>' + esc(ep.protocoloFim) + '</b>' : '') +
                      (ep.temFotoFim ? ' | FOTO FIM: ' + (ep.origemFotoFim === 'galeria' ? 'GALERIA' : 'CÂMERA') : ' | SEM FOTO FIM') +
                      (ep.modo === 'encerramento_formal' ? (ep.mesmoOperador ? ' [MESMO OPERADOR CONFIRMADO]' : ' [OPERADOR DIFERENTE]') : ' [SUBSTITUÍDO]'))
                  : '';
                const pausasTxt = resumoPausasTexto(p);
                return '• <b>' + esc(formatarAutorCurto(p)) + '</b> — ' + esc(up(p.plantao || 'PLANTÃO CCO')) +
                  ' | INÍCIO: ' + esc(fmt(p.assumidoEm).slice(0, 16)) +
                  (p.encerradoEm ? ' | FIM: ' + esc(fmt(p.encerradoEm).slice(0, 16)) : ' | EM SERVIÇO') +
                  ' | PROT. INÍCIO: <b>' + esc(p.protocolo || '-') + '</b> (' + fotoIniTxt + ')' +
                  (pausasTxt ? ' | PAUSAS: ' + esc(pausasTxt) : '') + fimDet;
              }).join('<br>')
            : (r.plantaoPrincipal
              ? '• OPERADOR EM SERVIÇO ATUAL: <b>' + esc(formatarAutorCurto(r.plantaoPrincipal)) + '</b> (DESDE ' + esc(fmt(r.plantaoPrincipal.assumidoEm).slice(0, 16)) + ' · PROT.: ' + esc(r.plantaoPrincipal.protocolo || '-') + ')'
              : '• NENHUMA ASSUNÇÃO FORMAL REGISTRADA PARA ESTE PERÍODO (EMISSÃO AUTENTICADA POR ' + esc(r.emitidoPor) + ').')) +
        '</div>' +
        '<div><b>OCORRÊNCIAS REGISTRADAS POR OPERADOR AUTENTICADO:</b><br>' +
          (r.operadoresOc.length
            ? r.operadoresOc.map((x) => '• ' + esc(x[0]) + ': <b>' + x[1] + ' OCORRÊNCIA(S)</b>').join('<br>')
            : '• NENHUMA OCORRÊNCIA COM AUTORIA REGISTRADA NESTE PERÍODO.') +
        '</div>' +
      '</div>' +
      (r.obs ? '<h2>5. Observações Gerais / Passagem de Serviço</h2><div class="obs-box">' + esc(r.obs) + '</div>' : '') +
      '<div class="assinaturas">' +
        '<div><div class="ass-linha">' + esc(r.operador) + '<br>OPERADOR CCO RESPONSÁVEL · PROT. ' + esc(r.protocoloDoc) + '</div></div>' +
        '<div><div class="ass-linha">CHEFE DE PLANTÃO / COMANDO GCM<br>CIENTE / VISTO</div></div>' +
      '</div>' +
      '<div class="rodape-doc"><span>SISTEMA CCO VIATURAS — GCM VALPARAÍSO DE GOIÁS · PROTOCOLO ' + esc(r.protocoloDoc) + '</span><span>EMITIDO EM ' + esc(r.emitidoEm) + '</span></div>' +
      '</body></html>';
  }

  function renderPreviaHtmlNoContainer(containerEl, htmlDoc) {
    const htmlLimpo = String(htmlDoc || '').replace(/__LOGO__/g, 'logo.png');
    const mBody = htmlLimpo.match(/<body[^>]*>([\s\S]*)<\/body>/i);
    const mStyle = htmlLimpo.match(/<style[^>]*>([\s\S]*?)<\/style>/i);
    containerEl.innerHTML = (mStyle ? '<style>' + mStyle[1].replace(/body\{/g, '.res-doc-inner{') + '</style>' : '') +
      '<div class="res-doc-inner">' + (mBody ? mBody[1] : '') + '</div>';
  }

  function resolverAutorAtualParaAuditoria() {
    const u = (window.ccoAuth && window.ccoAuth.usuarioAtual)
      ? window.ccoAuth.usuarioAtual()
      : { login: 'local', nome: 'Operador', matricula: '', perfil: 'operador' };
    const matInformada = String(u.matricula || '').trim();
    const loginLimpo = String(u.login || '').trim().toLowerCase();
    const nomeLimpo = normTexto(u.nome || '');

    // Vincula com o cadastro do Efetivo/Frota pela matricula, login ou nome
    let ef = matInformada ? efetivoPor(matInformada) : null;
    if (!ef && loginLimpo) {
      ef = dados.efetivo.find((e) => String(e.matricula).trim().toLowerCase() === loginLimpo);
    }
    if (!ef && nomeLimpo) {
      ef = dados.efetivo.find((e) => normTexto(e.nome) === nomeLimpo || normTexto(e.nomeCompleto) === nomeLimpo);
    }

    const matriculaFinal = (ef && ef.matricula) || matInformada || '';
    const vtrVinc = matriculaFinal
      ? dados.frota.find((v) => v.composicao.some((c) => String(c.matricula).trim() === String(matriculaFinal).trim()))
      : null;
    const fotoAtual = (ef && ef.foto) ||
      (window.ccoAuth && window.ccoAuth.fotoPorIdentificacao ? window.ccoAuth.fotoPorIdentificacao(matriculaFinal, u.login) : '') || '';

    return {
      login: u.login || '',
      matricula: matriculaFinal,
      nome: (ef && ef.nome) || u.nome || u.login || 'Não identificado',
      nomeCompleto: (ef && ef.nomeCompleto) || u.nomeCompleto || u.nome || u.login || 'Não identificado',
      funcao: (ef && ef.funcao) || '',
      cargo: (ef && ef.cargo) || '',
      perfil: u.perfil || 'operador',
      viatura: vtrVinc ? (vtrVinc.prefixo + ' (' + vtrVinc.setor + ')') : '',
      fotoSnapshot: fotoAtual
    };
  }

  function resolverFotoAuditoriaAoVivo(autor) {
    if (!autor) return '';
    const mat = String(autor.matricula || '').trim();
    const login = String(autor.login || '').trim();
    // 1. Verifica foto atual no Efetivo (caso anexada depois!)
    if (mat) {
      const ef = efetivoPor(mat);
      if (ef && ef.foto) return ef.foto;
    }
    // 2. Verifica se a conta do usuario ganhou matricula ou foto individual depois!
    if (window.ccoAuth && window.ccoAuth.fotoPorIdentificacao) {
      const ft = window.ccoAuth.fotoPorIdentificacao(mat, login);
      if (ft) return ft;
    }
    // 3. Verifica se a conta vinculou uma matricula posteriormente e busca no Efetivo
    if (login && window.ccoAuth && window.ccoAuth.listarUsuarios) {
      const usr = window.ccoAuth.listarUsuarios().find((u) => String(u.login || '').toLowerCase() === login.toLowerCase());
      if (usr) {
        if (usr.matricula) {
          const ef2 = efetivoPor(String(usr.matricula).trim());
          if (ef2 && ef2.foto) return ef2.foto;
        }
        if (usr.foto) return usr.foto;
      }
    }
    return autor.fotoSnapshot || '';
  }

  function abrirDocumentoCongelado(t, tituloPrefixo, voltarAba) {
    const corpo =
      '<div class="bib-det-meta">' +
        '<div><b>PLANTÃO:</b> ' + esc(t.plantao || 'NÃO INFORMADO') + ' · <b>PERÍODO:</b> ' + esc(t.periodoIni) + ' A ' + esc(t.periodoFim) + '</div>' +
        '<div><b>OPERADOR:</b> ' + esc(t.operador || '-') + ' · <b>ENCERRADO EM:</b> ' + esc(t.encerradoEm ? fmt(t.encerradoEm) : '-') + '</div>' +
      '</div>' +
      '<div class="res-abas">' +
        '<button type="button" class="btn btn-mini btn-primario" id="bibTabDoc">Documento Oficial (PDF)</button>' +
        '<button type="button" class="btn btn-mini" id="bibTabTxt">Texto para WhatsApp</button>' +
      '</div>' +
      '<div id="bibPreviaDoc" class="res-previa-doc"></div>' +
      '<textarea class="relatorio-texto oculto" id="bibTexto" readonly>' + esc(t.texto || '') + '</textarea>';

    const botoes = [
      { rotulo: 'Voltar', fn: () => abrirResumo(voltarAba || 'biblioteca') },
      { rotulo: 'Copiar WhatsApp', fn: async () => {
        try { await navigator.clipboard.writeText(t.texto || ''); }
        catch (e) { const el = $('bibTexto'); el.classList.remove('oculto'); el.select(); document.execCommand('copy'); }
        toast('Relatório copiado! Pronto para passar no WhatsApp.');
      } },
      { rotulo: 'Imprimir', fn: async () => {
        const r = await window.ccoAPI.salvarRelatorioPdf(t.htmlDoc, t.nomeArquivo || 'Resumo-Turno-GCM.pdf', true);
        if (r && !r.ok && !r.cancelado) toast('Falha ao imprimir: ' + r.erro, true);
      } },
      { rotulo: 'Baixar PDF (.pdf)', classe: 'btn-primario', fn: async () => {
        toast('Gerando PDF oficial...');
        const r = await window.ccoAPI.salvarRelatorioPdf(t.htmlDoc, t.nomeArquivo || 'Resumo-Turno-GCM.pdf', false);
        if (r && r.ok) toast('PDF gerado: ' + r.caminho);
        else if (r && !r.cancelado) toast('Falha ao gerar PDF: ' + r.erro, true);
      } }
    ];

    abrirModal((tituloPrefixo || 'Turno Arquivado') + ' — ' + (t.plantao || t.dataTurno || ''), corpo, botoes);
    renderPreviaHtmlNoContainer($('bibPreviaDoc'), t.htmlDoc);

    $('bibTabDoc').addEventListener('click', () => {
      $('bibPreviaDoc').classList.remove('oculto');
      $('bibTexto').classList.add('oculto');
      $('bibTabDoc').classList.add('btn-primario');
      $('bibTabTxt').classList.remove('btn-primario');
    });
    $('bibTabTxt').addEventListener('click', () => {
      $('bibPreviaDoc').classList.add('oculto');
      $('bibTexto').classList.remove('oculto');
      $('bibTabTxt').classList.add('btn-primario');
      $('bibTabDoc').classList.remove('btn-primario');
    });
  }

  function abrirTurnoArquivado(turnoId) {
    const t = (dados.turnos || []).find((x) => x.id === turnoId);
    if (!t) { toast('Turno não encontrado na biblioteca.', true); return; }
    abrirDocumentoCongelado(t, 'Turno Arquivado', 'biblioteca');
  }

  function confirmarExclusaoTurno(t) {
    if (ehLeitura()) { avisarLeitura(); return; }
    const autorPrev = resolverAutorAtualParaAuditoria();
    const corpo =
      '<p>Deseja realmente excluir o turno arquivado <b>' + esc(t.plantao || t.dataTurno || 'SEM NOME') + '</b> (' + esc(t.periodoIni) + ' a ' + esc(t.periodoFim) + ')?</p>' +
      '<div class="bib-det-meta">' +
        '<div><b>Responsável por esta exclusão:</b> ' + esc(autorPrev.nomeCompleto) +
          (autorPrev.matricula ? ' · <b>Matrícula:</b> ' + esc(autorPrev.matricula) : ' · <b>Login:</b> ' + esc(autorPrev.login)) + '</div>' +
        '<div class="card-meta" style="margin-top:4px">Se você escolher <b>Sim</b>, esta exclusão será registrada na Auditoria do Administrador com sua matrícula, nome e foto vinculada.</div>' +
      '</div>' +
      '<label for="delMotivoTurno">Motivo da exclusão (opcional)</label>' +
      '<input type="text" id="delMotivoTurno" placeholder="Ex.: Turno lançado duplicado ou correção de período">';

    abrirModal('Confirmar Exclusão de Turno', corpo, [
      { rotulo: 'Não', fn: () => abrirResumo('biblioteca') },
      { rotulo: 'Sim, excluir', classe: 'btn-perigo', fn: async () => {
        const motivo = $('delMotivoTurno') ? $('delMotivoTurno').value.trim() : '';
        const autor = resolverAutorAtualParaAuditoria();
        const regAud = {
          id: 'aud_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6),
          excluidoEm: new Date().toISOString(),
          motivo: motivo,
          autor: autor,
          turno: JSON.parse(JSON.stringify(t))
        };
        dados.auditoriaTurnos = Array.isArray(dados.auditoriaTurnos) ? dados.auditoriaTurnos : [];
        dados.auditoriaTurnos.unshift(regAud);
        dados.turnos = (dados.turnos || []).filter((x) => x.id !== t.id);
        log('Turno arquivado excluído por ' + autor.nomeCompleto + (autor.matricula ? ' (Mat. ' + autor.matricula + ')' : ' [' + autor.login + ']') + ': ' + (t.plantao || t.dataTurno || '') + ' (' + t.periodoIni + ')' + (motivo ? ' | Motivo: ' + motivo : ''));
        await salvarAgora();
        renderTudo();
        abrirResumo('biblioteca');
        toast('Turno excluído. A ação foi registrada na Auditoria do Administrador.');
      } }
    ]);
  }

  function abrirResumo(abaInicial) {
    const souAdmin = ehAdminMestre();
    const modoInicial = (abaInicial === 'auditoria' && souAdmin)
      ? 'auditoria'
      : (abaInicial === 'biblioteca' ? 'biblioteca' : 'atual');
    const hoje = new Date();
    const hojeYmd = hoje.getFullYear() + '-' + p2(hoje.getMonth() + 1) + '-' + p2(hoje.getDate());
    const intPadrao = calcularIntervaloTurno('dia', hojeYmd);
    const pltAt = dados.plantao && dados.plantao.atual;
    const pltPadrao = up((pltAt && pltAt.plantao) || '');
    const opPadrao = pltAt ? formatarAutorCurto(pltAt) : formatarAutorCurto(resolverAutorAtualParaAuditoria());
    const qtdBib = (dados.turnos || []).length;
    const qtdAud = (dados.auditoriaTurnos || []).length;

    const corpo =
      '<div class="res-nav-principal' + (souAdmin ? ' tres-cols' : '') + '">' +
        '<button type="button" class="res-nav-btn' + (modoInicial === 'atual' ? ' ativo' : '') + '" id="resNavAtual">Turno Atual</button>' +
        '<button type="button" class="res-nav-btn' + (modoInicial === 'biblioteca' ? ' ativo' : '') + '" id="resNavBib">Biblioteca de Turnos (' + qtdBib + ')</button>' +
        (souAdmin ? '<button type="button" class="res-nav-btn' + (modoInicial === 'auditoria' ? ' ativo' : '') + '" id="resNavAud">Auditoria de Exclusões (' + qtdAud + ')</button>' : '') +
      '</div>' +

      '<div id="resSecaoAtual"' + (modoInicial !== 'atual' ? ' class="oculto"' : '') + '>' +
        '<div class="res-filtros">' +
          '<div class="grade-2">' +
            '<div><label>Modelo de Turno (evita acumular outros dias)</label>' +
              '<select id="resPreset">' +
                '<option value="dia" selected>Dia selecionado inteiro (00h às 23h59)</option>' +
                '<option value="diurno">Plantão Diurno (07h às 19h)</option>' +
                '<option value="noturno">Plantão Noturno (19h às 07h)</option>' +
                '<option value="24h">Plantão 24h (07h às 07h)</option>' +
                '<option value="custom">Período personalizado</option>' +
              '</select></div>' +
            '<div><label>Data do Turno</label><input type="date" id="resData" value="' + hojeYmd + '"></div>' +
          '</div>' +
          '<div class="grade-2">' +
            '<div><label>Início do período</label><input type="datetime-local" id="resIni" value="' + intPadrao.iniStr + '"></div>' +
            '<div><label>Fim do período</label><input type="datetime-local" id="resFim" value="' + intPadrao.fimStr + '"></div>' +
          '</div>' +
          '<div class="grade-2">' +
            '<div><label>Plantão / Equipe</label><input type="text" id="resPlantao" value="' + esc(pltPadrao) + '" placeholder="EX.: PLANTÃO ALFA"></div>' +
            '<div><label>Operador CCO Responsável (preenchido pela Assunção de Plantão)</label><input type="text" id="resOperador" value="' + esc(opPadrao) + '" placeholder="EX.: GCM SILVA"></div>' +
          '</div>' +
          '<label>Observações Gerais / Passagem de Serviço (opcional)</label>' +
          '<textarea id="resObs" rows="2" placeholder="EX.: SERVIÇO PASSADO SEM ALTERAÇÃO DE MATERIAL E VIATURAS..."></textarea>' +
        '</div>' +
        '<div class="res-abas">' +
          '<button type="button" class="btn btn-mini btn-primario" id="resTabDoc">Prévia do Documento PDF</button>' +
          '<button type="button" class="btn btn-mini" id="resTabTxt">Texto para WhatsApp</button>' +
        '</div>' +
        '<div id="resPreviaDoc" class="res-previa-doc"></div>' +
        '<textarea class="relatorio-texto oculto" id="mRel" readonly></textarea>' +
      '</div>' +

      '<div id="resSecaoBib"' + (modoInicial !== 'biblioteca' ? ' class="oculto"' : '') + '>' +
        '<div class="bib-filtros">' +
          '<input type="search" id="bibBusca" placeholder="Buscar por plantão, operador, viatura, crime, endereço ou palavra...">' +
          '<input type="date" id="bibData" title="Filtrar por data do turno">' +
          '<button type="button" class="btn btn-mini" id="bibLimpar">Todas as datas</button>' +
        '</div>' +
        '<div id="bibLista" class="bib-lista"></div>' +
      '</div>' +

      (souAdmin
        ? '<div id="resSecaoAud"' + (modoInicial !== 'auditoria' ? ' class="oculto"' : '') + '>' +
            '<div class="bib-filtros" style="grid-template-columns:1fr">' +
              '<input type="search" id="audBusca" placeholder="Buscar por nome, matrícula, login, plantão ou motivo...">' +
            '</div>' +
            '<div id="audLista" class="bib-lista"></div>' +
          '</div>'
        : '');

    const lerCfg = () => ({
      ini: $('resIni').value,
      fim: $('resFim').value,
      dataTurno: $('resData').value || hojeYmd,
      plantao: $('resPlantao').value,
      operador: $('resOperador').value,
      obs: $('resObs').value
    });

    const nomeArquivoPdf = () => {
      const dt = ($('resData').value || hojeYmd).replace(/[^0-9-]/g, '');
      const pl = ($('resPlantao').value || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      return 'Resumo-Turno-GCM-' + dt + (pl ? '-' + pl : '') + '.pdf';
    };

    const confirmarEncerramento = () => {
      const cfg = lerCfg();
      const dadosSnap = coletarDadosResumo(cfg);
      const textoSnap = textoResumo(cfg);
      const htmlSnap = htmlDocumentoResumo(cfg);
      const nomePdf = nomeArquivoPdf();

      abrirModal('Encerrar e Arquivar Turno na Biblioteca',
        '<p>Você está prestes a <b>congelar e arquivar</b> este turno na <b>Biblioteca de Turnos</b> (sincronizada na nuvem):</p>' +
        '<div class="bib-det-meta">' +
          '<div><b>PERÍODO:</b> ' + esc(dadosSnap.periodoIni) + ' A ' + esc(dadosSnap.periodoFim) + '</div>' +
          '<div><b>PLANTÃO:</b> ' + esc(dadosSnap.plantao) + ' · <b>OPERADOR:</b> ' + esc(dadosSnap.operador) + '</div>' +
          '<div><b>RESUMO:</b> ' + dadosSnap.op.length + ' VTR(s) em operação · ' + dadosSnap.efetivoEmpenhado + ' integrante(s) · ' + dadosSnap.ocs.length + ' ocorrência(s)</div>' +
        '</div>' +
        '<label class="login-check" style="margin-top:10px">' +
          '<input type="checkbox" id="chkLimparRelatosTurno" checked> ' +
          'Limpar os "Relatos do Chefe" temporários das viaturas para o próximo plantão começar limpo' +
        '</label>' +
        '<p class="card-meta">Depois de arquivado, este turno fica salvo para sempre na Biblioteca de Turnos para você consultar, copiar para o WhatsApp ou baixar o PDF quando quiser.</p>',
        [
          { rotulo: 'Voltar', fn: () => abrirResumo('atual') },
          { rotulo: 'Confirmar e Arquivar Turno', classe: 'btn-primario', fn: async () => {
            const limparRel = $('chkLimparRelatosTurno') && $('chkLimparRelatosTurno').checked;
            const regTurno = {
              id: 'trn_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6),
              encerradoEm: new Date().toISOString(),
              dataTurno: cfg.dataTurno,
              periodoIni: dadosSnap.periodoIni,
              periodoFim: dadosSnap.periodoFim,
              plantao: dadosSnap.plantao,
              operador: dadosSnap.operador,
              obs: dadosSnap.obs,
              nomeArquivo: nomePdf,
              resumoNumeros: {
                totalFrota: dadosSnap.totalFrota,
                emOperacao: dadosSnap.op.length,
                disponiveis: dadosSnap.disp.length,
                manutencao: dadosSnap.man.length,
                baixadas: dadosSnap.bx.length,
                efetivoEmpenhado: dadosSnap.efetivoEmpenhado,
                totalOcorrencias: dadosSnap.ocs.length
              },
              texto: textoSnap,
              htmlDoc: htmlSnap
            };
            dados.turnos = Array.isArray(dados.turnos) ? dados.turnos : [];
            dados.turnos.unshift(regTurno);
            if (limparRel) dados.frota.forEach((v) => { v.relato = RELATO_VAZIO(); });
            log('Turno encerrado e arquivado na Biblioteca: ' + regTurno.plantao + ' (' + regTurno.periodoIni + ' a ' + regTurno.periodoFim + ') | ' + dadosSnap.ocs.length + ' ocorrência(s)');
            await salvarAgora();
            renderTudo();
            abrirResumo('biblioteca');
            toast('Turno encerrado e salvo na Biblioteca de Turnos!');
          } }
        ]
      );
    };

    const botoesAtual = [
      { rotulo: 'Copiar WhatsApp', fn: async () => {
        const texto = textoResumo(lerCfg());
        try { await navigator.clipboard.writeText(texto); }
        catch (e) { const t = $('mRel'); t.value = texto; t.classList.remove('oculto'); t.select(); document.execCommand('copy'); }
        toast('Resumo em CAIXA ALTA copiado! Pronto para colar no WhatsApp.');
      } },
      { rotulo: 'Imprimir', fn: async () => {
        const html = htmlDocumentoResumo(lerCfg());
        const r = await window.ccoAPI.salvarRelatorioPdf(html, nomeArquivoPdf(), true);
        if (r && !r.ok && !r.cancelado) toast('Falha ao imprimir: ' + r.erro, true);
      } },
      { rotulo: 'Baixar PDF (.pdf)', classe: 'btn-primario', fn: async () => {
        toast('Gerando documento PDF oficial da GCM...');
        const html = htmlDocumentoResumo(lerCfg());
        const r = await window.ccoAPI.salvarRelatorioPdf(html, nomeArquivoPdf(), false);
        if (r && r.ok) toast('PDF gerado: ' + r.caminho);
        else if (r && !r.cancelado) toast('Falha ao gerar PDF: ' + r.erro, true);
      } }
    ];
    if (!ehLeitura()) {
      botoesAtual.unshift({
        rotulo: 'Encerrar e Arquivar Turno',
        classe: 'btn-encerrar',
        fn: confirmarEncerramento
      });
    }

    abrirModal('Resumo do Turno & Biblioteca Oficial GCM', corpo, botoesAtual);

    const atualizarRodapeVisivel = (mostrar) => {
      const rod = $('modalRodape');
      if (rod) rod.classList.toggle('oculto', !mostrar);
    };

    const atualizarPrevia = () => {
      const cfg = lerCfg();
      $('mRel').value = textoResumo(cfg);
      renderPreviaHtmlNoContainer($('resPreviaDoc'), htmlDocumentoResumo(cfg));
    };

    const renderBiblioteca = () => {
      const b = normTexto(($('bibBusca') && $('bibBusca').value) || '').trim();
      const dt = ($('bibData') && $('bibData').value) || '';
      const lista = (dados.turnos || []).filter((t) => {
        if (dt && t.dataTurno !== dt) return false;
        if (!b) return true;
        const alvo = normTexto([t.plantao, t.operador, t.dataTurno, t.periodoIni, t.periodoFim, t.obs, t.texto].join(' '));
        return alvo.includes(b);
      });
      $('resNavBib').textContent = 'Biblioteca de Turnos (' + (dados.turnos || []).length + ')';

      if (!lista.length) {
        $('bibLista').innerHTML = '<div class="vazio">' +
          ((dados.turnos || []).length
            ? 'Nenhum turno arquivado encontrado com esse filtro.'
            : 'Nenhum turno arquivado ainda.<br>Abra a aba <b>Turno Atual</b> e clique em <b>Encerrar e Arquivar Turno</b> para salvar o primeiro relatório aqui na biblioteca!') +
          '</div>';
        return;
      }

      $('bibLista').innerHTML = lista.map((t) => {
        const n = t.resumoNumeros || {};
        return '<div class="bib-card">' +
          '<div class="bib-card-topo">' +
            '<div><b>' + esc(t.plantao || 'PLANTÃO SEM NOME') + '</b> · <span class="bib-periodo">' + esc(t.periodoIni) + ' a ' + esc(t.periodoFim) + '</span></div>' +
            '<span class="bib-data-enc">Arquivado em ' + esc(fmt(t.encerradoEm)) + '</span>' +
          '</div>' +
          '<div class="bib-card-meta">Operador: <b>' + esc(t.operador || '-') + '</b></div>' +
          '<div class="bib-badges">' +
            '<span class="badge st-operacao">' + (n.emOperacao || 0) + ' Em Operação</span>' +
            '<span class="badge st-disponivel">' + (n.efetivoEmpenhado || 0) + ' Efetivo</span>' +
            '<span class="badge st-manutencao">' + (n.totalOcorrencias || 0) + ' Ocorrência(s)</span>' +
          '</div>' +
          (t.obs ? '<div class="bib-obs">Obs.: ' + esc(t.obs.slice(0, 180)) + (t.obs.length > 180 ? '...' : '') + '</div>' : '') +
          '<div class="card-acoes">' +
            '<button type="button" class="btn btn-mini btn-primario" data-bib-acao="ver" data-tid="' + esc(t.id) + '">Consultar</button>' +
            '<button type="button" class="btn btn-mini" data-bib-acao="pdf" data-tid="' + esc(t.id) + '">Baixar PDF</button>' +
            '<button type="button" class="btn btn-mini" data-bib-acao="wpp" data-tid="' + esc(t.id) + '">Copiar WhatsApp</button>' +
            '<button type="button" class="btn btn-mini" data-bib-acao="imp" data-tid="' + esc(t.id) + '">Imprimir</button>' +
            (ehLeitura() ? '' : '<button type="button" class="btn btn-mini btn-perigo" data-bib-acao="del" data-tid="' + esc(t.id) + '">Excluir</button>') +
          '</div>' +
        '</div>';
      }).join('');

      $('bibLista').querySelectorAll('[data-bib-acao]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const acao = btn.dataset.bibAcao;
          const tid = btn.dataset.tid;
          const t = (dados.turnos || []).find((x) => x.id === tid);
          if (!t) return;
          if (acao === 'ver') {
            abrirTurnoArquivado(tid);
          } else if (acao === 'wpp') {
            try { await navigator.clipboard.writeText(t.texto || ''); }
            catch (e) { toast('Clique em "Consultar" -> "Texto para WhatsApp" para copiar.', true); return; }
            toast('Relatório do turno copiado! Pronto para enviar no WhatsApp.');
          } else if (acao === 'pdf') {
            toast('Gerando PDF do turno arquivado...');
            const r = await window.ccoAPI.salvarRelatorioPdf(t.htmlDoc, t.nomeArquivo || 'Resumo-Turno-GCM.pdf', false);
            if (r && r.ok) toast('PDF gerado: ' + r.caminho);
            else if (r && !r.cancelado) toast('Falha ao gerar PDF: ' + r.erro, true);
          } else if (acao === 'imp') {
            const r = await window.ccoAPI.salvarRelatorioPdf(t.htmlDoc, t.nomeArquivo || 'Resumo-Turno-GCM.pdf', true);
            if (r && !r.ok && !r.cancelado) toast('Falha ao imprimir: ' + r.erro, true);
          } else if (acao === 'del') {
            confirmarExclusaoTurno(t);
          }
        });
      });
    };

    const renderAuditoria = () => {
      if (!souAdmin || !$('audLista')) return;
      const b = normTexto(($('audBusca') && $('audBusca').value) || '').trim();
      const todos = dados.auditoriaTurnos || [];
      if ($('resNavAud')) $('resNavAud').textContent = 'Auditoria de Exclusões (' + todos.length + ')';

      const lista = todos.filter((reg) => {
        if (!b) return true;
        const a = reg.autor || {};
        const t = reg.turno || {};
        const alvo = normTexto([a.nomeCompleto, a.nome, a.matricula, a.login, a.viatura, reg.motivo, t.plantao, t.periodoIni, t.periodoFim].join(' '));
        return alvo.includes(b);
      });

      if (!lista.length) {
        $('audLista').innerHTML = '<div class="vazio">' +
          (todos.length ? 'Nenhum registro de exclusão encontrado com esse filtro.' : 'Nenhuma exclusão de turno registrada até o momento.') +
          '</div>';
        return;
      }

      $('audLista').innerHTML = lista.map((reg) => {
        const a = reg.autor || {};
        const t = reg.turno || {};
        const foto = resolverFotoAuditoriaAoVivo(a);
        const fotoHtml = foto
          ? '<img class="aud-foto clicavel" src="' + esc(foto) + '" alt="" data-aud-zoom="' + esc(reg.id) + '" title="Clique para ampliar">'
          : '<div class="aud-foto sem-foto">' + esc(iniciais({ nomeCompleto: a.nomeCompleto || a.nome || a.login })) + '</div>';
        const n = t.resumoNumeros || {};
        return '<div class="aud-card">' +
          '<div class="aud-topo">' +
            fotoHtml +
            '<div class="aud-autor-info">' +
              '<div class="aud-autor-nome">' + esc(up(a.nomeCompleto || a.nome || 'NÃO IDENTIFICADO')) +
                ' <span class="badge st-baixada">EXCLUIU TURNO</span></div>' +
              '<div class="aud-linha"><b>Matrícula:</b> ' + esc(a.matricula || 'Não vinculada') +
                ' · <b>Nome de Guerra:</b> ' + esc(up(a.nome || '-')) +
                ' · <b>Login:</b> ' + esc(a.login || '-') + '</div>' +
              (a.funcao || a.cargo || a.viatura
                ? '<div class="aud-linha">' +
                    (a.funcao ? '<b>Função:</b> ' + esc(a.funcao) : '') +
                    (a.cargo ? ' · <b>Cargo:</b> ' + esc(a.cargo) : '') +
                    (a.viatura ? ' · <b>Viatura vinculada:</b> ' + esc(a.viatura) : '') +
                  '</div>'
                : '') +
              '<div class="aud-linha"><b>Excluído em:</b> ' + esc(fmt(reg.excluidoEm)) + '</div>' +
              (reg.motivo ? '<div class="aud-motivo"><b>Motivo informado:</b> ' + esc(reg.motivo) + '</div>' : '') +
            '</div>' +
          '</div>' +
          '<div class="aud-turno-resumo">' +
            '<b>Turno excluído:</b> ' + esc(t.plantao || 'PLANTÃO SEM NOME') + ' · ' + esc(t.periodoIni || '-') + ' a ' + esc(t.periodoFim || '-') +
            ' · Operador original: ' + esc(t.operador || '-') + ' · ' + (n.totalOcorrencias || 0) + ' ocorrência(s)' +
          '</div>' +
          '<div class="card-acoes">' +
            (t.htmlDoc ? '<button type="button" class="btn btn-mini btn-primario" data-aud-acao="ver" data-aid="' + esc(reg.id) + '">Consultar turno excluído</button>' : '') +
            (t.id ? '<button type="button" class="btn btn-mini" data-aud-acao="restaurar" data-aid="' + esc(reg.id) + '">Restaurar turno</button>' : '') +
            '<label class="btn btn-mini" style="margin:0;cursor:pointer">' + (foto ? 'Trocar foto do autor' : 'Anexar foto do autor') +
              '<input type="file" accept="image/*" class="oculto-input" data-aud-foto="' + esc(reg.id) + '">' +
            '</label>' +
            '<button type="button" class="btn btn-mini btn-perigo" data-aud-acao="apagar" data-aid="' + esc(reg.id) + '">Apagar registro</button>' +
          '</div>' +
        '</div>';
      }).join('');

      $('audLista').querySelectorAll('[data-aud-acao]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const acao = btn.dataset.audAcao;
          const aid = btn.dataset.aid;
          const reg = (dados.auditoriaTurnos || []).find((x) => x.id === aid);
          if (!reg) return;
          if (acao === 'ver' && reg.turno) {
            abrirDocumentoCongelado(reg.turno, 'Turno Excluído (Auditoria)', 'auditoria');
          } else if (acao === 'restaurar' && reg.turno) {
            if (!(await confirmar('Restaurar o turno "' + (reg.turno.plantao || reg.turno.dataTurno) + '" de volta para a Biblioteca de Turnos?', 'Sim, restaurar', 'Não'))) return;
            dados.turnos = Array.isArray(dados.turnos) ? dados.turnos : [];
            if (!dados.turnos.some((x) => x.id === reg.turno.id)) {
              dados.turnos.unshift(JSON.parse(JSON.stringify(reg.turno)));
            }
            log('Administrador restaurou turno da auditoria para a Biblioteca: ' + (reg.turno.plantao || reg.turno.dataTurno));
            await salvarAgora();
            renderTudo();
            abrirResumo('biblioteca');
            toast('Turno restaurado para a Biblioteca de Turnos!');
          } else if (acao === 'apagar') {
            if (!(await confirmar('Apagar este registro da Auditoria de Exclusões permanentemente?', 'Sim, apagar', 'Não'))) return;
            dados.auditoriaTurnos = (dados.auditoriaTurnos || []).filter((x) => x.id !== aid);
            await salvarAgora();
            renderTudo();
            abrirResumo('auditoria');
            toast('Registro removido da Auditoria.');
          }
        });
      });

      $('audLista').querySelectorAll('[data-aud-zoom]').forEach((imgEl) => {
        imgEl.addEventListener('click', () => {
          const reg = (dados.auditoriaTurnos || []).find((x) => x.id === imgEl.dataset.audZoom);
          if (!reg || !reg.autor || !window.ccoAuth || !window.ccoAuth.abrirZoomFoto) return;
          const ft = resolverFotoAuditoriaAoVivo(reg.autor);
          window.ccoAuth.abrirZoomFoto(ft, reg.autor.nomeCompleto || reg.autor.nome, 'Matrícula: ' + (reg.autor.matricula || 'não informada') + ' | Login: ' + (reg.autor.login || '-'));
        });
      });

      $('audLista').querySelectorAll('[data-aud-foto]').forEach((inp) => {
        inp.addEventListener('change', async () => {
          const arq = inp.files && inp.files[0];
          if (!arq) return;
          const aid = inp.dataset.audFoto;
          const reg = (dados.auditoriaTurnos || []).find((x) => x.id === aid);
          if (!reg || !reg.autor) return;
          try {
            const dataUrl = await redimensionarFoto(arq);
            reg.autor.fotoSnapshot = dataUrl;
            // Salva individualmente vinculando com a matricula/login e Efetivo/Frota
            if (window.ccoAuth && window.ccoAuth.salvarFotoIndividual) {
              await window.ccoAuth.salvarFotoIndividual(reg.autor.matricula, reg.autor.login, dataUrl);
            }
            if (reg.autor.matricula) {
              const ef = efetivoPor(reg.autor.matricula);
              if (ef) ef.foto = dataUrl;
            }
            await salvarAgora();
            renderTudo();
            renderAuditoria();
            toast('Foto individual anexada e vinculada ao cadastro!');
          } catch (e) {
            toast(e.message, true);
          }
        });
      });
    };

    const trocarAbaPrincipal = (qual) => {
      const emAtual = qual === 'atual';
      const emBib = qual === 'biblioteca';
      const emAud = qual === 'auditoria' && souAdmin;
      $('resNavAtual').classList.toggle('ativo', emAtual);
      $('resNavBib').classList.toggle('ativo', emBib);
      if ($('resNavAud')) $('resNavAud').classList.toggle('ativo', emAud);
      $('resSecaoAtual').classList.toggle('oculto', !emAtual);
      $('resSecaoBib').classList.toggle('oculto', !emBib);
      if ($('resSecaoAud')) $('resSecaoAud').classList.toggle('oculto', !emAud);
      atualizarRodapeVisivel(emAtual);
      if (emBib) renderBiblioteca();
      else if (emAud) renderAuditoria();
      else atualizarPrevia();
    };

    $('resNavAtual').addEventListener('click', () => trocarAbaPrincipal('atual'));
    $('resNavBib').addEventListener('click', () => trocarAbaPrincipal('biblioteca'));
    if ($('resNavAud')) $('resNavAud').addEventListener('click', () => trocarAbaPrincipal('auditoria'));

    const aplicarPreset = () => {
      const pr = $('resPreset').value;
      if (pr !== 'custom') {
        const iv = calcularIntervaloTurno(pr, $('resData').value);
        $('resIni').value = iv.iniStr;
        $('resFim').value = iv.fimStr;
      }
      const pIni = $('resIni').value ? new Date($('resIni').value).getTime() : 0;
      const pFim = $('resFim').value ? new Date($('resFim').value).getTime() + 59999 : Date.now();
      const pls = plantoesNoIntervalo(pIni, pFim);
      if (pls.length) {
        const ult = pls[pls.length - 1];
        $('resOperador').value = formatarAutorCurto(ult);
        if (ult.plantao) $('resPlantao').value = up(ult.plantao);
      }
      atualizarPrevia();
    };

    $('resPreset').addEventListener('change', aplicarPreset);
    $('resData').addEventListener('change', aplicarPreset);
    ['resIni', 'resFim'].forEach((id) => $(id).addEventListener('change', () => { $('resPreset').value = 'custom'; atualizarPrevia(); }));
    ['resPlantao', 'resOperador', 'resObs'].forEach((id) => $(id).addEventListener('input', atualizarPrevia));

    $('resTabDoc').addEventListener('click', () => {
      $('resPreviaDoc').classList.remove('oculto');
      $('mRel').classList.add('oculto');
      $('resTabDoc').classList.add('btn-primario');
      $('resTabTxt').classList.remove('btn-primario');
    });
    $('resTabTxt').addEventListener('click', () => {
      $('resPreviaDoc').classList.add('oculto');
      $('mRel').classList.remove('oculto');
      $('resTabTxt').classList.add('btn-primario');
      $('resTabDoc').classList.remove('btn-primario');
    });

    $('bibBusca').addEventListener('input', renderBiblioteca);
    $('bibData').addEventListener('change', renderBiblioteca);
    $('bibLimpar').addEventListener('click', () => { $('bibBusca').value = ''; $('bibData').value = ''; renderBiblioteca(); });
    if ($('audBusca')) $('audBusca').addEventListener('input', renderAuditoria);

    trocarAbaPrincipal(modoInicial);
  }

  // ================= Backup de Segurança da Informação (Exclusivo Administrador) =================
  function calcularStatusBackup() {
    const info = (dados && dados.config && dados.config.backupInfo)
      ? dados.config.backupInfo
      : { frequenciaDias: 7, ultimoEm: null, ultimoPor: '', ultimoArquivo: '', ultimoHash: '', historico: [] };
    const freq = Number(info.frequenciaDias) || 7;
    if (!info.ultimoEm) {
      return {
        nivel: 'nunca',
        freq,
        diasPassados: null,
        diasAtraso: null,
        proximoEm: null,
        resumoCurto: 'Nenhum backup realizado ainda',
        textoBanner: 'SEGURANÇA DA INFORMAÇÃO (ADMIN): Nenhum backup de segurança foi exportado ainda. Faça a primeira cópia completa (meta: a cada ' + freq + ' dia' + (freq > 1 ? 's' : '') + ').'
      };
    }
    const ultMs = new Date(info.ultimoEm).getTime();
    if (!isFinite(ultMs)) {
      return {
        nivel: 'nunca',
        freq,
        diasPassados: null,
        diasAtraso: null,
        proximoEm: null,
        resumoCurto: 'Nenhum backup realizado ainda',
        textoBanner: 'SEGURANÇA DA INFORMAÇÃO (ADMIN): Nenhum backup de segurança foi exportado ainda.'
      };
    }
    const msDia = 86400000;
    const diffMs = Math.max(0, Date.now() - ultMs);
    const diasPassados = Math.floor(diffMs / msDia);
    const proximoMs = ultMs + freq * msDia;
    const proximoEm = new Date(proximoMs).toISOString();

    if (diffMs >= freq * msDia) {
      const diasAtraso = Math.max(1, Math.floor((Date.now() - proximoMs) / msDia) + (Date.now() > proximoMs ? 0 : 0));
      const atrasoReal = Math.floor((Date.now() - proximoMs) / msDia);
      const atrasoTxt = atrasoReal <= 0 ? 'VENCIDO HOJE' : ('ATRASADO HÁ ' + atrasoReal + ' DIA' + (atrasoReal > 1 ? 'S' : ''));
      return {
        nivel: 'atrasado',
        freq,
        diasPassados,
        diasAtraso: atrasoReal,
        proximoEm,
        resumoCurto: atrasoTxt,
        textoBanner: 'ALERTA DE BACKUP (ADMIN): Backup ' + atrasoTxt + ' (último em ' + fmt(info.ultimoEm).slice(0, 16) +
          (info.ultimoPor ? ' por ' + info.ultimoPor : '') + ' · meta: a cada ' + freq + ' dia' + (freq > 1 ? 's' : '') + '). Exporte uma nova cópia de segurança.'
      };
    }

    const diasRest = Math.max(1, Math.ceil((proximoMs - Date.now()) / msDia));
    return {
      nivel: 'em_dia',
      freq,
      diasPassados,
      diasAtraso: 0,
      proximoEm,
      resumoCurto: 'Em dia (próximo em ' + diasRest + ' dia' + (diasRest > 1 ? 's' : '') + ')',
      textoBanner: ''
    };
  }

  function verificarAlertaBackupAdmin() {
    const banner = $('alertaBackupBanner');
    const txtEl = $('alertaBackupTexto');
    const btnBkp = $('btnBackup');
    if (!dados) return;

    if (!ehAdminMestre()) {
      if (banner) banner.classList.add('oculto');
      return;
    }

    const st = calcularStatusBackup();
    if (btnBkp) {
      btnBkp.classList.remove('btn-alerta-pend', 'btn-alerta-backup-crit');
      if (st.nivel === 'nunca') {
        btnBkp.textContent = 'Backup de Segurança (Pendente)';
        btnBkp.classList.add('btn-alerta-pend');
      } else if (st.nivel === 'atrasado') {
        btnBkp.textContent = 'Backup (' + (st.diasAtraso > 0 ? 'ATRASADO ' + st.diasAtraso + 'd' : 'VENCIDO') + ')';
        btnBkp.classList.add('btn-alerta-backup-crit');
      } else {
        btnBkp.textContent = 'Backup de Segurança (Em dia)';
      }
    }

    if (!banner || !txtEl) return;
    if (st.nivel === 'em_dia' || Date.now() < alertaBackupSilenciadoAte) {
      banner.classList.add('oculto');
      return;
    }

    txtEl.textContent = st.textoBanner;
    banner.className = 'alerta-backup-banner btn-admin-so ' + (st.nivel === 'atrasado' ? 'critico' : 'pendente');
  }

  function gerarPayloadBackupParaHash(pacote) {
    return JSON.stringify({
      config: pacote.config || {},
      frota: pacote.frota || [],
      efetivo: pacote.efetivo || [],
      ocorrencias: pacote.ocorrencias || [],
      historico: pacote.historico || [],
      plantao: pacote.plantao || {},
      turnos: pacote.turnos || [],
      auditoriaTurnos: pacote.auditoriaTurnos || []
    });
  }

  function calcularSeloIntegridadeBackup(pacote) {
    const raw = gerarPayloadBackupParaHash(pacote);
    if (window.ccoAuth && typeof window.ccoAuth.gerarProtocolo === 'function') {
      return window.ccoAuth.gerarProtocolo('BKP|' + raw.length + '|' + raw);
    }
    return 'CCO-BKP-' + raw.length.toString(36).toUpperCase();
  }

  async function abrirConfirmacaoRestaurarBackup(pacoteImportado, nomeArquivo) {
    if (!ehAdminMestre()) {
      avisarMestre();
      return;
    }
    const meta = (pacoteImportado && pacoteImportado.backupMeta) ? pacoteImportado.backupMeta : null;
    let statusIntegridade = '<span class="badge st-manutencao">BACKUP LEGADO (SEM SELO SHA-256)</span>';
    let avisoCorrompido = '';
    if (meta && meta.integridadeSha256) {
      const calc = calcularSeloIntegridadeBackup(pacoteImportado);
      if (calc === meta.integridadeSha256) {
        statusIntegridade = '<span class="badge st-operacao">INTEGRIDADE SHA-256 VERIFICADA</span>';
      } else {
        statusIntegridade = '<span class="badge st-baixada">ATENÇÃO: ARQUIVO ALTERADO APÓS EXPORTAÇÃO</span>';
        avisoCorrompido = '<div class="aviso-saida-operador" style="border-color:var(--vermelho)"><b>Cuidado:</b> O selo de integridade deste arquivo não confere com o original (pode ter sido editado manualmente ou corrompido). Só restaure se tiver certeza da origem.</div>';
      }
    }

    const qFrota = Array.isArray(pacoteImportado.frota) ? pacoteImportado.frota.length : 0;
    const qEf = Array.isArray(pacoteImportado.efetivo) ? pacoteImportado.efetivo.length : 0;
    const qOc = Array.isArray(pacoteImportado.ocorrencias) ? pacoteImportado.ocorrencias.length : 0;
    const qTrn = Array.isArray(pacoteImportado.turnos) ? pacoteImportado.turnos.length : 0;
    const qPlt = (pacoteImportado.plantao && Array.isArray(pacoteImportado.plantao.historico)) ? pacoteImportado.plantao.historico.length : 0;

    const corpo =
      '<div class="usr-secao">' +
        '<h3>Prévia do Arquivo Selecionado</h3>' +
        '<div class="aud-linha"><b>Arquivo:</b> ' + esc(nomeArquivo || '-') + ' ' + statusIntegridade + '</div>' +
        (meta && meta.geradoEm ? '<div class="aud-linha"><b>Gerado em:</b> ' + esc(fmt(meta.geradoEm)) + ' · <b>Por:</b> ' + esc(meta.geradoPor || '-') + '</div>' : '') +
        (meta && meta.integridadeSha256 ? '<div class="aud-linha"><b>Selo SHA-256:</b> <code>' + esc(meta.integridadeSha256) + '</code></div>' : '') +
        '<div class="aud-linha" style="margin-top:6px"><b>Conteúdo:</b> ' + qFrota + ' viatura(s) · ' + qEf + ' integrante(s) · ' + qOc + ' ocorrência(s) · ' + qTrn + ' turno(s) arquivado(s) · ' + qPlt + ' plantão(ões)</div>' +
      '</div>' +
      avisoCorrompido +
      '<div class="aviso-saida-operador">' +
        '<b>AÇÃO CRÍTICA — SUBSTITUIÇÃO TOTAL DA BASE</b>' +
        '<div>Restaurar este backup substituirá TODOS os dados atuais na nuvem Firebase e neste aparelho. Para segurança da informação, confirme sua senha de Administrador abaixo.</div>' +
      '</div>' +
      '<label for="bkpRestSenha">Confirme sua senha de Administrador (obrigatório)</label>' +
      '<input type="password" id="bkpRestSenha" placeholder="Digite sua senha pessoal de Administrador">' +
      '<div id="bkpRestErro" class="motivo" style="margin-top:6px"></div>';

    abrirModal('Confirmar Restauração de Backup (Admin)', corpo, [
      { rotulo: 'Cancelar', fn: () => abrirBackup() },
      {
        rotulo: 'Restaurar Backup Agora',
        classe: 'btn-perigo',
        fn: async () => {
          const err = $('bkpRestErro');
          const senha = $('bkpRestSenha') ? $('bkpRestSenha').value : '';
          if (!senha) { err.textContent = 'Digite sua senha de Administrador para autorizar a restauração.'; return; }
          if (window.ccoAuth && window.ccoAuth.verificarSenhaAtual && !window.ccoAuth.verificarSenhaAtual(senha)) {
            err.textContent = 'Senha incorreta. Restauração bloqueada.';
            $('bkpRestSenha').select();
            return;
          }
          const limpo = Object.assign({}, pacoteImportado);
          delete limpo.backupMeta;
          dados = normalizar(limpo);
          Object.keys(marcadores).forEach((id) => { if (mapa) mapa.removeLayer(marcadores[id]); delete marcadores[id]; });
          const autor = formatarAutorCurto(resolverAutorAtualParaAuditoria());
          log('RESTAURAÇÃO DE BACKUP (ADMIN): ' + autor + ' restaurou ' + nomeArquivo + ' (' + qFrota + ' VTRs, ' + qEf + ' efetivo, ' + qOc + ' ocorrências).');
          if (mapa) mapa.setView([dados.config.lat, dados.config.lon], dados.config.zoom);
          await salvarAgora();
          iniciarGps();
          fecharModal();
          renderTudo();
          toast('Backup restaurado com sucesso na nuvem e neste aparelho!');
        }
      }
    ]);
  }

  async function abrirBackup() {
    if (!ehAdminMestre()) {
      avisarMestre();
      return;
    }
    const caminho = await window.ccoAPI.caminhoDados();
    const info = dados.config.backupInfo;
    const st = calcularStatusBackup();

    const badgeSt = st.nivel === 'em_dia'
      ? '<span class="badge st-operacao">EM DIA</span>'
      : (st.nivel === 'atrasado'
        ? '<span class="badge st-baixada">' + esc(st.resumoCurto) + '</span>'
        : '<span class="badge st-manutencao">PENDENTE — NUNCA REALIZADO</span>');

    const hist = Array.isArray(info.historico) ? info.historico : [];
    const histHtml = hist.length
      ? hist.slice(0, 8).map((h) =>
          '<div class="hist-item">' +
            '<span class="data">' + esc(fmt(h.em)) + '</span> · <b>' + esc(h.por || '-') + '</b> · ' +
            esc(h.arquivo || 'backup.json') +
            (h.hash ? ' · <code>' + esc(h.hash) + '</code>' : '') +
            (h.resumo ? ' (' + esc(h.resumo) + ')' : '') +
          '</div>'
        ).join('')
      : '<div class="card-meta">Nenhum backup registrado ainda neste banco.</div>';

    const corpo =
      '<div class="usr-secao">' +
        '<h3>Status de Segurança da Informação ' + badgeSt + '</h3>' +
        '<div class="aud-linha"><b>Armazenamento ativo:</b> ' + esc(caminho) + '</div>' +
        '<div class="aud-linha"><b>Último backup completo:</b> ' + (info.ultimoEm ? esc(fmt(info.ultimoEm)) + ' (por ' + esc(info.ultimoPor || 'Admin') + ')' : 'Ainda não realizado') + '</div>' +
        (info.ultimoHash ? '<div class="aud-linha"><b>Último selo de integridade (SHA-256):</b> <code>' + esc(info.ultimoHash) + '</code></div>' : '') +
        (st.proximoEm ? '<div class="aud-linha"><b>Próximo backup recomendado até:</b> ' + esc(fmt(st.proximoEm).slice(0, 16)) + ' (' + esc(st.resumoCurto) + ')</div>' : '') +
        '<div class="aud-linha" style="margin-top:6px"><b>O que entra neste backup completo:</b> ' +
          dados.frota.length + ' viatura(s) · ' + dados.efetivo.length + ' integrante(s) · ' +
          dados.ocorrencias.length + ' ocorrência(s) · ' + (dados.turnos || []).length + ' turno(s) da Biblioteca · ' +
          ((dados.plantao && dados.plantao.historico) ? dados.plantao.historico.length : 0) + ' assunção(ões) de plantão · ' +
          (dados.auditoriaTurnos || []).length + ' auditoria(s) · Setores e GPS.</div>' +
      '</div>' +

      '<div class="usr-secao">' +
        '<h3>Política de Avisos de Backup (Exclusivo para Administradores)</h3>' +
        '<p class="card-meta">Escolha de quantos em quantos dias o CCO deve avisar automaticamente qualquer Administrador logado quando o backup vencer:</p>' +
        '<div class="grade-2" style="align-items:end">' +
          '<div><label for="bkpFreqDias">Frequência recomendada</label>' +
            '<select id="bkpFreqDias">' +
              '<option value="1"' + (info.frequenciaDias === 1 ? ' selected' : '') + '>Diário (a cada 24h — alta movimentação)</option>' +
              '<option value="3"' + (info.frequenciaDias === 3 ? ' selected' : '') + '>A cada 3 dias (movimentação intensa)</option>' +
              '<option value="7"' + (info.frequenciaDias === 7 ? ' selected' : '') + '>Semanal — a cada 7 dias (Recomendado)</option>' +
              '<option value="15"' + (info.frequenciaDias === 15 ? ' selected' : '') + '>Quinzenal (a cada 15 dias)</option>' +
              '<option value="30"' + (info.frequenciaDias === 30 ? ' selected' : '') + '>Mensal (a cada 30 dias)</option>' +
            '</select></div>' +
          '<div><button type="button" class="btn btn-mini btn-primario" id="btnSalvarFreqBackup" style="width:100%;padding:8px">Salvar política de aviso</button></div>' +
        '</div>' +
      '</div>' +

      '<div class="usr-secao">' +
        '<h3>Boas Práticas — Regra de Ouro 3-2-1</h3>' +
        '<div class="card-meta" style="line-height:1.45">' +
          '<b>3 cópias dos dados:</b> 1 na nuvem (Firebase automático) + 1 no computador da base + 1 cópia externa.<br>' +
          '<b>2 mídias diferentes:</b> computador da base e um pen drive criptografado ou pasta restrita no Google Drive da corporação.<br>' +
          '<b>1 cópia fora do local:</b> evita perda total em caso de pane elétrica, roubo ou defeito no computador do CCO.' +
        '</div>' +
      '</div>' +

      '<div class="usr-secao">' +
        '<h3>Histórico dos Últimos Backups (' + hist.length + ')</h3>' +
        '<div class="bkp-hist-lista">' + histHtml + '</div>' +
      '</div>';

    abrirModal('Central de Backup e Segurança da Informação (Admin)', corpo, [
      { rotulo: 'Fechar', fn: fecharModal },
      {
        rotulo: 'Importar / Restaurar (com senha)',
        fn: async () => {
          if (!ehAdminMestre()) { avisarMestre(); return; }
          const r = await window.ccoAPI.importarBackup();
          if (!r.ok) { if (!r.cancelado) toast(r.erro, true); return; }
          if (!r.dados || !Array.isArray(r.dados.frota) || !Array.isArray(r.dados.efetivo)) {
            toast('Arquivo não é um backup válido do CCO.', true);
            return;
          }
          abrirConfirmacaoRestaurarBackup(r.dados, r.caminho);
        }
      },
      {
        rotulo: 'Exportar Backup Completo (.json)',
        classe: 'btn-primario',
        fn: async () => {
          if (!ehAdminMestre()) { avisarMestre(); return; }
          await salvarAgora();
          const agoraIso = new Date().toISOString();
          const autor = formatarAutorCurto(resolverAutorAtualParaAuditoria());
          const resumoCont = dados.frota.length + ' VTRs · ' + dados.efetivo.length + ' Efetivo · ' + dados.ocorrencias.length + ' Ocorr. · ' + (dados.turnos || []).length + ' Turnos';
          const pacoteExport = JSON.parse(JSON.stringify(dados));
          const seloSha = calcularSeloIntegridadeBackup(pacoteExport);
          pacoteExport.backupMeta = {
            sistema: 'CCO Viaturas — GCM Valparaíso de Goiás',
            versaoBackup: 2,
            geradoEm: agoraIso,
            geradoPor: autor,
            integridadeSha256: seloSha,
            resumoContagens: resumoCont
          };
          const r = await window.ccoAPI.exportarBackup(pacoteExport);
          if (r.ok) {
            dados.config.backupInfo.ultimoEm = agoraIso;
            dados.config.backupInfo.ultimoPor = autor;
            dados.config.backupInfo.ultimoArquivo = r.caminho;
            dados.config.backupInfo.ultimoHash = seloSha;
            dados.config.backupInfo.historico = Array.isArray(dados.config.backupInfo.historico) ? dados.config.backupInfo.historico : [];
            dados.config.backupInfo.historico.unshift({
              em: agoraIso,
              por: autor,
              arquivo: r.caminho,
              hash: seloSha,
              resumo: resumoCont
            });
            if (dados.config.backupInfo.historico.length > 30) dados.config.backupInfo.historico.length = 30;
            alertaBackupSilenciadoAte = 0;
            log('BACKUP DE SEGURANÇA (ADMIN): ' + autor + ' exportou ' + r.caminho + ' | Selo: ' + seloSha + ' (' + resumoCont + ')');
            await salvarAgora();
            verificarAlertaBackupAdmin();
      atualizarBannerGpsTransmissao();
      verificarAlertaPerimetroValparaiso();
      atualizarIndicador();
            abrirBackup();
            toast('Backup completo salvo com selo SHA-256 (' + seloSha + ')!');
          } else if (!r.cancelado) {
            toast('Falha ao exportar: ' + r.erro, true);
          }
        }
      }
    ]);

    if ($('btnSalvarFreqBackup')) {
      $('btnSalvarFreqBackup').addEventListener('click', async () => {
        const novaFreq = Number($('bkpFreqDias').value) || 7;
        dados.config.backupInfo.frequenciaDias = novaFreq;
        alertaBackupSilenciadoAte = 0;
        log('POLÍTICA DE BACKUP (ADMIN): Periodicidade de aviso definida para a cada ' + novaFreq + ' dia(s).');
        await salvarAgora();
        verificarAlertaBackupAdmin();
        abrirBackup();
        toast('Política de aviso de backup salva: a cada ' + novaFreq + ' dia(s).');
      });
    }
  }

  // ================= Configurações: mapa e setores =================
  function abrirConfigMapa() {
    if (!ehAdminMestre()) { avisarMestre(); return; }
    const c = dados.config;
    abrirModal('Mapa e Setores',
      '<div class="grade-2"><div><label>Latitude central</label><input type="number" step="any" id="cLat" value="' + c.lat + '"></div>' +
      '<div><label>Longitude central</label><input type="number" step="any" id="cLon" value="' + c.lon + '"></div></div>' +
      '<label>Zoom padrão (1 a 19)</label><input type="number" min="1" max="19" id="cZoom" value="' + c.zoom + '">' +
      '<label>Setores (um por linha: Setor 01, Setor 02, Setor 03...)</label><textarea id="cSetores" rows="6">' + esc(c.setores.join('\n')) + '</textarea>' +
      '<label>Chave Google Maps Places API (opcional — deixe em branco para usar busca gratuita automática)</label>' +
      '<input type="text" id="cGKey" value="' + esc(c.googleMapsKey || '') + '" placeholder="AIza... (opcional)">' +
      '<p class="card-meta">Padrão: Valparaíso de Goiás - GO. Sem chave Google, o sistema já busca endereços gratuitamente estilo Uber via OpenStreetMap + ViaCEP.</p><div class="motivo" id="mErro"></div>',
      [{ rotulo: 'Restaurar Valparaíso de Goiás', fn: () => { $('cLat').value = CENTRO.lat; $('cLon').value = CENTRO.lon; $('cZoom').value = CENTRO.zoom; } },
        { rotulo: 'Salvar', classe: 'btn-primario', fn: () => {
          const lat = Number($('cLat').value), lon = Number($('cLon').value), zoom = Math.round(Number($('cZoom').value));
          const setores = Array.from(new Set($('cSetores').value.split('\n').map((s) => s.trim()).filter(Boolean)));
          if (!isFinite(lat) || !isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) { erroInline('Latitude/longitude inválidas.'); return; }
          if (!(zoom >= 1 && zoom <= 19)) { erroInline('Zoom deve estar entre 1 e 19.'); return; }
          if (!setores.length) { erroInline('Informe pelo menos um setor.'); return; }
          dados.config.lat = lat; dados.config.lon = lon; dados.config.zoom = zoom; dados.config.setores = setores;
          dados.config.googleMapsKey = ($('cGKey') ? $('cGKey').value.trim() : '');
          if (mapa) mapa.setView([lat, lon], zoom);
          log('Configurações do mapa/setores atualizadas (' + setores.length + ' setores)');
          salvar(); fecharModal(); renderTudo();
        } }]);
  }

  // ================= Ocorrências: checklist de condutas, mapa criminal e trajeto =================
  const OUTROS_CAT = 'Outros / não classificado';
  const FAIXAS = [['Madrugada (00h-06h)', 0, 6], ['Manhã (06h-12h)', 6, 12], ['Tarde (12h-18h)', 12, 18], ['Noite (18h-24h)', 18, 24]];
  const RESULTADOS = ['Resolvida', 'Encaminhada à Polícia', 'Em andamento', 'Sem alteração'];
  const PALETA = ['#ff6b6b', '#ffd43b', '#4dabf7', '#69db7c', '#da77f2', '#ffa94d', '#38d9a9', '#f783ac'];
  const CATALOGO_PADRAO = [
    { categoria: 'Competências Próprias da Guarda Municipal (Lei 13.022/2014)', itens: [
      'Proteção de bens, serviços, logradouros e instalações municipais (art. 4º)',
      'Patrulhamento preventivo e comunitário em área pública (art. 5º, III)',
      'Ronda Escolar / proteção em escola ou creche municipal (art. 5º, XVIII)',
      'Invasão, depredação ou furto em próprio municipal (escola, posto de saúde, praça)',
      'Apoio à fiscalização de trânsito e segurança viária municipal (art. 5º, VI)',
      'Apoio à fiscalização de posturas municipais / comércio irregular',
      'Proteção ao patrimônio ecológico, histórico, cultural e ambiental (art. 5º, VII)',
      'Segurança em eventos públicos, feiras e aglomerações (art. 5º, XVII)',
      'Encaminhamento ao delegado de polícia em flagrante delito (art. 5º, XIV)',
      'Preservação de local de crime até chegada da perícia / polícia (art. 5º, XIV)',
      'Apoio à Defesa Civil em calamidade, alagamento ou risco estrutural'
    ] },
    { categoria: 'Violência Doméstica e Familiar (Lei Maria da Penha — Lei 11.340/06)', itens: [
      'Violência física contra a mulher / lesão corporal doméstica (art. 129, §9º e §13 CP)',
      'Violência psicológica contra a mulher (art. 147-B CP)',
      'Ameaça em contexto doméstico ou familiar (art. 147 CP)',
      'Violência moral ou patrimonial contra a mulher (Lei 11.340/06, art. 7º)',
      'Violência sexual em contexto doméstico ou familiar',
      'Descumprimento de medida protetiva de urgência (Lei 11.340/06, art. 24-A)',
      'Feminicídio consumado ou tentado (art. 121-A CP)',
      'Patrulha Maria da Penha: visita, fiscalização ou acompanhamento de medida protetiva'
    ] },
    { categoria: 'Crimes contra a Pessoa — Vida, Integridade e Liberdade (CP, Título I)', itens: [
      'Homicídio simples ou qualificado (art. 121 CP)',
      'Tentativa de homicídio (art. 121 c/c art. 14, II CP)',
      'Induzimento, instigação ou auxílio a suicídio ou automutilação (art. 122 CP)',
      'Infanticídio (art. 123 CP)',
      'Aborto provocado (arts. 124 a 127 CP)',
      'Lesão corporal leve (art. 129, caput CP)',
      'Lesão corporal grave, gravíssima ou seguida de morte (art. 129, §§1º a 3º CP)',
      'Perigo de contágio venéreo ou de moléstia grave (arts. 130 e 131 CP)',
      'Perigo para a vida ou saúde de outrem (art. 132 CP)',
      'Abandono de incapaz (art. 133 CP)',
      'Exposição ou abandono de recém-nascido (art. 134 CP)',
      'Omissão de socorro (art. 135 CP)',
      'Maus-tratos (art. 136 CP)',
      'Rixa / briga generalizada (art. 137 CP)',
      'Constrangimento ilegal (art. 146 CP)',
      'Intimidação sistemática / bullying ou cyberbullying (art. 146-A CP)',
      'Ameaça (art. 147 CP)',
      'Perseguição / stalking (art. 147-A CP)',
      'Sequestro e cárcere privado (art. 148 CP)',
      'Redução à condição análoga à de escravo (art. 149 CP)',
      'Tráfico de pessoas (art. 149-A CP)',
      'Violação de domicílio / invasão de residência (art. 150 CP)',
      'Violação de correspondência ou segredo (arts. 151 a 154 CP)',
      'Invasão de dispositivo informático / celular ou computador (art. 154-A CP)'
    ] },
    { categoria: 'Crimes contra a Honra, Racismo e Discriminação (CP + Lei 7.716/89)', itens: [
      'Calúnia (art. 138 CP)',
      'Difamação (art. 139 CP)',
      'Injúria (art. 140 CP)',
      'Injúria racial (Lei 7.716/89, art. 2º-A)',
      'Racismo / discriminação de raça, cor, etnia, religião ou procedência (Lei 7.716/89)',
      'Homotransfobia equiparada ao racismo (STF ADO 26 / Lei 7.716/89)',
      'Intolerância religiosa / impedimento de culto'
    ] },
    { categoria: 'Crimes contra o Patrimônio (CP, Título II)', itens: [
      'Furto simples ou qualificado (art. 155 CP)',
      'Furto de veículo automotor / motocicleta (art. 155 CP)',
      'Furto de fios, cabos, hidrômetros ou equipamentos públicos (art. 155 CP)',
      'Furto de energia elétrica / água — ligação clandestina (art. 155, §3º CP)',
      'Roubo simples ou majorado / assalto (art. 157 CP)',
      'Roubo de veículo / carga (art. 157 CP)',
      'Latrocínio — roubo seguido de morte (art. 157, §3º, II CP)',
      'Extorsão (art. 158 CP)',
      'Extorsão mediante sequestro / sequestro-relâmpago (art. 159 CP)',
      'Alteração de limites / usurpação / esbulho possessório / invasão de terreno (art. 161 CP)',
      'Dano simples (art. 163, caput CP)',
      'Dano qualificado ao patrimônio público ou municipal (art. 163, parágrafo único, III CP)',
      'Apropriação indébita (art. 168 CP)',
      'Apropriação de coisa achada ou havida por erro (art. 169 CP)',
      'Estelionato / golpe presencial ou virtual / fraude eletrônica (art. 171 CP)',
      'Receptação simples, qualificada ou culposa (art. 180 CP)',
      'Receptação de animal / semovente (art. 180-A CP)'
    ] },
    { categoria: 'Crimes contra a Dignidade Sexual (CP, Título VI)', itens: [
      'Estupro (art. 213 CP)',
      'Violação sexual mediante fraude (art. 215 CP)',
      'Importunação sexual (art. 215-A CP)',
      'Assédio sexual (art. 216-A CP)',
      'Registro não autorizado da intimidade sexual (art. 216-B CP)',
      'Estupro de vulnerável — menor de 14 anos ou sem discernimento (art. 217-A CP)',
      'Corrupção de menores / satisfação de lascívia (arts. 218 e 218-A CP)',
      'Favorecimento da prostituição ou exploração sexual de vulnerável (art. 218-B CP)',
      'Divulgação de cena de estupro, sexo ou nudez sem consentimento (art. 218-C CP)',
      'Rufianismo / casa de prostituição / favorecimento (arts. 228 a 230 CP)',
      'Ato obsceno em local público (art. 233 CP)',
      'Escrito ou objeto obsceno (art. 234 CP)'
    ] },
    { categoria: 'Lei de Drogas (Lei 11.343/06)', itens: [
      'Porte ou posse de drogas para consumo pessoal (art. 28)',
      'Tráfico ilícito de drogas (art. 33, caput)',
      'Indução, instigação ou auxílio ao uso indevido de droga (art. 33, §2º)',
      'Oferecimento eventual / uso compartilhado de droga (art. 33, §3º)',
      'Posse ou fabricação de maquinário/petrechos para tráfico (art. 34)',
      'Associação para o tráfico de drogas (art. 35)',
      'Financiamento ou custeio do tráfico (art. 36)',
      'Colaboração como informante com grupo de tráfico (art. 37)'
    ] },
    { categoria: 'Armas de Fogo e Munições (Estatuto do Desarmamento — Lei 10.826/03)', itens: [
      'Posse irregular de arma de fogo ou munição de uso permitido (art. 12)',
      'Omissão de cautela na guarda de arma de fogo (art. 13)',
      'Porte ilegal de arma de fogo, acessório ou munição de uso permitido (art. 14)',
      'Disparo de arma de fogo em via pública ou lugar habitado (art. 15)',
      'Posse ou porte ilegal de arma de uso restrito, proibido ou numeração raspada (art. 16)',
      'Comércio ilegal de arma de fogo ou munição (art. 17)',
      'Tráfico internacional de arma de fogo (art. 18)',
      'Apreensão de simulacro de arma de fogo em abordagem'
    ] },
    { categoria: 'Trânsito — Crimes e Ocorrências Viárias (CTB — Lei 9.503/97)', itens: [
      'Homicídio culposo na direção de veículo automotor (art. 302 CTB)',
      'Lesão corporal culposa na direção de veículo / acidente com vítima (art. 303 CTB)',
      'Omissão de socorro no trânsito (art. 304 CTB)',
      'Fuga do local do acidente de trânsito (art. 305 CTB)',
      'Embriaguez ao volante / condução sob efeito de álcool ou droga (art. 306 CTB)',
      'Violação da suspensão ou proibição de dirigir (art. 307 CTB)',
      'Racha / corrida ou manobra perigosa em via pública (art. 308 CTB)',
      'Direção sem CNH gerando perigo de dano (art. 309 CTB)',
      'Entregar direção de veículo a pessoa não habilitada ou embriagada (art. 310 CTB)',
      'Velocidade incompatível próximo a escola, hospital ou aglomeração (art. 311 CTB)',
      'Inovação artificiosa / fraude processual em acidente de trânsito (art. 312 CTB)',
      'Acidente de trânsito sem vítima / danos materiais',
      'Veículo abandonado, obstrução de via ou fiscalização de trânsito'
    ] },
    { categoria: 'Crianças e Adolescentes (ECA — Lei 8.069/90 e Lei Henry Borel)', itens: [
      'Maus-tratos ou violência contra criança ou adolescente (art. 136 CP / Lei 14.344/22)',
      'Abandono de incapaz / criança desacompanhada em risco (art. 133 CP)',
      'Fornecer ou vender bebida alcoólica ou substância a menor (ECA, art. 243)',
      'Vender arma, munição ou fogos de artifício a criança/adolescente (ECA, arts. 242 e 244)',
      'Exploração sexual ou pornografia infantil (ECA, arts. 240, 241 e 244-A)',
      'Corrupção de menores — praticar crime com menor de 18 anos (ECA, art. 244-B)',
      'Subtração de criança ou adolescente (ECA, art. 237 / art. 249 CP)',
      'Ato infracional praticado por adolescente (ECA, art. 103)',
      'Criança ou adolescente em situação de risco / encaminhamento ao Conselho Tutelar'
    ] },
    { categoria: 'Pessoa Idosa e Pessoa com Deficiência (Leis 10.741/03 e 13.146/15)', itens: [
      'Discriminação ou humilhação contra pessoa idosa (Estatuto do Idoso, art. 96)',
      'Omissão de assistência ou socorro à pessoa idosa (art. 97)',
      'Abandono de pessoa idosa (art. 98)',
      'Maus-tratos ou exposição de idoso a perigo à saúde/vida (art. 99)',
      'Apropriação ou desvio de bens, pensão ou proventos de idoso (art. 102)',
      'Retenção indevida de cartão magnético ou documentos de idoso (art. 104)',
      'Discriminação, abandono ou apropriação contra pessoa com deficiência (Lei 13.146/15, arts. 88 a 91)'
    ] },
    { categoria: 'Crimes contra a Administração Pública e da Justiça (CP, Título XI)', itens: [
      'Resistência mediante violência ou ameaça a servidor/GCM (art. 329 CP)',
      'Desobediência a ordem legal de funcionário público (art. 330 CP)',
      'Desacato a funcionário público no exercício da função (art. 331 CP)',
      'Corrupção ativa — oferecer vantagem indevida a agente público (art. 333 CP)',
      'Peculato / apropriação ou desvio de bem público (art. 312 CP)',
      'Concussão / corrupção passiva / prevaricação (arts. 316, 317 e 319 CP)',
      'Usurpação de função pública — falso policial ou falso agente (art. 328 CP)',
      'Descaminho ou contrabando (arts. 334 e 334-A CP)',
      'Denunciação caluniosa (art. 339 CP)',
      'Comunicação falsa de crime ou contravenção / trote (art. 340 CP)',
      'Autoacusação falsa (art. 341 CP)',
      'Falso testemunho ou falsa perícia (art. 342 CP)',
      'Coação no curso do processo (art. 344 CP)',
      'Exercício arbitrário das próprias razões (art. 345 CP)',
      'Fraude processual (art. 347 CP)',
      'Favorecimento pessoal ou real — ajudar criminoso a fugir ou esconder produto (arts. 348 e 349 CP)',
      'Fuga ou evasão de preso (arts. 351 e 352 CP)',
      'Cumprimento de mandado de prisão / captura de foragido da Justiça'
    ] },
    { categoria: 'Crimes contra a Fé Pública (CP, Título X)', itens: [
      'Moeda falsa / repasse de cédula falsa (art. 289 CP)',
      'Falsificação de documento público (art. 297 CP)',
      'Falsificação de documento particular (art. 298 CP)',
      'Falsidade ideológica (art. 299 CP)',
      'Uso de documento falso (art. 304 CP)',
      'Supressão de documento (art. 305 CP)',
      'Falsa identidade — atribuir-se identidade falsa em abordagem (art. 307 CP)',
      'Adulteração de sinal identificador de veículo / placa clonada ou chassi raspado (art. 311 CP)'
    ] },
    { categoria: 'Crimes contra a Incolumidade, Saúde e Paz Pública (CP, Títulos VIII e IX)', itens: [
      'Incêndio doloso ou culposo (art. 250 CP)',
      'Explosão ou uso indevido de explosivos / artefatos (arts. 251 e 253 CP)',
      'Desabamento ou desmoronamento (art. 256 CP)',
      'Atentado contra segurança de transporte ou serviço de utilidade pública (arts. 262 e 265 CP)',
      'Interrupção ou perturbação de serviço telefônico, energia ou internet (art. 266 CP)',
      'Infração de medida sanitária preventiva (art. 268 CP)',
      'Exercício ilegal da medicina, arte dentária ou farmacêutica (art. 282 CP)',
      'Incitação ao crime (art. 286 CP)',
      'Apologia de crime ou criminoso (art. 287 CP)',
      'Associação criminosa (art. 288 CP)',
      'Constituição de milícia privada (art. 288-A CP)',
      'Organização criminosa (Lei 12.850/13)'
    ] },
    { categoria: 'Família, Sentimento Religioso e Respeito aos Mortos (CP, Títulos V e VII)', itens: [
      'Abandono material / intelectual / entrega de filho a pessoa inidônea (arts. 244 a 246 CP)',
      'Ultraje a culto e impedimento ou perturbação de cerimônia religiosa (art. 208 CP)',
      'Violação de sepultura, destruição ou vilipêndio a cadáver (arts. 210 a 212 CP)'
    ] },
    { categoria: 'Crimes Ambientais e contra Animais (Lei 9.605/98)', itens: [
      'Maus-tratos a animais — cães, gatos e outros (Lei 9.605/98, art. 32 e §1º-A)',
      'Abandono de animais (Lei 9.605/98, art. 32)',
      'Animal solto em via pública / omissão de cautela do dono (LCP, art. 31)',
      'Resgate de animal silvestre ou doméstico em situação de risco',
      'Caça, apanha ou abate ilegal de fauna silvestre (art. 29)',
      'Pesca ilegal ou em período defeso (art. 34)',
      'Corte ou destruição de árvore/vegetação sem autorização (arts. 38 e 39)',
      'Provocar incêndio em mata, floresta ou área verde (art. 41)',
      'Fabricar, vender ou soltar balões (art. 42)',
      'Poluição sonora, atmosférica ou queimada urbana irregular (art. 54)',
      'Descarte irregular de lixo, entulho ou resíduos perigosos (art. 56)',
      'Construção irregular em área protegida ou de preservação (art. 64)',
      'Pichação ou vandalismo em edificação ou monumento urbano (art. 65)'
    ] },
    { categoria: 'Contravenções Penais (Decreto-Lei 3.688/41 — LCP)', itens: [
      'Porte de arma branca / faca / instrumento perfurocortante fora de casa (art. 19)',
      'Vias de fato — agressão sem lesão aparente (art. 21)',
      'Direção perigosa de veículo não automotor / bicicleta / charrete (art. 34)',
      'Provocação de tumulto ou conduta inconveniente em local público (art. 40)',
      'Falso alarma / provocar pânico em público (art. 41)',
      'Perturbação do trabalho ou do sossego alheios — som alto / gritaria (art. 42)',
      'Exercício ilegal de profissão ou atividade (art. 47)',
      'Jogo de azar / exploração de caça-níquel ou jogo do bicho (arts. 50 e 58)',
      'Embriaguez pública escandalosa ou que ponha em perigo (art. 62)',
      'Servir bebida alcoólica a menor, embriagado ou incapaz (art. 63)',
      'Perturbação da tranquilidade (art. 65)',
      'Recusa de dados sobre a própria identidade ou qualificação (art. 68)'
    ] },
    { categoria: 'Leis Especiais Complementares (Tortura, Abuso, Consumidor, Posturas)', itens: [
      'Crime de tortura (Lei 9.455/97)',
      'Abuso de autoridade (Lei 13.869/19)',
      'Crimes contra as relações de consumo / produto impróprio ou vencido (Lei 8.137/90, art. 7º)',
      'Crimes contra a economia popular (Lei 1.521/51)',
      'Crime eleitoral / boca de urna / perturbação em seção eleitoral (Código Eleitoral)',
      'Infração ao Código de Posturas Municipal / obstrução de calçada ou área pública',
      'Venda ou uso irregular de fogos de artifício / explosivos'
    ] },
    { categoria: 'Atendimentos Operacionais e Apoio (Não Criminais / GCM)', itens: [
      'Apoio a outro órgão (PMGO, PCGO, CBMGO, SAMU, Conselho Tutelar, Fiscalização)',
      'Averiguação de atitude ou veículo suspeito',
      'Abordagem preventiva sem alteração',
      'Pessoa em situação de rua / encaminhamento à Assistência Social',
      'Pessoa desaparecida ou localizada',
      'Surto psiquiátrico / apoio a atendimento de saúde',
      'Disparo de alarme em prédio ou próprio público',
      'Queda de árvore, fio energizado, alagamento ou risco viário',
      'Mediação de conflito comunitário / vizinhança sem crime',
      'Outros atendimentos operacionais'
    ] }
  ];

  let modoMapa = 'ambos';
  let camadaOc = null;
  let marcandoOc = null;

  function categoriaEm(catalogo, item) {
    const c = (catalogo || []).find((x) => x.itens.includes(item));
    return c ? c.categoria : null;
  }
  function catalogo() { return dados.config.catalogoCrimes; }
  function categoriaDe(item) { return categoriaEm(catalogo(), item); }
  function catalogoParaTexto(cat) { return cat.map((c) => '# ' + c.categoria + '\n' + c.itens.join('\n')).join('\n\n'); }
  function textoParaCatalogo(txt) {
    const cat = [];
    let atual = null;
    txt.split('\n').forEach((linha) => {
      const l = linha.trim();
      if (!l) return;
      if (l.startsWith('#')) {
        const nome = l.replace(/^#+\s*/, '').trim();
        if (nome) { atual = { categoria: nome, itens: [] }; cat.push(atual); }
      } else if (atual && !atual.itens.includes(l)) atual.itens.push(l);
    });
    return cat.filter((c) => c.itens.length);
  }
  function categoriasConhecidas() {
    const nomes = catalogo().map((c) => c.categoria);
    dados.ocorrencias.forEach((o) => (o.categorias || []).forEach((c) => { if (!nomes.includes(c)) nomes.push(c); }));
    return nomes;
  }

  // ---------- filtros e lista ----------
  function popularSelectsOc() {
    const p = $('ocPeriodo');
    if (!p.options.length) opcoes(p, [{ v: '24', t: 'Últimas 24 horas' }, { v: '168', t: 'Últimos 7 dias' }, { v: '360', t: 'Últimos 15 dias' }, { v: '720', t: 'Últimos 30 dias' }, { v: '2160', t: 'Últimos 90 dias' }, { v: '0', t: 'Todo o período' }], '24');
    opcoes($('ocSetor'), [{ v: 'Todos', t: 'Todos os setores' }].concat(listaSetores().map((s) => ({ v: s, t: s }))), $('ocSetor').value);
    opcoes($('ocTipo'), [{ v: 'Todos', t: 'Todas as categorias' }].concat(categoriasConhecidas().map((t) => ({ v: t, t: t }))), $('ocTipo').value);
  }
  function filtrosOc() {
    return { horas: Number($('ocPeriodo').value) || 0, setor: $('ocSetor').value, categoria: $('ocTipo').value };
  }
  function ocFiltradas(horas, setor, categoria) {
    const limite = horas ? Date.now() - horas * 3600000 : 0;
    return dados.ocorrencias.filter((o) => new Date(o.em).getTime() >= limite &&
      (!setor || setor === 'Todos' || o.setor === setor) &&
      (!categoria || categoria === 'Todos' || (o.categorias || []).includes(categoria)));
  }
  // ================= Cores das Ocorrências por Categoria de Crime (Ordem de Gravidade) =================
  const CORES_CRIMES_PRIORIDADE = [
    { match: 'Crimes contra a Pessoa', cor: '#E74C3C', txt: '#FFFFFF', curto: 'Crimes contra a Vida / Pessoa' },
    { match: 'Violência Doméstica', cor: '#9B59B6', txt: '#FFFFFF', curto: 'Maria da Penha / Viol. Doméstica' },
    { match: 'Dignidade Sexual', cor: '#E84393', txt: '#FFFFFF', curto: 'Crimes Sexuais' },
    { match: 'Armas de Fogo', cor: '#922B21', txt: '#FFFFFF', curto: 'Armas de Fogo / Desarmamento' },
    { match: 'Lei de Drogas', cor: '#D35400', txt: '#FFFFFF', curto: 'Drogas / Tráfico' },
    { match: 'Crimes contra o Patrimônio', cor: '#F39C12', txt: '#08101F', curto: 'Patrimônio (Furto / Roubo / Dano)' },
    { match: 'Crianças e Adolescentes', cor: '#FF7675', txt: '#08101F', curto: 'ECA / Criança e Adolescente' },
    { match: 'Pessoa Idosa', cor: '#FD79A8', txt: '#08101F', curto: 'Pessoa Idosa e PCD' },
    { match: 'Honra, Racismo', cor: '#A29BFE', txt: '#08101F', curto: 'Honra / Racismo / Discriminação' },
    { match: 'Trânsito', cor: '#F1C40F', txt: '#08101F', curto: 'Trânsito (CTB)' },
    { match: 'Administração Pública', cor: '#00CEC9', txt: '#08101F', curto: 'Administração Pública / Justiça' },
    { match: 'Fé Pública', cor: '#16A085', txt: '#FFFFFF', curto: 'Fé Pública / Documentos' },
    { match: 'Incolumidade', cor: '#E17055', txt: '#FFFFFF', curto: 'Incolumidade / Paz Pública' },
    { match: 'Crimes Ambientais', cor: '#2ECC71', txt: '#08101F', curto: 'Meio Ambiente / Animais' },
    { match: 'Contravenções Penais', cor: '#74B9FF', txt: '#08101F', curto: 'Contravenções Penais' },
    { match: 'Família, Sentimento Religioso', cor: '#B2BEC3', txt: '#08101F', curto: 'Família / Culto Religioso' },
    { match: 'Leis Especiais Complementares', cor: '#6C5CE7', txt: '#FFFFFF', curto: 'Leis Especiais Complementares' },
    { match: 'Competências Próprias da Guarda Municipal', cor: '#2980B9', txt: '#FFFFFF', curto: 'Competência Própria GCM' },
    { match: 'Atendimentos Operacionais', cor: '#95A5A6', txt: '#08101F', curto: 'Atendimentos / Apoio (Não Criminal)' }
  ];

  function infoCorCategoria(categoria) {
    const nCat = normTexto(categoria || '');
    for (let i = 0; i < CORES_CRIMES_PRIORIDADE.length; i++) {
      const reg = CORES_CRIMES_PRIORIDADE[i];
      if (nCat.includes(normTexto(reg.match))) {
        return { cor: reg.cor, txt: reg.txt, curto: reg.curto, prio: i };
      }
    }
    return { cor: '#64748B', txt: '#FFFFFF', curto: categoria || OUTROS_CAT, prio: 99 };
  }

  function infoCorOcorrencia(o) {
    const cats = (o && Array.isArray(o.categorias) && o.categorias.length) ? o.categorias : [OUTROS_CAT];
    let melhor = null;
    cats.forEach((c) => {
      const info = infoCorCategoria(c);
      if (!melhor || info.prio < melhor.prio) melhor = info;
    });
    return melhor || { cor: '#64748B', txt: '#FFFFFF', curto: OUTROS_CAT, prio: 99 };
  }

  // ================= Territórios dos Setores no Mapa (Limites, Cores, km² e Filtro) =================
  function corDoSetor(nome) {
    const mapaCores = (dados && dados.config && dados.config.coresSetores) || {};
    if (mapaCores[nome]) return mapaCores[nome];
    const idx = Math.max(0, listaSetores().indexOf(nome));
    return CORES_SETOR_PADRAO[idx % CORES_SETOR_PADRAO.length];
  }

  function areaPoligonoKm2(pts) {
    if (!Array.isArray(pts) || pts.length < 3) return 0;
    const lat0 = pts.reduce((acc, p) => acc + p[0], 0) / pts.length;
    const kx = 111.320 * Math.cos((lat0 * Math.PI) / 180);
    const ky = 110.574;
    let soma = 0;
    for (let i = 0; i < pts.length; i++) {
      const p1 = pts[i];
      const p2p = pts[(i + 1) % pts.length];
      soma += (p1[1] * kx) * (p2p[0] * ky) - (p2p[1] * kx) * (p1[0] * ky);
    }
    return Math.abs(soma) / 2;
  }

  function fmtKm2(v) {
    return v.toFixed(2).replace('.', ',') + ' km²';
  }

  function pontoNoPoligono(lat, lon, pts) {
    if (!Array.isArray(pts) || pts.length < 3) return false;
    let dentro = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const yi = pts[i][0], xi = pts[i][1];
      const yj = pts[j][0], xj = pts[j][1];
      const cruza = ((yi > lat) !== (yj > lat)) && (lon < ((xj - xi) * (lat - yi)) / ((yj - yi) || 1e-12) + xi);
      if (cruza) dentro = !dentro;
    }
    return dentro;
  }

  function setorDoPonto(lat, lon) {
    if (!isFinite(lat) || !isFinite(lon) || !dados || !dados.config || !dados.config.areasSetores) return null;
    const areas = dados.config.areasSetores;
    const lista = listaSetores();
    for (let i = 0; i < lista.length; i++) {
      const s = lista[i];
      if (Array.isArray(areas[s]) && areas[s].length >= 3 && pontoNoPoligono(lat, lon, areas[s])) return s;
    }
    return null;
  }

  function carregarSetoresVisiveis() {
    if (setoresVisiveis instanceof Set) return setoresVisiveis;
    try {
      const raw = localStorage.getItem(CHAVE_SETORES_VISIVEIS);
      if (raw != null) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr)) {
          setoresVisiveis = new Set(arr);
          return setoresVisiveis;
        }
      }
    } catch (e) { /* ignora */ }
    setoresVisiveis = new Set(listaSetores());
    return setoresVisiveis;
  }

  function salvarSetoresVisiveis() {
    if (!(setoresVisiveis instanceof Set)) return;
    try { localStorage.setItem(CHAVE_SETORES_VISIVEIS, JSON.stringify(Array.from(setoresVisiveis))); } catch (e) { /* ignora */ }
  }

  function atualizarBotaoSetores() {
    const btn = $('btnSetoresMapa');
    if (!btn || !dados) return;
    const vis = carregarSetoresVisiveis();
    const areas = (dados.config && dados.config.areasSetores) || {};
    const desenhados = listaSetores().filter((s) => Array.isArray(areas[s]) && areas[s].length >= 3);
    const ativos = desenhados.filter((s) => vis.has(s)).length;
    if (!desenhados.length) btn.textContent = 'Setores';
    else if (ativos === 0) btn.textContent = 'Setores (OFF)';
    else btn.textContent = 'Setores (' + ativos + '/' + desenhados.length + ')';
    btn.classList.toggle('ligado', ativos > 0);
  }

  function renderCamadaSetores() {
    if (!mapa || !dados) return;
    if (!camadaSetores) camadaSetores = L.featureGroup(); else camadaSetores.clearLayers();
    const vis = carregarSetoresVisiveis();
    const areas = (dados.config && dados.config.areasSetores) || {};

    listaSetores().forEach((nome) => {
      const pts = areas[nome];
      if (!Array.isArray(pts) || pts.length < 3 || !vis.has(nome)) return;
      const cor = corDoSetor(nome);
      const km2 = areaPoligonoKm2(pts);
      const manchaLig = !!(manchaEstado && manchaEstado.ativo);
      const poly = L.polygon(pts, {
        color: cor,
        weight: manchaLig ? 3 : 3,
        opacity: 0.95,
        dashArray: manchaLig ? '6 4' : null,
        fillColor: cor,
        fillOpacity: manchaLig ? 0.04 : 0.22
      });
      const vtrsNoSetor = dados.frota.filter((v) => v.setor === nome).map((v) => v.prefixo);
      const ocsNoSetor = ocFiltradas(filtrosOc().horas, nome, 'Todos').length;
      poly.bindPopup(
        '<div class="cartao-tatico">' +
          '<h3 style="border-left:5px solid ' + cor + ';padding-left:6px">' + esc(nome) + '</h3>' +
          '<div><b>Área delimitada:</b> ' + esc(fmtKm2(km2)) + '</div>' +
          '<div><b>Viaturas designadas:</b> ' + esc(vtrsNoSetor.length ? vtrsNoSetor.join(', ') : 'Nenhuma') + '</div>' +
          '<div><b>Ocorrências no período:</b> ' + ocsNoSetor + '</div>' +
        '</div>',
        { maxWidth: 300 }
      );
      poly.addTo(camadaSetores);

      // Rótulo central discreto com nome do setor e km²
      const centro = poly.getBounds().getCenter();
      L.marker(centro, {
        interactive: false,
        icon: L.divIcon({
          className: 'setor-rotulo-wrap',
          html: '<div class="setor-rotulo" style="border-color:' + cor + '"><span class="setor-rotulo-cor" style="background:' + cor + '"></span>' + esc(nome) + ' · ' + esc(fmtKm2(km2)) + '</div>',
          iconSize: [0, 0],
          iconAnchor: [0, 0]
        })
      }).addTo(camadaSetores);
    });

    if (camadaSetores.getLayers().length) {
      if (!mapa.hasLayer(camadaSetores)) camadaSetores.addTo(mapa);
      camadaSetores.bringToBack();
    } else if (mapa.hasLayer(camadaSetores)) {
      mapa.removeLayer(camadaSetores);
    }
    atualizarBotaoSetores();
  }

  function atualizarResumoSetoresPainel() {
    const el = $('psmResumoAtivos');
    if (!el || !dados) return;
    const vis = carregarSetoresVisiveis();
    const areas = (dados.config && dados.config.areasSetores) || {};
    const todos = listaSetores();
    const marcados = todos.filter((s) => vis.has(s));
    const comArea = marcados.filter((s) => Array.isArray(areas[s]) && areas[s].length >= 3);
    if (!marcados.length) {
      el.textContent = 'Nenhum setor marcado (mapa sem cores). Marque os quadrados abaixo para exibir.';
    } else if (marcados.length === todos.length) {
      el.textContent = 'Todos os setores marcados (' + comArea.length + ' com limite desenhado). Desmarque ou clique em "Só este".';
    } else {
      el.textContent = 'Marcados (' + marcados.length + '): ' + marcados.join(', ');
    }
  }

  function renderPainelSetoresMapa() {
    const cont = $('listaSetoresMapa');
    if (!cont || !dados) return;
    const vis = carregarSetoresVisiveis();
    const areas = (dados.config && dados.config.areasSetores) || {};
    const leitura = !ehAdmin();

    cont.innerHTML = listaSetores().map((nome) => {
      const pts = areas[nome];
      const temArea = Array.isArray(pts) && pts.length >= 3;
      const cor = corDoSetor(nome);
      const km2Txt = temArea ? (fmtKm2(areaPoligonoKm2(pts)) + ' · ' + pts.length + ' pts') : 'sem limite desenhado';
      const ativo = vis.has(nome);
      const checked = ativo ? ' checked' : '';
      return '<div class="psm-item' + (ativo ? ' marcado' : '') + '" style="border-left:4px solid ' + (ativo ? cor : 'var(--borda)') + '">' +
        '<div class="psm-linha-1">' +
          '<label class="psm-chk" title="Marcar ou desmarcar este setor (pode acumular vários)">' +
            '<input type="checkbox" class="psm-checkbox" data-setor-vis="' + esc(nome) + '"' + checked + ' style="accent-color:' + esc(cor) + '">' +
            '<span class="psm-nome"><b>' + esc(nome) + '</b><small>' + esc(km2Txt) + '</small></span>' +
          '</label>' +
          (leitura
            ? '<span class="psm-sw" style="background:' + cor + '"></span>'
            : '<input type="color" class="psm-cor" data-setor-cor="' + esc(nome) + '" value="' + esc(cor) + '" title="Escolher cor do setor">') +
          '<button type="button" class="btn btn-mini psm-so-este" data-setor-so="' + esc(nome) + '" title="Exibir somente este setor no mapa">Só este</button>' +
        '</div>' +
        '<div class="psm-linha-2">' +
          (temArea ? '<button type="button" class="btn btn-mini" data-setor-focar="' + esc(nome) + '" title="Centralizar mapa neste setor">Ver</button>' : '') +
          (leitura ? '' :
            (temArea
              ? '<button type="button" class="btn btn-mini btn-primario" data-setor-editar="' + esc(nome) + '" title="Arrastar cantos ou adicionar novos pontos na forma">Editar pontos</button>' +
                '<button type="button" class="btn btn-mini" data-setor-desenhar="' + esc(nome) + '" title="Apagar e desenhar nova forma livre do zero">Novo desenho</button>' +
                '<button type="button" class="btn btn-mini btn-perigo" data-setor-limpar="' + esc(nome) + '">Limpar</button>'
              : '<button type="button" class="btn btn-mini btn-primario" data-setor-desenhar="' + esc(nome) + '" title="Clique nos pontos do mapa para criar qualquer forma geométrica">Desenhar forma livre</button>')) +
        '</div>' +
      '</div>';
    }).join('');

    cont.querySelectorAll('[data-setor-vis]').forEach((chk) => {
      chk.addEventListener('change', () => {
        const s = chk.dataset.setorVis;
        if (chk.checked) vis.add(s); else vis.delete(s);
        salvarSetoresVisiveis();
        renderCamadaSetores();
        renderPainelSetoresMapa();
      });
    });

    cont.querySelectorAll('[data-setor-so]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const s = btn.dataset.setorSo;
        setoresVisiveis = new Set([s]);
        salvarSetoresVisiveis();
        renderCamadaSetores();
        renderPainelSetoresMapa();
        const pts = (dados.config.areasSetores || {})[s];
        if (Array.isArray(pts) && pts.length >= 3 && mapa) {
          mapa.fitBounds(L.latLngBounds(pts).pad(0.22), { maxZoom: 16 });
        } else {
          toast(s + ' selecionado. Clique em "Desenhar forma livre" para marcar os pontos dele no mapa.');
        }
      });
    });

    cont.querySelectorAll('[data-setor-cor]').forEach((inp) => {
      inp.addEventListener('input', () => {
        if (!ehAdmin()) return;
        const s = inp.dataset.setorCor;
        dados.config.coresSetores[s] = inp.value;
        renderCamadaSetores();
      });
      inp.addEventListener('change', async () => {
        if (!ehAdmin()) { toast('Apenas Administradores podem alterar a cor dos setores.', true); return; }
        const s = inp.dataset.setorCor;
        dados.config.coresSetores[s] = inp.value;
        vis.add(s);
        salvarSetoresVisiveis();
        log('Cor do ' + s + ' alterada para ' + inp.value);
        renderCamadaSetores();
        renderPainelSetoresMapa();
        await salvarAgora();
        toast('Cor do ' + s + ' salva na nuvem.');
      });
    });

    cont.querySelectorAll('[data-setor-focar]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const s = btn.dataset.setorFocar;
        const pts = (dados.config.areasSetores || {})[s];
        if (!Array.isArray(pts) || pts.length < 3 || !mapa) return;
        vis.add(s);
        salvarSetoresVisiveis();
        renderCamadaSetores();
        renderPainelSetoresMapa();
        mapa.fitBounds(L.latLngBounds(pts).pad(0.2), { maxZoom: 16 });
      });
    });

    cont.querySelectorAll('[data-setor-desenhar]').forEach((btn) => {
      btn.addEventListener('click', () => iniciarDesenhoSetor(btn.dataset.setorDesenhar, false));
    });

    cont.querySelectorAll('[data-setor-editar]').forEach((btn) => {
      btn.addEventListener('click', () => iniciarDesenhoSetor(btn.dataset.setorEditar, true));
    });

    cont.querySelectorAll('[data-setor-limpar]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const s = btn.dataset.setorLimpar;
        if (!ehAdmin()) { toast('Apenas Administradores podem editar ou limpar limites de setores.', true); return; }
        if (!(await confirmar('Remover o limite territorial desenhado do ' + s + '?', 'Limpar'))) return;
        delete dados.config.areasSetores[s];
        if (!Object.keys(dados.config.areasSetores).length) {
          dados.config.areasSetoresApagadoManual = true;
        }
        log('Limite territorial removido: ' + s);
        renderCamadaSetores();
        renderPainelSetoresMapa();
        await salvarAgora();
        toast('Limite do ' + s + ' removido e salvo.');
      });
    });

    atualizarResumoSetoresPainel();
    atualizarBotaoSetores();
  }

  function atualizarDesenhoSetorUI() {
    if (!mapa) return;
    if (!camadaDesenhoSetor) camadaDesenhoSetor = L.featureGroup(); else camadaDesenhoSetor.clearLayers();
    if (!desenhandoSetor) {
      if (mapa.hasLayer(camadaDesenhoSetor)) mapa.removeLayer(camadaDesenhoSetor);
      $('barraDesenhoSetor').classList.add('oculto');
      return;
    }
    const pts = desenhandoSetor.pts;
    const cor = corDoSetor(desenhandoSetor.nome);

    // Forma poligonal livre (qualquer quantidade de pontos/vertices)
    if (pts.length >= 3) {
      L.polygon(pts, { color: cor, weight: 3, dashArray: '6 4', fillColor: cor, fillOpacity: 0.28, interactive: false }).addTo(camadaDesenhoSetor);
    } else if (pts.length === 2) {
      L.polyline(pts, { color: cor, weight: 3, dashArray: '6 4', interactive: false }).addTo(camadaDesenhoSetor);
    }

    // Alcas "+" no meio de cada aresta para inserir novos cantos/curvas em qualquer lugar
    if (pts.length >= 3) {
      for (let i = 0; i < pts.length; i++) {
        const pA = pts[i];
        const pB = pts[(i + 1) % pts.length];
        const mid = [(pA[0] + pB[0]) / 2, (pA[1] + pB[1]) / 2];
        const insertIdx = i + 1;
        const mMid = L.marker(mid, {
          icon: L.divIcon({
            className: 'vertice-mid-wrap',
            html: '<div class="vertice-mid" title="Clique para inserir um novo ponto aqui">+</div>',
            iconSize: [18, 18],
            iconAnchor: [9, 9]
          })
        });
        mMid.on('click', (ev) => {
          L.DomEvent.stopPropagation(ev);
          desenhandoSetor.pts.splice(insertIdx, 0, [Number(mid[0].toFixed(6)), Number(mid[1].toFixed(6))]);
          atualizarDesenhoSetorUI();
        });
        mMid.addTo(camadaDesenhoSetor);
      }
    }

    // Vertices numerados e arrastaveis (clique duplo ou botao direito remove ponto; clicar no ponto 1 fecha forma)
    pts.forEach((p, idx) => {
      const mVert = L.marker(p, {
        draggable: true,
        icon: L.divIcon({
          className: 'vertice-pino-wrap',
          html: '<div class="vertice-pino' + (idx === 0 && pts.length >= 3 ? ' primeiro' : '') + '" style="background:' + cor + '">' + (idx + 1) + '</div>',
          iconSize: [24, 24],
          iconAnchor: [12, 12]
        })
      });
      mVert.on('dragend', () => {
        const ll = mVert.getLatLng();
        desenhandoSetor.pts[idx] = [Number(ll.lat.toFixed(6)), Number(ll.lng.toFixed(6))];
        atualizarDesenhoSetorUI();
      });
      mVert.on('click', (ev) => {
        L.DomEvent.stopPropagation(ev);
        if (idx === 0 && !desenhandoSetor.editando && desenhandoSetor.pts.length >= 3) {
          concluirDesenhoSetor();
        }
      });
      mVert.on('dblclick', (ev) => {
        L.DomEvent.stopPropagation(ev);
        if (desenhandoSetor.pts.length > 3) {
          desenhandoSetor.pts.splice(idx, 1);
          atualizarDesenhoSetorUI();
        } else {
          toast('O setor precisa ter no mínimo 3 pontos.', true);
        }
      });
      mVert.on('contextmenu', (ev) => {
        L.DomEvent.stopPropagation(ev);
        if (desenhandoSetor.pts.length > 3) {
          desenhandoSetor.pts.splice(idx, 1);
          atualizarDesenhoSetorUI();
        } else {
          toast('O setor precisa ter no mínimo 3 pontos.', true);
        }
      });
      mVert.addTo(camadaDesenhoSetor);
    });

    if (!mapa.hasLayer(camadaDesenhoSetor)) camadaDesenhoSetor.addTo(mapa);
    const km2 = pts.length >= 3 ? ' · ' + fmtKm2(areaPoligonoKm2(pts)) : '';
    const acaoTxt = desenhandoSetor.editando
      ? 'Editando ' + desenhandoSetor.nome + ': arraste os pontos, clique no (+) para criar novos cantos ou clique no mapa para adicionar (' + pts.length + ' ponto(s)' + km2 + ')'
      : 'Forma livre ' + desenhandoSetor.nome + ': clique nos pontos do mapa para contornar qualquer formato (' + pts.length + ' ponto(s)' + km2 + ')';
    $('textoDesenhoSetor').textContent = acaoTxt;
    $('btnConcluirSetor').disabled = pts.length < 3;
    $('btnDesfazerPontoSetor').disabled = pts.length === 0;
    $('btnLimparPontosSetor').disabled = pts.length === 0;
    $('barraDesenhoSetor').classList.remove('oculto');
  }

  function iniciarDesenhoSetor(nome, carregarExistente) {
    if (!ehAdmin()) { toast('Apenas Administradores (Mestre ou Auxiliar) podem desenhar ou editar limites dos setores.', true); return; }
    if (!mapa) { toast('Mapa indisponível neste momento.', true); return; }
    if (reposicionandoId || marcandoOc) cancelarReposicionar();
    const existentes = (dados.config && dados.config.areasSetores && Array.isArray(dados.config.areasSetores[nome]))
      ? dados.config.areasSetores[nome].map((p) => [Number(p[0]), Number(p[1])])
      : [];
    const ptsIniciais = (carregarExistente && existentes.length >= 3) ? existentes : [];
    desenhandoSetor = { nome, pts: ptsIniciais, editando: !!carregarExistente && ptsIniciais.length >= 3 };
    $('painelSetoresMapa').classList.add('oculto');
    if (window.ccoMobile) window.ccoMobile.irParaMapa();
    mapa.closePopup();
    mapa.getContainer().style.cursor = 'crosshair';
    if (desenhandoSetor.editando) {
      mapa.fitBounds(L.latLngBounds(ptsIniciais).pad(0.25), { maxZoom: 16 });
    }
    atualizarDesenhoSetorUI();
  }

  function adicionarPontoSetor(ll) {
    if (!desenhandoSetor) return;
    desenhandoSetor.pts.push([Number(ll.lat.toFixed(6)), Number(ll.lng.toFixed(6))]);
    atualizarDesenhoSetorUI();
  }

  function desfazerPontoSetor() {
    if (!desenhandoSetor || !desenhandoSetor.pts.length) return;
    desenhandoSetor.pts.pop();
    atualizarDesenhoSetorUI();
  }

  function limparPontosSetor() {
    if (!desenhandoSetor) return;
    desenhandoSetor.pts = [];
    desenhandoSetor.editando = false;
    atualizarDesenhoSetorUI();
  }

  async function concluirDesenhoSetor() {
    if (!desenhandoSetor) return;
    if (!ehAdmin()) { toast('Apenas Administradores podem salvar limites de setores.', true); return; }
    if (desenhandoSetor.pts.length < 3) { toast('Marque pelo menos 3 pontos no mapa para fechar a área do setor.', true); return; }
    const nome = desenhandoSetor.nome;
    const pts = desenhandoSetor.pts.slice();
    const km2 = areaPoligonoKm2(pts);
    dados.config.areasSetores[nome] = pts;
    dados.config.areasSetoresVersao = 2;
    dados.config.areasSetoresApagadoManual = false;
    const vis = carregarSetoresVisiveis();
    vis.add(nome);
    salvarSetoresVisiveis();
    desenhandoSetor = null;
    if (mapa) mapa.getContainer().style.cursor = '';
    atualizarDesenhoSetorUI();
    log('Limite territorial salvo para ' + nome + ' (' + fmtKm2(km2) + ', ' + pts.length + ' pontos)');
    renderCamadaSetores();
    renderPainelSetoresMapa();
    await salvarAgora();
    toast('Limite do ' + nome + ' salvo permanentemente na nuvem (' + fmtKm2(km2) + ', ' + pts.length + ' pontos).');
  }

  function cancelarDesenhoSetor() {
    desenhandoSetor = null;
    if (mapa) mapa.getContainer().style.cursor = '';
    atualizarDesenhoSetorUI();
  }

  // ================= Mancha Criminal (Mapa de Calor / Heatmap Canvas 100% Gratuito) =================
  function criarPaletaManchaLUT() {
    if (criarPaletaManchaLUT._lut) return criarPaletaManchaLUT._lut;
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 1;
    const ctx = c.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 256, 0);
    // Escala SPGeo / Instituto Igarape: Verde (baixa) -> Amarelo (moderada) -> Laranja (alta) -> Vermelho forte (critica)
    grad.addColorStop(0.00, 'rgba(22, 163, 74, 0)');
    grad.addColorStop(0.15, 'rgba(34, 197, 94, 0.55)');
    grad.addColorStop(0.38, 'rgba(74, 222, 128, 0.78)');
    grad.addColorStop(0.58, 'rgba(250, 204, 21, 0.88)');
    grad.addColorStop(0.78, 'rgba(249, 115, 22, 0.94)');
    grad.addColorStop(0.92, 'rgba(220, 38, 38, 0.98)');
    grad.addColorStop(1.00, 'rgba(153, 27, 27, 1.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 1);
    criarPaletaManchaLUT._lut = ctx.getImageData(0, 0, 256, 1).data;
    return criarPaletaManchaLUT._lut;
  }

  function criarCarimboMancha(raioPx) {
    const r = Math.max(12, Math.round(raioPx));
    const c = document.createElement('canvas');
    c.width = r * 2;
    c.height = r * 2;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(r, r, r * 0.08, r, r, r);
    g.addColorStop(0.0, 'rgba(0,0,0,1)');
    g.addColorStop(0.45, 'rgba(0,0,0,0.52)');
    g.addColorStop(0.78, 'rgba(0,0,0,0.16)');
    g.addColorStop(1.0, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, r * 2, r * 2);
    return c;
  }

  function criarCamadaManchaLeaflet() {
    if (typeof L === 'undefined') return null;
    const Camada = L.Layer.extend({
      initialize() {
        this._pts = [];
        this._raioModo = 'medio';
      },
      definirDados(pts, raioModo) {
        this._pts = Array.isArray(pts) ? pts : [];
        this._raioModo = raioModo || 'medio';
        if (this._map) this._desenhar();
      },
      onAdd(map) {
        this._map = map;
        this._canvas = L.DomUtil.create('canvas', 'leaflet-mancha-canvas');
        this._canvas.style.position = 'absolute';
        this._canvas.style.pointerEvents = 'none';
        this._canvas.style.zIndex = '350';
        const pane = map.getPanes().overlayPane;
        pane.appendChild(this._canvas);
        map.on('moveend zoomend resize viewreset', this._desenhar, this);
        map.on('zoomstart', this._limparDuranteZoom, this);
        this._desenhar();
      },
      onRemove(map) {
        map.off('moveend zoomend resize viewreset', this._desenhar, this);
        map.off('zoomstart', this._limparDuranteZoom, this);
        if (this._canvas && this._canvas.parentNode) {
          this._canvas.parentNode.removeChild(this._canvas);
        }
        this._canvas = null;
        this._map = null;
      },
      _limparDuranteZoom() {
        if (!this._canvas) return;
        const ctx = this._canvas.getContext('2d');
        ctx.clearRect(0, 0, this._canvas.width, this._canvas.height);
      },
      _desenhar() {
        if (!this._map || !this._canvas) return;
        const size = this._map.getSize();
        if (!size.x || !size.y) return;

        const topLeft = this._map.containerPointToLayerPoint([0, 0]);
        L.DomUtil.setPosition(this._canvas, topLeft);
        if (this._canvas.width !== size.x || this._canvas.height !== size.y) {
          this._canvas.width = size.x;
          this._canvas.height = size.y;
        }
        const ctx = this._canvas.getContext('2d');
        ctx.clearRect(0, 0, size.x, size.y);
        if (!this._pts.length) return;

        const zoom = this._map.getZoom();
        const multZoom = Math.pow(1.28, Math.max(-3, Math.min(4, zoom - 13)));
        const baseRaio = this._raioModo === 'compacto' ? 24 : (this._raioModo === 'amplo' ? 54 : 38);
        const raio = Math.max(16, Math.min(95, Math.round(baseRaio * multZoom)));

        // Projeta pontos visiveis (com margem de 1 raio)
        const visiveis = [];
        let maxPeso = 1;
        this._pts.forEach((p) => {
          const pt = this._map.latLngToContainerPoint([p.lat, p.lon]);
          if (pt.x >= -raio && pt.x <= size.x + raio && pt.y >= -raio && pt.y <= size.y + raio) {
            const w = Math.max(0.2, Number(p.peso) || 1);
            if (w > maxPeso) maxPeso = w;
            visiveis.push({ x: pt.x, y: pt.y, w });
          }
        });
        if (!visiveis.length) return;

        // Desenha camada de intensidade (alpha) em canvas auxiliar
        const carimbo = criarCarimboMancha(raio);
        // Escala inteligente: mesmo com poucos pontos ja colore bem, e com clusters sobe ao vermelho intenso
        const fatorBase = visiveis.length <= 3 ? 0.55 : (visiveis.length <= 10 ? 0.42 : (visiveis.length <= 25 ? 0.30 : 0.22));
        visiveis.forEach((v) => {
          const alpha = Math.min(0.92, Math.max(0.14, (v.w / maxPeso) * fatorBase + 0.16));
          ctx.globalAlpha = alpha;
          ctx.drawImage(carimbo, v.x - raio, v.y - raio);
        });
        ctx.globalAlpha = 1;

        // Normaliza pelo pico real visivel para manter contraste nitido verde -> amarelo -> laranja -> vermelho
        const imgData = ctx.getImageData(0, 0, size.x, size.y);
        const px = imgData.data;
        let maxAlpha = 0;
        for (let i = 3; i < px.length; i += 4) {
          if (px[i] > maxAlpha) maxAlpha = px[i];
        }
        if (maxAlpha < 4) return;

        // Teto minimo de normalizacao impede que 1 unico ponto isolado fique vermelho critico sozinho
        const divisor = Math.max(maxAlpha, visiveis.length <= 2 ? 235 : 155);
        const lut = criarPaletaManchaLUT();
        for (let i = 0; i < px.length; i += 4) {
          const a = px[i + 3];
          if (a === 0) continue;
          const norm = Math.min(255, Math.round((a / divisor) * 255));
          const idxLut = norm * 4;
          px[i] = lut[idxLut];
          px[i + 1] = lut[idxLut + 1];
          px[i + 2] = lut[idxLut + 2];
          px[i + 3] = Math.min(225, lut[idxLut + 3]);
        }
        ctx.putImageData(imgData, 0, 0);
      }
    });
    return new Camada();
  }

  function faixaHorarioDe(iso) {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return 'noite';
    const h = d.getHours();
    if (h < 6) return 'madrugada';
    if (h < 12) return 'manha';
    if (h < 18) return 'tarde';
    return 'noite';
  }

  function rotuloFaixaHorario(f) {
    return {
      todos: 'Todos os horários',
      madrugada: 'Madrugada (00h–06h)',
      manha: 'Manhã (06h–12h)',
      tarde: 'Tarde (12h–18h)',
      noite: 'Noite (18h–00h)'
    }[f] || 'Todos os horários';
  }

  function pesoGravidadeOcorrencia(o) {
    const info = infoCorOcorrencia(o);
    if (info.prio === 0) return 3.0; // Crimes contra a vida/pessoa
    if (info.prio <= 3) return 2.5;  // Maria da Penha, Sexuais, Armas
    if (info.prio <= 5) return 2.0;  // Drogas, Patrimonio (Roubo/Furto)
    if (info.prio <= 9) return 1.5;  // ECA, Idoso, Transito
    return 1.0;                      // Demais
  }

  function gerarOcorrenciasDemoValparaiso() {
    if (gerarOcorrenciasDemoValparaiso._cache) return gerarOcorrenciasDemoValparaiso._cache;
    // Base demonstrativa com 24 ocorrencias reais noticiadas na imprensa em Valparaiso de Goias em 2026
    // 100% anonimizada (sem nomes de pessoas ou vinculo com equipes/agentes) e NUNCA salva no banco Firebase.
    const casos2026 = [
      // [lat, lon, setor, conduta, categoria, dataIso, localRef, resumoAnonimo, fonte]
      [-16.0660, -47.9812, 'Setor 02', 'Homicídio tentado (art. 121 c/c art. 14, II)', 'Crimes contra a Pessoa / Vida (CP — arts. 121 a 154)', '2026-01-06T22:30:00', 'Região do Shopping Sul / Parque Esplanada III (BR-040)', 'Disparos de arma de fogo contra veículo na saída de sessão de cinema; vítima socorrida com vida.', 'Metrópoles (26/08/2026)'],
      [-16.0748, -47.9838, 'Setor 01', 'Porte ilegal de arma de fogo de uso permitido (art. 14)', 'Armas de Fogo — Estatuto do Desarmamento (Lei nº 10.826/03)', '2026-01-10T21:15:00', 'Área urbana de Valparaíso de Goiás (região central)', 'Ocorrência com arma de fogo calibre 9mm e reação armada durante abordagem policial.', 'Mais Goiás (10/01/2026)'],
      [-16.0732, -47.9855, 'Setor 01', 'Descumprimento de medida protetiva de urgência (art. 24-A)', 'Violência Doméstica e Familiar — Lei Maria da Penha (Lei nº 11.340/06)', '2026-02-09T19:40:00', 'Valparaíso I (atendimento DEAM Valparaíso)', 'Prisão preventiva por violência doméstica, injúria, ameaças a familiares e descumprimento de medida protetiva.', 'PCGO / DEAM (10/02/2026)'],
      [-16.0638, -47.9848, 'Setor 02', 'Maus-tratos ou exposição a perigo da saúde de pessoa idosa (art. 99)', 'Pessoa Idosa e Pessoa com Deficiência (Leis 10.741/03 e 13.146/15)', '2026-02-20T14:20:00', 'Residência em Valparaíso de Goiás (DEAM Valparaíso)', 'Cumprimento de mandado e resgate de pessoa idosa (78 anos) vítima de maus-tratos.', 'PCGO / DEAM (21/02/2026)'],
      [-16.0586, -48.0032, 'Setor 03', 'Tráfico de drogas (art. 33)', 'Lei de Drogas (Lei nº 11.343/06)', '2026-03-08T10:00:00', 'Jardim Céu Azul', 'Desarticulação de depósitos de entorpecentes com apreensão de drogas e munições (prejuízo estimado de R$ 30 mil).', 'Correio Braziliense / PMDF (08-09/03/2026)'],
      [-16.0725, -47.9806, 'Setor 01', 'Estelionato / golpe / fraude (art. 171)', 'Crimes contra o Patrimônio (CP — arts. 155 a 180)', '2026-04-08T15:30:00', 'Área comercial de Valparaíso de Goiás', 'Prisão por suspeita de falsa identidade policial utilizada para aplicar golpes na cidade.', 'CBN Goiânia (08/04/2026)'],
      [-16.0768, -47.9820, 'Setor 01', 'Tráfico de drogas (art. 33)', 'Lei de Drogas (Lei nº 11.343/06)', '2026-04-21T09:30:00', 'Estabelecimento comercial (distribuidora) em Valparaíso', 'Operação contra tráfico de drogas e posse ilegal de arma de fogo em distribuidora de bebidas.', 'Jardim Ingá News (21/04/2026)'],
      [-16.0598, -48.0018, 'Setor 03', 'Associação criminosa / organização criminosa (CP art. 288 / Lei 12.850/13)', 'Incolumidade, Paz Pública e Ordem Econômica (CP — arts. 250 a 288)', '2026-05-14T16:10:00', 'Valparaíso de Goiás (região oeste)', 'Captura de foragido condenado por homicídio e organização criminosa.', 'Correio Braziliense (15/05/2026)'],
      [-16.0574, -48.0046, 'Setor 03', 'Violência doméstica / lesão corporal contra mulher (CP art. 129, §13 / Lei 11.340/06)', 'Violência Doméstica e Familiar — Lei Maria da Penha (Lei nº 11.340/06)', '2026-05-18T20:15:00', 'Jardim Céu Azul', 'Flagrante por ameaça no contexto de violência doméstica associada a tráfico de drogas.', 'PCGO (19/05/2026)'],
      [-16.0715, -47.9829, 'Setor 01', 'Descumprimento de medida protetiva de urgência (art. 24-A)', 'Violência Doméstica e Familiar — Lei Maria da Penha (Lei nº 11.340/06)', '2026-05-20T11:00:00', 'Estabelecimento comercial em Valparaíso (DEAM)', 'Cumprimento de mandado de busca e apreensão em investigação de violência doméstica e descumprimento de medida protetiva.', 'PCGO / DEAM (20/05/2026)'],
      [-16.0666, -47.9804, 'Setor 02', 'Roubo majorado (arma de fogo, concurso de pessoas — art. 157, §2º)', 'Crimes contra o Patrimônio (CP — arts. 155 a 180)', '2026-05-26T16:40:00', 'Loja de telefonia — eixo comercial BR-040 / Shopping Sul', 'Dupla armada invadiu loja de celulares e subtraiu 21 aparelhos (prejuízo estimado de R$ 100 mil); aparelhos recuperados.', 'Jardim Ingá News / G5 News (27/05/2026)'],
      [-16.0642, -47.9862, 'Setor 02', 'Posse irregular de arma de fogo de uso permitido (art. 12)', 'Armas de Fogo — Estatuto do Desarmamento (Lei nº 10.826/03)', '2026-06-18T08:30:00', 'Residência em Valparaíso de Goiás (DEAM)', 'Apreensão de armas de fogo em residência durante investigação de ameaça em contexto de violência doméstica.', 'PCGO / DEAM (19/06/2026)'],
      [-16.0785, -47.9860, 'Setor 01', 'Exploração sexual / pornografia envolvendo criança ou adolescente (arts. 240 a 241-E)', 'Crianças e Adolescentes — ECA (Lei nº 8.069/90)', '2026-06-22T10:15:00', 'Residência em Valparaíso de Goiás (DEAM)', 'Busca e apreensão em investigação de crime cibernético de cunho sexual envolvendo adolescente.', 'PCGO / DEAM (22/06/2026)'],
      [-16.0592, -48.0012, 'Setor 03', 'Homicídio tentado (art. 121 c/c art. 14, II)', 'Crimes contra a Pessoa / Vida (CP — arts. 121 a 154)', '2026-07-24T17:30:00', 'Hotel no Jardim Céu Azul', 'Localização e cumprimento de prisão preventiva de investigado por tentativa de homicídio por arma branca.', 'Metrópoles / Correio Braziliense (27/07/2026)'],
      [-16.0654, -47.9816, 'Setor 02', 'Violação de domicílio / invasão de imóvel (art. 150)', 'Crimes contra a Pessoa / Vida (CP — arts. 121 a 154)', '2026-07-29T13:20:00', 'Shopping Sul — Parque Esplanada III (BR-040)', 'Ocorrência com indivíduo detido na cobertura do empreendimento comercial.', 'Portal do Val (29/07/2026)'],
      [-16.0740, -47.9795, 'Setor 01', 'Estupro de vulnerável — menor de 14 anos ou incapaz (art. 217-A)', 'Crimes contra a Dignidade Sexual (CP — arts. 213 a 218-C)', '2026-09-04T15:00:00', 'Instituição de ensino em Valparaíso de Goiás', 'Investigação e prisão por crime contra a dignidade sexual envolvendo alunas adolescentes; celulares apreendidos.', 'G1 Goiás / TV Anhanguera (04/09/2026)'],
      [-16.0705, -47.9798, 'Setor 01', 'Resistência à ação legal (art. 329)', 'Administração Pública, Justiça e Ordem Tributária (CP — arts. 312 a 359)', '2026-09-08T15:45:00', 'Rodovia BR-040 (trecho urbano de Valparaíso)', 'Indivíduo resistiu à abordagem, tomou arma de agente e arremessou na rodovia; armamento recuperado sem disparos.', 'Mais Goiás (09/09/2026)'],
      [-16.0764, -47.9846, 'Setor 01', 'Averiguação de atitude ou veículo suspeito', 'Atendimentos Operacionais e Apoio (Não Criminais / GCM)', '2026-09-10T18:40:00', 'Etapa C — Valparaíso I', 'Localização e captura de foragido da Justiça durante patrulhamento de rotina.', 'Notícias de Fato (10/09/2026)'],
      [-16.0912, -47.9924, 'Setor 05', 'Tráfico de drogas (art. 33)', 'Lei de Drogas (Lei nº 11.343/06)', '2026-09-30T07:00:00', 'Parque Santa Rita de Cássia (região Parque Marajó)', 'Apreensão de 20 kg de maconha, porções de cocaína, armas, munições e colete balístico próximo a escola e posto de saúde.', 'Metrópoles (30/09/2026)'],
      [-16.0578, -47.9688, 'Setor 04', 'Roubo majorado (arma de fogo, concurso de pessoas — art. 157, §2º)', 'Crimes contra o Patrimônio (CP — arts. 155 a 180)', '2026-10-07T20:30:00', 'Parque Rio Branco', 'Registro de série de assaltos em via pública na região do Parque Rio Branco.', 'Jornal O Despertar (07/10/2026)'],
      [-16.0806, -47.9676, 'Setor 06', 'Roubo majorado (arma de fogo, concurso de pessoas — art. 157, §2º)', 'Crimes contra o Patrimônio (CP — arts. 155 a 180)', '2026-10-07T21:10:00', 'Jardim Oriente', 'Registro de série de assaltos atribuídos à mesma dupla atuando no Jardim Oriente.', 'Jornal O Despertar (07/10/2026)'],
      [-16.0828, -47.9794, 'Setor 01', 'Homicídio tentado (art. 121 c/c art. 14, II)', 'Crimes contra a Pessoa / Vida (CP — arts. 121 a 154)', '2026-10-18T05:30:00', 'BR-040 / Base do SAMU / região UPA Jardim Marajó', 'Motorista atingido de raspão na cabeça por disparo de arma de fogo (veículo com 5 marcas de tiros) buscou socorro na base do SAMU.', 'G1 Goiás / TV Anhanguera (19/10/2026)'],
      [-16.0888, -47.9882, 'Setor 05', 'Roubo de veículo / carga (art. 157)', 'Crimes contra o Patrimônio (CP — arts. 155 a 180)', '2026-10-30T21:45:00', 'Região sul / Parque Marajó — Valparaíso de Goiás', 'Ocorrência de roubo com recuperação de veículo em Valparaíso de Goiás.', 'Diário Goianiense (30/10/2026)'],
      [-16.0608, -47.9826, 'Setor 02', 'Homicídio simples ou qualificado (art. 121)', 'Crimes contra a Pessoa / Vida (CP — arts. 121 a 154)', '2026-11-15T11:30:00', 'Parque Esplanada I', 'Homicídio consumado por arma branca (facadas) registrado no período da manhã no bairro Parque Esplanada I.', 'Jardim Ingá News (15/11/2026)']
    ];

    gerarOcorrenciasDemoValparaiso._cache = casos2026.map((a, idx) => ({
      id: 'imp2026_' + (idx + 1),
      em: a[5],
      setor: a[2],
      condutas: [a[3]],
      categorias: [a[4]],
      tipo: a[3],
      local: a[6],
      descricao: a[7],
      fonteImprensa: a[8],
      lat: a[0],
      lon: a[1],
      demo: true
    }));
    return gerarOcorrenciasDemoValparaiso._cache;
  }

  function filtrarBaseMancha(ignorarFiltroCrime) {
    const fonte = manchaEstado.modoDemo ? gerarOcorrenciasDemoValparaiso() : (dados && Array.isArray(dados.ocorrencias) ? dados.ocorrencias : []);
    const limite = manchaEstado.periodoHoras ? Date.now() - manchaEstado.periodoHoras * 3600000 : 0;
    return fonte.filter((o) => {
      if (limite && new Date(o.em).getTime() < limite) return false;
      if (manchaEstado.horario !== 'todos' && faixaHorarioDe(o.em) !== manchaEstado.horario) return false;
      if (!ignorarFiltroCrime && manchaEstado.modo === 'filtro') {
        if (manchaEstado.crimeEspecifico) {
          const conds = Array.isArray(o.condutas) && o.condutas.length ? o.condutas : [o.tipo || ''];
          if (!conds.includes(manchaEstado.crimeEspecifico)) return false;
        } else if (manchaEstado.categoria && manchaEstado.categoria !== 'Todas') {
          const cats = Array.isArray(o.categorias) ? o.categorias : [];
          if (!cats.includes(manchaEstado.categoria)) return false;
        }
      }
      return true;
    });
  }

  function atualizarSelectCategoriasMancha() {
    const sel = $('manchaCategoria');
    if (!sel || !dados) return;
    const atual = manchaEstado.categoria || 'Todas';
    const cats = ['Todas'].concat(categoriasConhecidas());
    sel.innerHTML = cats.map((c) => '<option value="' + esc(c) + '"' + (c === atual ? ' selected' : '') + '>' + esc(c === 'Todas' ? 'Todas as categorias' : c) + '</option>').join('');
  }

  function atualizarBotaoMancha() {
    const btn = $('btnManchaMapa');
    const tog = $('btnManchaToggle');
    if (btn) {
      btn.textContent = manchaEstado.ativo
        ? (manchaEstado.modoDemo ? 'Mancha: 2026' : 'Mancha: ON')
        : 'Mancha Criminal';
      btn.classList.toggle('ativo-mancha', manchaEstado.ativo);
    }
    if (tog) {
      tog.textContent = manchaEstado.ativo ? 'Desligar Mancha' : 'Ligar Mancha';
      tog.classList.toggle('btn-perigo', manchaEstado.ativo);
      tog.classList.toggle('btn-primario', !manchaEstado.ativo);
    }
  }

  function renderPainelManchaCriminal() {
    if (!dados) return;
    atualizarSelectCategoriasMancha();
    atualizarBotaoMancha();

    const emFiltro = manchaEstado.modo === 'filtro';
    if ($('btnManchaModoTotal')) {
      $('btnManchaModoTotal').classList.toggle('btn-primario', !emFiltro);
    }
    if ($('btnManchaModoFiltro')) {
      $('btnManchaModoFiltro').classList.toggle('btn-primario', emFiltro);
    }
    if ($('pmmBlocoFiltroCrime')) $('pmmBlocoFiltroCrime').classList.toggle('oculto', !emFiltro);
    if ($('pmmDemoAviso')) $('pmmDemoAviso').classList.toggle('oculto', !manchaEstado.modoDemo);
    if ($('btnManchaDemo')) {
      $('btnManchaDemo').textContent = manchaEstado.modoDemo
        ? 'Sair dos exemplos 2026 (voltar à base real)'
        : 'Ver exemplos reais da imprensa 2026 (não salva no banco)';
    }
    if ($('pmmCrimeAtivoBox')) {
      const temEsp = !!manchaEstado.crimeEspecifico;
      $('pmmCrimeAtivoBox').classList.toggle('oculto', !temEsp);
      if (temEsp && $('pmmCrimeAtivoTxt')) {
        $('pmmCrimeAtivoTxt').textContent = 'Crime isolado: ' + manchaEstado.crimeEspecifico;
      }
    }
    if ($('chkManchaOcultarPinos')) $('chkManchaOcultarPinos').checked = !!manchaEstado.ocultarPinos;
    if ($('chkManchaContornoSetores')) $('chkManchaContornoSetores').checked = !!manchaEstado.contornoSetores;

    const filtradas = filtrarBaseMancha(false);
    const geo = filtradas.filter((o) => o.lat != null && o.lon != null && isFinite(o.lat) && isFinite(o.lon));
    const semGeo = filtradas.length - geo.length;

    // Diagnostico tatico (Setor lider, Horario pico, Crime lider)
    const porSetor = {};
    const porHora = { madrugada: 0, manha: 0, tarde: 0, noite: 0 };
    const porCrime = {};
    geo.forEach((o) => {
      const s = setorDoPonto(o.lat, o.lon) || o.setor || 'Sem setor';
      porSetor[s] = (porSetor[s] || 0) + 1;
      porHora[faixaHorarioDe(o.em)]++;
      (o.condutas || [o.tipo || 'Outros']).forEach((c) => {
        if (c) porCrime[c] = (porCrime[c] || 0) + 1;
      });
    });

    const topSetor = Object.entries(porSetor).sort((a, b) => b[1] - a[1])[0];
    const topHora = Object.entries(porHora).sort((a, b) => b[1] - a[1])[0];
    const topCrime = Object.entries(porCrime).sort((a, b) => b[1] - a[1])[0];

    const diagEl = $('pmmDiagnostico');
    if (diagEl) {
      if (!geo.length) {
        diagEl.innerHTML = '<div class="card-meta">' +
          (manchaEstado.modoDemo
            ? 'Nenhuma reportagem de 2026 corresponde a este filtro de crime/horário/período.'
            : 'Nenhuma ocorrência georreferenciada neste filtro ainda. A mancha criminal será desenhada automaticamente conforme as ocorrências com endereço forem cadastradas no CCO.') +
          (semGeo > 0 ? '<br><i>(' + semGeo + ' ocorrência(s) no período estão sem local fixado no mapa.)</i>' : '') +
        '</div>';
      } else {
        const pctS = topSetor ? Math.round((topSetor[1] / geo.length) * 100) : 0;
        const pctH = topHora ? Math.round((topHora[1] / geo.length) * 100) : 0;
        diagEl.innerHTML =
          '<div class="pmm-diag-linha"><b>Ocorrências na mancha:</b> ' + geo.length + (semGeo > 0 ? ' (+' + semGeo + ' sem ponto)' : '') + '</div>' +
          (topSetor ? '<div class="pmm-diag-linha"><b>Setor mais crítico:</b> ' + esc(topSetor[0]) + ' (' + topSetor[1] + ' · ' + pctS + '%)</div>' : '') +
          (topHora && topHora[1] > 0 ? '<div class="pmm-diag-linha"><b>Horário de pico:</b> ' + esc(rotuloFaixaHorario(topHora[0])) + ' (' + topHora[1] + ' · ' + pctH + '%)</div>' : '') +
          (topCrime ? '<div class="pmm-diag-linha"><b>Maior incidência:</b> ' + esc(topCrime[0]) + ' (' + topCrime[1] + ')</div>' : '');
      }
    }

    // Ranking dinamico dos Crimes Mais Incidentes (baseado no periodo + horario, clicavel para isolar!)
    const baseRanking = filtrarBaseMancha(true).filter((o) => o.lat != null && o.lon != null);
    const contCrimesRank = {};
    baseRanking.forEach((o) => {
      (o.condutas || [o.tipo || 'Outros']).forEach((c) => {
        if (c) contCrimesRank[c] = (contCrimesRank[c] || 0) + 1;
      });
    });
    const topLista = Object.entries(contCrimesRank).sort((a, b) => b[1] - a[1]).slice(0, 6);
    const topEl = $('pmmTopCrimes');
    if (topEl) {
      if (!topLista.length) {
        topEl.innerHTML = '<div class="card-meta">Os crimes mais incidentes em Valparaíso aparecerão automaticamente aqui conforme forem cadastrados.</div>';
      } else {
        const maxN = topLista[0][1] || 1;
        topEl.innerHTML = topLista.map(([nomeCrime, qtd]) => {
          const ativoItem = manchaEstado.modo === 'filtro' && manchaEstado.crimeEspecifico === nomeCrime;
          const pctBar = Math.max(8, Math.round((qtd / maxN) * 100));
          const infoCor = infoCorCategoria(categoriaDe(nomeCrime) || OUTROS_CAT);
          return '<button type="button" class="pmm-top-item' + (ativoItem ? ' ativo' : '') + '" data-mancha-crime="' + esc(nomeCrime) + '">' +
            '<div class="pmm-top-cab"><span class="pmm-top-nome">' + esc(nomeCrime) + '</span><b>' + qtd + '</b></div>' +
            '<div class="pmm-top-trilho"><span style="width:' + pctBar + '%;background:' + infoCor.cor + '"></span></div>' +
          '</button>';
        }).join('');

        topEl.querySelectorAll('[data-mancha-crime]').forEach((btnC) => {
          btnC.addEventListener('click', () => {
            const nome = btnC.dataset.manchaCrime;
            if (manchaEstado.modo === 'filtro' && manchaEstado.crimeEspecifico === nome) {
              manchaEstado.crimeEspecifico = '';
              manchaEstado.modo = 'total';
            } else {
              manchaEstado.modo = 'filtro';
              manchaEstado.crimeEspecifico = nome;
              manchaEstado.ativo = true;
            }
            renderManchaCriminal();
          });
        });
      }
    }
  }

  function renderManchaCriminal() {
    if (!dados) return;
    renderPainelManchaCriminal();
    if (!mapa) return;

    const legM = $('legendaMancha');
    if (!camadaMancha) camadaMancha = criarCamadaManchaLeaflet();

    if (!manchaEstado.ativo) {
      if (camadaMancha && mapa.hasLayer(camadaMancha)) mapa.removeLayer(camadaMancha);
      if (camadaDemoMancha && mapa.hasLayer(camadaDemoMancha)) mapa.removeLayer(camadaDemoMancha);
      if (legM) legM.classList.add('oculto');
      renderCamadaSetores();
      renderOcorrencias();
      return;
    }

    const filtradas = filtrarBaseMancha(false);
    const geo = filtradas.filter((o) => o.lat != null && o.lon != null && isFinite(o.lat) && isFinite(o.lon));
    const pts = geo.map((o) => ({
      lat: Number(o.lat),
      lon: Number(o.lon),
      peso: manchaEstado.peso === 'gravidade' ? pesoGravidadeOcorrencia(o) : 1
    }));

    if (camadaMancha) {
      if (!mapa.hasLayer(camadaMancha)) camadaMancha.addTo(mapa);
      camadaMancha.definirDados(pts, manchaEstado.raio);
    }

    // Pinos clicaveis anonimizados para os exemplos da imprensa 2026 (quando nao ocultados)
    if (!camadaDemoMancha) camadaDemoMancha = L.featureGroup();
    else camadaDemoMancha.clearLayers();
    if (manchaEstado.modoDemo && !manchaEstado.ocultarPinos) {
      geo.forEach((o, idx) => {
        const ci = infoCorOcorrencia(o);
        const dtBr = new Date(o.em).toLocaleDateString('pt-BR');
        L.marker([o.lat, o.lon], {
          icon: L.divIcon({
            className: 'oc-pino',
            html: '<div class="oc-num oc-num-demo" style="background:' + ci.cor + ';color:' + ci.txt + '">' + (idx + 1) + '</div>',
            iconSize: [24, 24],
            iconAnchor: [12, 12]
          })
        })
          .bindPopup(
            '<div class="cartao-tatico">' +
              '<div style="font-size:10.5px;font-weight:800;color:#b83219;margin-bottom:3px">EXEMPLO IMPRENSA 2026 (NÃO SALVO NO BANCO)</div>' +
              '<div><span class="leg-cor" style="background:' + ci.cor + ';border-color:#0C1B45"></span><b>' + esc(ci.curto) + '</b></div>' +
              '<b>' + esc(o.local || 'Valparaíso de Goiás') + '</b> (' + esc(o.setor) + ')<br>' +
              '<b>Data:</b> ' + esc(dtBr) + ' · <b>Faixa:</b> ' + esc(rotuloFaixaHorario(faixaHorarioDe(o.em))) + '<br>' +
              '<b>Tipo:</b> ' + esc(o.tipo) + '<br>' +
              '<b>Resumo:</b> ' + esc(o.descricao || '-') + '<br>' +
              '<b>Fonte pública:</b> ' + esc(o.fonteImprensa || 'Imprensa local 2026') +
            '</div>',
            { maxWidth: 330 }
          )
          .addTo(camadaDemoMancha);
      });
      if (!mapa.hasLayer(camadaDemoMancha)) camadaDemoMancha.addTo(mapa);
    } else if (mapa.hasLayer(camadaDemoMancha)) {
      mapa.removeLayer(camadaDemoMancha);
    }

    // Atualiza legenda flutuante de calor (Verde -> Amarelo -> Laranja -> Vermelho)
    if (legM) {
      let escopoTxt = 'TOTAL (TODOS OS CRIMES)';
      if (manchaEstado.modo === 'filtro') {
        if (manchaEstado.crimeEspecifico) escopoTxt = manchaEstado.crimeEspecifico;
        else if (manchaEstado.categoria !== 'Todas') escopoTxt = manchaEstado.categoria;
      }
      const perTxt = $('manchaPeriodo') && $('manchaPeriodo').selectedOptions[0]
        ? $('manchaPeriodo').selectedOptions[0].text
        : 'Período';

      const porSetor = {};
      geo.forEach((o) => {
        const s = setorDoPonto(o.lat, o.lon) || o.setor || 'Sem setor';
        porSetor[s] = (porSetor[s] || 0) + 1;
      });
      const topSetor = Object.entries(porSetor).sort((a, b) => b[1] - a[1])[0];

      legM.innerHTML =
        '<div class="lm-tit">' + (manchaEstado.modoDemo ? '[IMPRENSA 2026] ' : '') + 'MANCHA CRIMINAL · ' + esc(up(escopoTxt.slice(0, 42))) + (escopoTxt.length > 42 ? '...' : '') + '</div>' +
        '<div class="lm-sub">' + esc(perTxt) + ' · ' + esc(rotuloFaixaHorario(manchaEstado.horario)) + ' · ' +
          (manchaEstado.peso === 'gravidade' ? 'Peso por gravidade' : 'Por incidência') + '</div>' +
        '<div class="lm-barra"></div>' +
        '<div class="lm-escala"><span>Baixa</span><span>Moderada</span><span>Alta</span><span>Crítica</span></div>' +
        '<div class="lm-info">' +
          (geo.length
            ? ('<b>' + geo.length + '</b> ponto(s)' + (topSetor ? ' · Maior foco: <b>' + esc(topSetor[0]) + '</b> (' + topSetor[1] + ')' : ''))
            : 'Sem ocorrências georreferenciadas neste filtro.') +
        '</div>';
      legM.classList.remove('oculto');
    }

    // Garante setores em modo contorno limpo quando solicitado
    if (manchaEstado.contornoSetores) {
      const vis = carregarSetoresVisiveis();
      if (vis.size === 0) {
        setoresVisiveis = new Set(listaSetores());
        salvarSetoresVisiveis();
      }
    }
    renderCamadaSetores();
    renderOcorrencias();
  }

  // ================= Relatório Oficial da Mancha Criminal e Mapa Criminal (Print do Mapa + PDF) =================
  function mercX(lon, z) {
    return ((lon + 180) / 360) * 256 * Math.pow(2, z);
  }
  function mercY(lat, z) {
    const s = Math.sin((lat * Math.PI) / 180);
    const clamped = Math.max(-0.9999, Math.min(0.9999, s));
    const y = 0.5 - Math.log((1 + clamped) / (1 - clamped)) / (4 * Math.PI);
    return y * 256 * Math.pow(2, z);
  }

  function carregarTileOsmCors(z, tx, ty) {
    return new Promise((resolve) => {
      const sub = ['a', 'b', 'c'][Math.abs(tx + ty) % 3];
      const img = new Image();
      img.crossOrigin = 'anonymous';
      let finalizado = false;
      const done = (val) => {
        if (finalizado) return;
        finalizado = true;
        clearTimeout(t);
        resolve(val);
      };
      const t = setTimeout(() => done(null), 2600);
      img.onload = () => done(img);
      img.onerror = () => done(null);
      img.src = 'https://' + sub + '.tile.openstreetmap.org/' + z + '/' + tx + '/' + ty + '.png';
    });
  }

  async function gerarImagemMapaMancha(geo, opcoes) {
    const W = 1160;
    const H = 640;
    const opts = Object.assign({
      mostrarMancha: true,
      mostrarPinos: true,
      mostrarSetores: true,
      peso: 'incidencia',
      raio: 'medio',
      tituloMapa: 'MANCHA CRIMINAL — VALPARAÍSO DE GOIÁS'
    }, opcoes || {});

    // 1. Calcula o enquadramento ideal (pontos georreferenciados + setores desenhados)
    const lats = [];
    const lons = [];
    (geo || []).forEach((o) => {
      if (isFinite(o.lat) && isFinite(o.lon)) { lats.push(Number(o.lat)); lons.push(Number(o.lon)); }
    });
    const areas = (dados && dados.config && dados.config.areasSetores) || {};
    const listaSet = listaSetores();
    if (opts.mostrarSetores) {
      listaSet.forEach((s) => {
        const pts = areas[s];
        if (Array.isArray(pts) && pts.length >= 3) {
          pts.forEach((p) => { lats.push(Number(p[0])); lons.push(Number(p[1])); });
        }
      });
    }
    if (!lats.length) {
      lats.push(CENTRO.lat - 0.022, CENTRO.lat + 0.022);
      lons.push(CENTRO.lon - 0.028, CENTRO.lon + 0.028);
    }

    const minLat = Math.min.apply(null, lats);
    const maxLat = Math.max.apply(null, lats);
    const minLon = Math.min.apply(null, lons);
    const maxLon = Math.max.apply(null, lons);

    let zoom = 13;
    for (let zTest = 15; zTest >= 12; zTest--) {
      const spanX = Math.abs(mercX(maxLon, zTest) - mercX(minLon, zTest));
      const spanY = Math.abs(mercY(minLat, zTest) - mercY(maxLat, zTest));
      if (spanX <= W * 0.78 && spanY <= H * 0.74) {
        zoom = zTest;
        break;
      }
    }

    const cx = (mercX(minLon, zoom) + mercX(maxLon, zoom)) / 2;
    const cy = (mercY(minLat, zoom) + mercY(maxLat, zoom)) / 2;
    const originX = cx - W / 2;
    const originY = cy - H / 2;
    const toPx = (lat, lon) => ({ x: mercX(lon, zoom) - originX, y: mercY(lat, zoom) - originY });

    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');

    // 2. Fundo cartografico limpo (garante visual excelente mesmo offline)
    ctx.fillStyle = '#EEF3F9';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(12, 27, 69, 0.08)';
    ctx.lineWidth = 1;
    for (let gx = 0; gx < W; gx += 64) {
      ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, H); ctx.stroke();
    }
    for (let gy = 0; gy < H; gy += 64) {
      ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke();
    }

    // 3. Carrega e desenha tiles reais do OpenStreetMap (Valparaiso de Goias)
    const txMin = Math.floor(originX / 256);
    const txMax = Math.floor((originX + W) / 256);
    const tyMin = Math.floor(originY / 256);
    const tyMax = Math.floor((originY + H) / 256);
    const maxTileIdx = Math.pow(2, zoom) - 1;
    const promTiles = [];
    for (let tx = txMin; tx <= txMax; tx++) {
      for (let ty = tyMin; ty <= tyMax; ty++) {
        if (tx < 0 || ty < 0 || tx > maxTileIdx || ty > maxTileIdx) continue;
        promTiles.push(
          carregarTileOsmCors(zoom, tx, ty).then((img) => ({ img, tx, ty }))
        );
      }
    }
    const tilesCarregados = await Promise.all(promTiles);
    let qtdTilesOk = 0;
    tilesCarregados.forEach((t) => {
      if (!t.img) return;
      try {
        ctx.drawImage(t.img, Math.round(t.tx * 256 - originX), Math.round(t.ty * 256 - originY), 256, 256);
        qtdTilesOk++;
      } catch (e) { /* ignora tile invalido */ }
    });

    // Se estiver sem internet (0 tiles), desenha referencias geograficas de Valparaiso para manter orientacao clara
    if (qtdTilesOk === 0) {
      const refs = [
        [-16.0755, -47.9825, 'Valparaíso I (Etapas A–E)'],
        [-16.0620, -47.9830, 'Valparaíso II / Esplanadas'],
        [-16.0585, -48.0030, 'Jardim Céu Azul'],
        [-16.0580, -47.9685, 'Cidade Jardins / Pq. Rio Branco'],
        [-16.0910, -47.9920, 'Parque Marajó / Santa Rita'],
        [-16.0805, -47.9675, 'Jardim Oriente / Ipês']
      ];
      ctx.font = 'bold 13px Arial, sans-serif';
      ctx.fillStyle = 'rgba(12, 27, 69, 0.55)';
      ctx.textAlign = 'center';
      refs.forEach((rf) => {
        const pt = toPx(rf[0], rf[1]);
        ctx.fillText(rf[2], pt.x, pt.y);
      });
      ctx.textAlign = 'left';
    }

    // 4. Desenha a Mancha Criminal (Heatmap Gaussiano Verde -> Amarelo -> Laranja -> Vermelho)
    if (opts.mostrarMancha && geo && geo.length) {
      const hCanvas = document.createElement('canvas');
      hCanvas.width = W;
      hCanvas.height = H;
      const hCtx = hCanvas.getContext('2d');

      const multZoom = Math.pow(1.28, Math.max(-3, Math.min(4, zoom - 13)));
      const baseRaio = opts.raio === 'compacto' ? 30 : (opts.raio === 'amplo' ? 66 : 48);
      const raio = Math.max(20, Math.min(110, Math.round(baseRaio * multZoom)));
      const carimbo = criarCarimboMancha(raio);

      let maxPeso = 1;
      const ptsProj = geo.map((o) => {
        const pt = toPx(Number(o.lat), Number(o.lon));
        const w = opts.peso === 'gravidade' ? pesoGravidadeOcorrencia(o) : 1;
        if (w > maxPeso) maxPeso = w;
        return { x: pt.x, y: pt.y, w };
      });

      const fatorBase = ptsProj.length <= 3 ? 0.56 : (ptsProj.length <= 10 ? 0.44 : (ptsProj.length <= 25 ? 0.32 : 0.24));
      ptsProj.forEach((v) => {
        const alpha = Math.min(0.92, Math.max(0.16, (v.w / maxPeso) * fatorBase + 0.18));
        hCtx.globalAlpha = alpha;
        hCtx.drawImage(carimbo, v.x - raio, v.y - raio);
      });
      hCtx.globalAlpha = 1;

      const imgData = hCtx.getImageData(0, 0, W, H);
      const px = imgData.data;
      let maxAlpha = 0;
      for (let i = 3; i < px.length; i += 4) {
        if (px[i] > maxAlpha) maxAlpha = px[i];
      }
      if (maxAlpha >= 4) {
        const divisor = Math.max(maxAlpha, ptsProj.length <= 2 ? 235 : 150);
        const lut = criarPaletaManchaLUT();
        for (let i = 0; i < px.length; i += 4) {
          const a = px[i + 3];
          if (a === 0) continue;
          const norm = Math.min(255, Math.round((a / divisor) * 255));
          const idxLut = norm * 4;
          px[i] = lut[idxLut];
          px[i + 1] = lut[idxLut + 1];
          px[i + 2] = lut[idxLut + 2];
          px[i + 3] = Math.min(220, lut[idxLut + 3]);
        }
        hCtx.putImageData(imgData, 0, 0);
        ctx.drawImage(hCanvas, 0, 0);
      }
    }

    // 5. Desenha contornos e rotulos dos Setores Territoriais
    if (opts.mostrarSetores) {
      listaSet.forEach((nome) => {
        const pts = areas[nome];
        if (!Array.isArray(pts) || pts.length < 3) return;
        const cor = corDoSetor(nome);
        const proj = pts.map((p) => toPx(Number(p[0]), Number(p[1])));
        ctx.save();
        ctx.beginPath();
        proj.forEach((p, i) => { if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); });
        ctx.closePath();
        ctx.fillStyle = cor;
        ctx.globalAlpha = opts.mostrarMancha ? 0.06 : 0.16;
        ctx.fill();
        ctx.globalAlpha = 0.95;
        ctx.strokeStyle = cor;
        ctx.lineWidth = 3;
        if (opts.mostrarMancha) ctx.setLineDash([8, 5]);
        ctx.stroke();
        ctx.restore();

        // Rotulo central do setor
        const cxS = proj.reduce((s, p) => s + p.x, 0) / proj.length;
        const cyS = proj.reduce((s, p) => s + p.y, 0) / proj.length;
        const label = up(nome) + ' · ' + fmtKm2(areaPoligonoKm2(pts));
        ctx.save();
        ctx.font = 'bold 12px Arial, sans-serif';
        const tw = ctx.measureText(label).width;
        const bw = tw + 18;
        const bh = 22;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
        ctx.strokeStyle = cor;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.rect(cxS - bw / 2, cyS - bh / 2, bw, bh);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#0C1B45';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, cxS, cyS + 0.5);
        ctx.restore();
      });
    }

    // 6. Desenha os pinos numerados das ocorrencias (Mapa Criminal)
    if (opts.mostrarPinos && geo && geo.length) {
      geo.forEach((o, idx) => {
        const pt = toPx(Number(o.lat), Number(o.lon));
        const ci = infoCorOcorrencia(o);
        const r = 13;
        ctx.save();
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, r + 2, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
        ctx.fill();

        ctx.beginPath();
        ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
        ctx.fillStyle = ci.cor;
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = '#FFFFFF';
        ctx.stroke();

        ctx.fillStyle = ci.txt;
        ctx.font = 'bold 11.5px Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(idx + 1), pt.x, pt.y + 0.5);
        ctx.restore();
      });
    }

    // 7. Moldura cartografica, Seta Norte (N), Barra de Escala e Legenda de Calor
    ctx.strokeStyle = '#0C1B45';
    ctx.lineWidth = 3;
    ctx.strokeRect(1.5, 1.5, W - 3, H - 3);

    // Seta Norte no canto superior direito
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.strokeStyle = '#0C1B45';
    ctx.lineWidth = 1.8;
    ctx.fillRect(W - 56, 14, 42, 46);
    ctx.strokeRect(W - 56, 14, 42, 46);
    ctx.fillStyle = '#0C1B45';
    ctx.font = 'bold 13px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('N', W - 35, 30);
    ctx.beginPath();
    ctx.moveTo(W - 35, 34);
    ctx.lineTo(W - 27, 52);
    ctx.lineTo(W - 35, 47);
    ctx.lineTo(W - 43, 52);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Barra de escala metrica no canto inferior direito
    const latMid = (minLat + maxLat) / 2;
    const mPerPx = (156543.03392 * Math.cos((latMid * Math.PI) / 180)) / Math.pow(2, zoom);
    const opcoesEscala = [200, 500, 1000, 2000, 5000];
    let escM = 1000;
    for (let i = 0; i < opcoesEscala.length; i++) {
      const pxL = opcoesEscala[i] / mPerPx;
      if (pxL >= 75 && pxL <= 190) { escM = opcoesEscala[i]; break; }
    }
    const escPx = Math.round(escM / mPerPx);
    const escTxt = escM >= 1000 ? (escM / 1000) + ' km' : escM + ' m';
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.strokeStyle = '#0C1B45';
    ctx.lineWidth = 1.5;
    ctx.fillRect(W - escPx - 32, H - 46, escPx + 18, 32);
    ctx.strokeRect(W - escPx - 32, H - 46, escPx + 18, 32);
    ctx.fillStyle = '#0C1B45';
    ctx.fillRect(W - escPx - 23, H - 25, escPx, 4);
    ctx.fillRect(W - escPx - 23, H - 30, 2, 9);
    ctx.fillRect(W - 25, H - 30, 2, 9);
    ctx.font = 'bold 11px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Escala: ' + escTxt, W - escPx / 2 - 23, H - 31);
    ctx.restore();

    // Legenda de calor no canto inferior esquerdo (quando mancha ativa)
    if (opts.mostrarMancha) {
      ctx.save();
      ctx.fillStyle = 'rgba(255,255,255,0.94)';
      ctx.strokeStyle = '#0C1B45';
      ctx.lineWidth = 1.8;
      ctx.fillRect(14, H - 68, 286, 54);
      ctx.strokeRect(14, H - 68, 286, 54);
      ctx.fillStyle = '#0C1B45';
      ctx.font = 'bold 11px Arial, sans-serif';
      ctx.fillText('INTENSIDADE DA MANCHA CRIMINAL', 24, H - 51);
      const gr = ctx.createLinearGradient(24, 0, 290, 0);
      gr.addColorStop(0.0, '#16A34A');
      gr.addColorStop(0.28, '#4ADE80');
      gr.addColorStop(0.55, '#FACC15');
      gr.addColorStop(0.80, '#F97316');
      gr.addColorStop(0.95, '#DC2626');
      gr.addColorStop(1.0, '#991B1B');
      ctx.fillStyle = gr;
      ctx.fillRect(24, H - 44, 266, 12);
      ctx.strokeStyle = 'rgba(12,27,69,0.35)';
      ctx.lineWidth = 1;
      ctx.strokeRect(24, H - 44, 266, 12);
      ctx.fillStyle = '#0C1B45';
      ctx.font = 'bold 10px Arial, sans-serif';
      ctx.fillText('Baixa', 24, H - 20);
      ctx.textAlign = 'center';
      ctx.fillText('Moderada', 112, H - 20);
      ctx.fillText('Alta', 202, H - 20);
      ctx.textAlign = 'right';
      ctx.fillText('Crítica', 290, H - 20);
      ctx.restore();
    }

    // Credito cartografico discreto
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillRect(14, 14, 292, 22);
    ctx.fillStyle = '#0C1B45';
    ctx.font = 'bold 10.5px Arial, sans-serif';
    ctx.fillText('GCM VALPARAÍSO DE GOIÁS · BASE: OPENSTREETMAP', 22, 29);
    ctx.restore();

    try {
      return canvas.toDataURL('image/png');
    } catch (e) {
      return '';
    }
  }

  function coletarDadosRelatorioMancha(cfg) {
    const usarDemo = cfg.fonte === 'demo2026';
    const fonte = usarDemo ? gerarOcorrenciasDemoValparaiso() : (dados && Array.isArray(dados.ocorrencias) ? dados.ocorrencias : []);

    let iniMs = 0;
    let fimMs = Date.now() + 86400000;
    let rotuloPeriodo = 'TODO O HISTÓRICO';
    if (cfg.periodo === 'custom') {
      if (cfg.dataIni) iniMs = new Date(cfg.dataIni + 'T00:00:00').getTime();
      if (cfg.dataFim) fimMs = new Date(cfg.dataFim + 'T23:59:59').getTime();
      const d1 = cfg.dataIni ? cfg.dataIni.split('-').reverse().join('/') : 'INÍCIO';
      const d2 = cfg.dataFim ? cfg.dataFim.split('-').reverse().join('/') : 'HOJE';
      rotuloPeriodo = d1 + ' A ' + d2;
    } else {
      const hrs = Number(cfg.periodo) || 0;
      if (hrs > 0) {
        iniMs = Date.now() - hrs * 3600000;
        const dIniStr = new Date(iniMs).toLocaleDateString('pt-BR');
        const dFimStr = new Date().toLocaleDateString('pt-BR');
        rotuloPeriodo = up(cfg.periodoTexto || ('ÚLTIMOS ' + Math.round(hrs / 24) + ' DIAS')) + ' (' + dIniStr + ' A ' + dFimStr + ')';
      } else {
        rotuloPeriodo = usarDemo ? 'ANO 2026 (EXEMPLOS DA IMPRENSA — JAN A NOV/2026)' : 'TODO O HISTÓRICO REGISTRADO';
      }
    }

    const lista = fonte.filter((o) => {
      const t = new Date(o.em).getTime();
      if (iniMs && t < iniMs) return false;
      if (fimMs && t > fimMs) return false;
      if (cfg.horario && cfg.horario !== 'todos' && faixaHorarioDe(o.em) !== cfg.horario) return false;
      if (cfg.crimeEspecifico) {
        const conds = Array.isArray(o.condutas) && o.condutas.length ? o.condutas : [o.tipo || ''];
        if (!conds.includes(cfg.crimeEspecifico)) return false;
      } else if (cfg.categoria && cfg.categoria !== 'Todas') {
        const cats = Array.isArray(o.categorias) ? o.categorias : [];
        if (!cats.includes(cfg.categoria)) return false;
      }
      return true;
    }).sort((a, b) => new Date(b.em) - new Date(a.em));

    const geo = lista.filter((o) => o.lat != null && o.lon != null && isFinite(o.lat) && isFinite(o.lon));
    const semGeo = lista.length - geo.length;

    const porSetor = {};
    const porCategoria = {};
    const porCrime = {};
    const porHorario = { madrugada: 0, manha: 0, tarde: 0, noite: 0 };

    lista.forEach((o) => {
      const s = (o.lat != null && o.lon != null ? setorDoPonto(o.lat, o.lon) : null) || o.setor || 'SEM SETOR';
      porSetor[s] = (porSetor[s] || 0) + 1;
      porHorario[faixaHorarioDe(o.em)]++;
      (o.categorias || [OUTROS_CAT]).forEach((cat) => { porCategoria[cat] = (porCategoria[cat] || 0) + 1; });
      (o.condutas || [o.tipo || 'Outros']).forEach((c) => { if (c) porCrime[c] = (porCrime[c] || 0) + 1; });
    });

    const rankSetor = Object.entries(porSetor).sort((a, b) => b[1] - a[1]);
    const rankCategoria = Object.entries(porCategoria).sort((a, b) => b[1] - a[1]);
    const rankCrime = Object.entries(porCrime).sort((a, b) => b[1] - a[1]);
    const rankHorario = Object.entries(porHorario).sort((a, b) => b[1] - a[1]);

    const emitidoPor = formatarAutorCurto(resolverAutorAtualParaAuditoria());
    const emitidoEm = new Date().toLocaleString('pt-BR');
    const escopo = cfg.crimeEspecifico
      ? up(cfg.crimeEspecifico)
      : (cfg.categoria && cfg.categoria !== 'Todas' ? up(cfg.categoria) : 'TOTAL (TODOS OS CRIMES E OCORRÊNCIAS)');
    const proto = (window.ccoAuth && window.ccoAuth.gerarProtocolo)
      ? window.ccoAuth.gerarProtocolo('MANCHA|' + rotuloPeriodo + '|' + escopo + '|' + lista.length + '|' + emitidoEm)
      : ('CCO-M' + Date.now().toString(36).toUpperCase());

    return {
      usarDemo,
      rotuloPeriodo,
      horarioTxt: up(rotuloFaixaHorario(cfg.horario || 'todos')),
      escopo,
      pesoTxt: cfg.peso === 'gravidade' ? 'POR GRAVIDADE (PESO CRIMINAL)' : 'POR QUANTIDADE (INCIDÊNCIA)',
      estiloMapa: cfg.estiloMapa || 'completo',
      destinatario: up(cfg.destinatario || ''),
      obs: up(cfg.obs || ''),
      emitidoPor,
      emitidoEm,
      protocolo: proto,
      lista,
      geo,
      semGeo,
      rankSetor,
      rankCategoria,
      rankCrime,
      rankHorario,
      porHorario
    };
  }

  function textoRelatorioMancha(cfg) {
    const r = coletarDadosRelatorioMancha(cfg);
    const out = [
      'PREFEITURA MUNICIPAL DE VALPARAÍSO DE GOIÁS',
      'GUARDA CIVIL MUNICIPAL — CENTRO DE CONTROLE OPERACIONAL (CCO)',
      'RELATÓRIO DE INTELIGÊNCIA — MANCHA CRIMINAL E MAPA CRIMINAL',
      '====================================================================',
      (r.usarDemo ? 'AVISO: RELATÓRIO DEMONSTRATIVO (BASE DE REPORTAGENS PÚBLICAS 2026)' : 'BASE OFICIAL: OCORRÊNCIAS REGISTRADAS PELA GCM NO SISTEMA CCO'),
      'PERÍODO ANALISADO: ' + r.rotuloPeriodo,
      'ESCOPO CRIMINAL: ' + r.escopo,
      'FAIXA DE HORÁRIO: ' + r.horarioTxt + ' | CÁLCULO: ' + r.pesoTxt,
      (r.destinatario ? 'DESTINATÁRIO / AUTORIDADE: ' + r.destinatario : ''),
      'EMITIDO POR: ' + r.emitidoPor + ' EM ' + r.emitidoEm + ' | PROT.: ' + r.protocolo,
      '--------------------------------------------------------------------',
      'TOTAL DE OCORRÊNCIAS: ' + r.lista.length + ' (' + r.geo.length + ' GEORREFERENCIADAS NO MAPA)',
      'SETOR MAIS CRÍTICO: ' + (r.rankSetor[0] ? up(r.rankSetor[0][0]) + ' (' + r.rankSetor[0][1] + ')' : 'NENHUM'),
      'HORÁRIO DE PICO: ' + (r.rankHorario[0] && r.rankHorario[0][1] > 0 ? up(rotuloFaixaHorario(r.rankHorario[0][0])) + ' (' + r.rankHorario[0][1] + ')' : 'NENHUM'),
      'CRIME DE MAIOR INCIDÊNCIA: ' + (r.rankCrime[0] ? up(r.rankCrime[0][0]) + ' (' + r.rankCrime[0][1] + ')' : 'NENHUM'),
      '',
      '1. INCIDÊNCIA POR SETOR TERRITORIAL'
    ].filter((x) => x !== '');

    if (!r.rankSetor.length) out.push('   - NENHUM REGISTRO NO PERÍODO.');
    r.rankSetor.forEach(([s, n]) => {
      const pct = r.lista.length ? Math.round((n / r.lista.length) * 100) : 0;
      out.push('   - ' + up(s) + ': ' + n + ' OCORRÊNCIA(S) (' + pct + '%)');
    });

    out.push('', '2. CRIMES / CONDUTAS MAIS INCIDENTES');
    if (!r.rankCrime.length) out.push('   - NENHUM REGISTRO NO PERÍODO.');
    r.rankCrime.slice(0, 12).forEach(([c, n]) => {
      const pct = r.lista.length ? Math.round((n / r.lista.length) * 100) : 0;
      out.push('   - ' + up(c) + ': ' + n + ' (' + pct + '%)');
    });

    out.push('', '3. DISTRIBUIÇÃO POR FAIXA DE HORÁRIO');
    ['madrugada', 'manha', 'tarde', 'noite'].forEach((fx) => {
      const n = r.porHorario[fx] || 0;
      const pct = r.lista.length ? Math.round((n / r.lista.length) * 100) : 0;
      out.push('   - ' + up(rotuloFaixaHorario(fx)) + ': ' + n + ' (' + pct + '%)');
    });

    if (r.obs) {
      out.push('', '4. ANÁLISE TÁTICA / OBSERVAÇÕES', '   ' + r.obs);
    }
    return out.join('\n');
  }

  function htmlDocumentoManchaCriminal(cfg, imgMapaDataUrl) {
    const r = coletarDadosRelatorioMancha(cfg);
    const total = r.lista.length;
    const areas = (dados && dados.config && dados.config.areasSetores) || {};

    const linhasSetor = r.rankSetor.length
      ? r.rankSetor.map(([s, n]) => {
          const pct = total ? Math.round((n / total) * 100) : 0;
          const ptsS = areas[s];
          const km2Txt = Array.isArray(ptsS) && ptsS.length >= 3 ? fmtKm2(areaPoligonoKm2(ptsS)) : '-';
          return '<tr><td><b>' + esc(up(s)) + '</b></td><td>' + esc(km2Txt) + '</td><td style="text-align:center"><b>' + n + '</b></td><td style="text-align:center">' + pct + '%</td></tr>';
        }).join('')
      : '<tr><td colspan="4" class="vazio-doc">NENHUMA OCORRÊNCIA NO PERÍODO.</td></tr>';

    const linhasHora = ['madrugada', 'manha', 'tarde', 'noite'].map((fx) => {
      const n = r.porHorario[fx] || 0;
      const pct = total ? Math.round((n / total) * 100) : 0;
      return '<tr><td><b>' + esc(up(rotuloFaixaHorario(fx))) + '</b></td><td style="text-align:center"><b>' + n + '</b></td><td style="text-align:center">' + pct + '%</td></tr>';
    }).join('');

    const linhasCrimes = r.rankCrime.length
      ? r.rankCrime.slice(0, 15).map(([c, n], idx) => {
          const pct = total ? Math.round((n / total) * 100) : 0;
          const ci = infoCorCategoria(categoriaDe(c) || OUTROS_CAT);
          return '<tr><td style="text-align:center">' + p2(idx + 1) + '</td><td><span class="cor-bol" style="background:' + ci.cor + '"></span><b>' + esc(up(c)) + '</b></td><td style="text-align:center"><b>' + n + '</b></td><td style="text-align:center">' + pct + '%</td></tr>';
        }).join('')
      : '<tr><td colspan="4" class="vazio-doc">NENHUM CRIME REGISTRADO NO PERÍODO SELECIONADO.</td></tr>';

    const linhasDet = r.geo.length
      ? r.geo.map((o, idx) => {
          const ci = infoCorOcorrencia(o);
          const sReal = setorDoPonto(o.lat, o.lon) || o.setor || '-';
          const dtTxt = r.usarDemo
            ? new Date(o.em).toLocaleDateString('pt-BR') + ' (' + up(rotuloFaixaHorario(faixaHorarioDe(o.em)).split(' ')[0]) + ')'
            : new Date(o.em).toLocaleString('pt-BR').slice(0, 16);
          const colInfo = r.usarDemo
            ? ('<b>FONTE:</b> ' + esc(up(o.fonteImprensa || 'IMPRENSA 2026')))
            : ('<b>' + esc(up(o.prefixo || '-')) + '</b> · ' + esc(up(o.resultado || '-')));
          return '<tr>' +
            '<td style="text-align:center"><span class="num-pin-doc" style="background:' + ci.cor + ';color:' + ci.txt + '">' + (idx + 1) + '</span></td>' +
            '<td>' + esc(dtTxt) + '</td>' +
            '<td><b>' + esc(up(sReal)) + '</b></td>' +
            '<td>' + esc(up(o.local || 'NÃO INFORMADO')) + '</td>' +
            '<td><b>' + esc(up((o.condutas || [o.tipo]).join('; '))) + '</b>' + (o.descricao ? '<br><span class="peq">' + esc(up(o.descricao)) + '</span>' : '') + '</td>' +
            '<td class="peq">' + colInfo + '</td>' +
          '</tr>';
        }).join('')
      : '<tr><td colspan="6" class="vazio-doc">NENHUMA OCORRÊNCIA GEORREFERENCIADA NO PERÍODO SELECIONADO.</td></tr>';

    const estiloTxt = {
      completo: 'MANCHA CRIMINAL (CALOR) + MAPA CRIMINAL (PINOS NUMERADOS) + SETORES',
      mancha: 'MANCHA CRIMINAL (MAPA DE CALOR) + CONTORNO DOS SETORES',
      pinos: 'MAPA CRIMINAL (PINOS NUMERADOS POR CRIME) + SETORES'
    }[r.estiloMapa] || 'MANCHA CRIMINAL E MAPA CRIMINAL';

    const legendaMapaTxt = r.estiloMapa === 'pinos'
      ? 'OS NÚMEROS COLORIDOS NO MAPA CORRESPONDEM EXATAMENTE À NUMERAÇÃO (#01, #02...) DA TABELA DE OCORRÊNCIAS ABAIXO, COLORIDOS CONFORME A NATUREZA CRIMINAL.'
      : 'ESCALA DE CALOR DA MANCHA CRIMINAL: VERDE (BAIXA INCIDÊNCIA) -> AMARELO (MODERADA) -> LARANJA (ALTA) -> VERMELHO (CRÍTICA). ' +
        (r.estiloMapa === 'completo' ? 'OS PINOS NUMERADOS CORRESPONDEM À TABELA DETALHADA NA SEÇÃO 3.' : 'CONTORNOS TRACEJADOS REPRESENTAM OS SETORES TERRITORIAIS.');

    return '<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><title>RELATÓRIO DA MANCHA CRIMINAL — GCM VALPARAÍSO DE GOIÁS</title>' +
      '<style>' +
      '*{box-sizing:border-box} body{font-family:Arial,Helvetica,sans-serif;font-size:10.5px;color:#111;background:#fff;margin:0;padding:14px 18px;line-height:1.36}' +
      '.cab{display:flex;align-items:center;gap:14px;border-bottom:3px solid #0C1B45;padding-bottom:9px;margin-bottom:10px}' +
      '.cab img{height:68px;width:auto}' +
      '.cab-txt{flex:1} .cab-pref{font-size:10.5px;font-weight:700;letter-spacing:.6px;color:#0C1B45}' +
      '.cab-gcm{font-size:14.5px;font-weight:800;color:#0C1B45;margin:2px 0}' +
      '.cab-tit{font-size:11.5px;font-weight:700;background:#0C1B45;color:#fff;display:inline-block;padding:3px 9px;border-radius:3px;margin-top:3px}' +
      '.aviso-demo-doc{border:1.5px solid #9E1C1C;background:#FDECEC;color:#7B1414;padding:6px 10px;border-radius:4px;font-weight:700;font-size:10px;margin-bottom:8px}' +
      '.meta-box{display:flex;flex-wrap:wrap;gap:4px 14px;border:1px solid #0C1B45;background:#F4F7FC;padding:7px 10px;border-radius:4px;margin-bottom:9px;font-size:10px}' +
      '.meta-box>div{width:calc(50% - 8px);min-width:0;word-break:break-word}' +
      '.kpis{display:flex;flex-wrap:nowrap;gap:6px;margin-bottom:10px}' +
      '.kpi{flex:1;min-width:0;border:1px solid #B5C3DE;border-top:3px solid #0C1B45;border-radius:4px;padding:5px 4px;text-align:center;background:#fff}' +
      '.kpi b{display:block;font-size:13px;color:#0C1B45;line-height:1.15}' +
      '.kpi span{font-size:8.2px;font-weight:700;color:#333;display:block;margin-top:2px}' +
      'h2{font-size:11px;font-weight:800;text-transform:uppercase;color:#fff;background:#0C1B45;padding:4px 8px;border-radius:3px;margin:11px 0 6px;letter-spacing:.4px}' +
      '.mapa-print-box{border:1.5px solid #0C1B45;border-radius:4px;padding:6px;background:#fff;page-break-inside:avoid;break-inside:avoid}' +
      '.mapa-print-img{width:100%;height:auto;display:block;border-radius:2px}' +
      '.mapa-print-leg{font-size:9px;color:#333;margin-top:5px;padding-top:4px;border-top:1px solid #D3DCEB;font-weight:600}' +
      '.estat-grade{display:flex;gap:10px;align-items:flex-start;page-break-inside:avoid;break-inside:avoid}' +
      '.estat-grade>div{flex:1}' +
      'table{width:100%;border-collapse:collapse;table-layout:fixed;margin-bottom:6px;font-size:9.5px;word-wrap:break-word;overflow-wrap:anywhere}' +
      'th{background:#E6EDF8;color:#0C1B45;text-align:left;padding:4px 6px;border:1px solid #B5C3DE;font-size:9px;text-transform:uppercase}' +
      'td{padding:4px 6px;border:1px solid #C6D1E6;vertical-align:top}' +
      '.peq{font-size:8.8px;color:#333}' +
      '.vazio-doc{text-align:center;color:#555;padding:9px;font-style:italic}' +
      '.cor-bol{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:5px;border:1px solid #0C1B45;vertical-align:middle}' +
      '.num-pin-doc{display:inline-block;min-width:18px;height:18px;line-height:18px;border-radius:50%;font-size:9px;font-weight:800;text-align:center;border:1px solid #0C1B45}' +
      '.obs-box{border:1px solid #0C1B45;padding:8px 10px;border-radius:4px;background:#F9FBFF;font-size:10px;white-space:pre-wrap;page-break-inside:avoid}' +
      '.rodape-doc{margin-top:14px;border-top:1.5px solid #0C1B45;padding-top:5px;font-size:8.6px;color:#333;display:flex;justify-content:space-between;gap:10px}' +
      '@media print{html,body{margin:0;padding:0;width:100%}@page{size:A4 portrait;margin:10mm}}' +
      '</style></head><body>' +
      '<div class="cab">' +
        '<img src="__LOGO__" alt="GCM Valparaíso de Goiás">' +
        '<div class="cab-txt">' +
          '<div class="cab-pref">PREFEITURA MUNICIPAL DE VALPARAÍSO DE GOIÁS — ESTADO DE GOIÁS</div>' +
          '<div class="cab-gcm">GUARDA CIVIL MUNICIPAL — CENTRO DE CONTROLE OPERACIONAL (CCO)</div>' +
          '<div class="cab-tit">RELATÓRIO DE INTELIGÊNCIA — MANCHA CRIMINAL E MAPA CRIMINAL</div>' +
        '</div>' +
      '</div>' +
      (r.usarDemo
        ? '<div class="aviso-demo-doc">AVISO DE DEMONSTRAÇÃO: ESTE DOCUMENTO UTILIZA A BASE DE REPORTAGENS PÚBLICAS DE 2026 (ANONIMIZADA) APENAS PARA APRESENTAÇÃO DO SISTEMA. OS DADOS OFICIAIS DA GCM PERMANECEM SEPARADOS NO BANCO DO CCO.</div>'
        : '') +
      '<div class="meta-box">' +
        '<div><b>PERÍODO ANALISADO:</b> ' + esc(r.rotuloPeriodo) + '</div>' +
        '<div><b>ESCOPO CRIMINAL:</b> ' + esc(r.escopo) + '</div>' +
        '<div><b>FAIXA DE HORÁRIO:</b> ' + esc(r.horarioTxt) + '</div>' +
        '<div><b>CÁLCULO DA MANCHA:</b> ' + esc(r.pesoTxt) + '</div>' +
        '<div><b>VISUALIZAÇÃO CARTOGRÁFICA:</b> ' + esc(estiloTxt) + '</div>' +
        '<div><b>PROTOCOLO:</b> ' + esc(r.protocolo) + '</div>' +
        (r.destinatario ? '<div style="width:100%"><b>DESTINATÁRIO / AUTORIDADE:</b> ' + esc(r.destinatario) + '</div>' : '') +
        '<div><b>EMITIDO POR:</b> ' + esc(r.emitidoPor) + '</div>' +
        '<div><b>DATA/HORA DE EMISSÃO:</b> ' + esc(r.emitidoEm) + '</div>' +
      '</div>' +
      '<div class="kpis">' +
        '<div class="kpi"><b>' + r.lista.length + '</b><span>OCORRÊNCIAS</span></div>' +
        '<div class="kpi"><b>' + r.geo.length + '</b><span>MAPEADAS</span></div>' +
        '<div class="kpi"><b>' + esc(r.rankSetor[0] ? up(r.rankSetor[0][0]) : '-') + '</b><span>SETOR MAIS CRÍTICO</span></div>' +
        '<div class="kpi"><b>' + esc(r.rankHorario[0] && r.rankHorario[0][1] > 0 ? up(rotuloFaixaHorario(r.rankHorario[0][0]).split(' ')[0]) : '-') + '</b><span>HORÁRIO DE PICO</span></div>' +
        '<div class="kpi"><b>' + (r.rankCrime[0] ? r.rankCrime[0][1] : 0) + '</b><span>PICO DE INCIDÊNCIA</span></div>' +
      '</div>' +
      '<h2>1. Representação Cartográfica — Mancha Criminal e Mapa de Incidências</h2>' +
      '<div class="mapa-print-box">' +
        (imgMapaDataUrl
          ? '<img class="mapa-print-img" src="' + imgMapaDataUrl + '" alt="Print da Mancha Criminal de Valparaíso de Goiás">'
          : '<div class="vazio-doc">IMAGEM DO MAPA INDISPONÍVEL NESTE MOMENTO.</div>') +
        '<div class="mapa-print-leg">' + esc(legendaMapaTxt) + '</div>' +
      '</div>' +
      '<h2>2. Diagnóstico Estatístico — Setores Territoriais, Horários e Crimes Mais Incidentes</h2>' +
      '<div class="estat-grade">' +
        '<div>' +
          '<table><thead><tr><th>SETOR TERRITORIAL</th><th>ÁREA</th><th style="text-align:center">QTD.</th><th style="text-align:center">%</th></tr></thead><tbody>' + linhasSetor + '</tbody></table>' +
        '</div>' +
        '<div>' +
          '<table><thead><tr><th>FAIXA DE HORÁRIO</th><th style="text-align:center">QTD.</th><th style="text-align:center">%</th></tr></thead><tbody>' + linhasHora + '</tbody></table>' +
        '</div>' +
      '</div>' +
      '<div class="rel-bloco">' +
        '<table><thead><tr><th style="width:7%;text-align:center">#</th><th style="width:71%">CRIME / CONDUTA REGISTRADA (MAIS INCIDENTES)</th><th style="width:11%;text-align:center">QTD.</th><th style="width:11%;text-align:center">%</th></tr></thead><tbody>' + linhasCrimes + '</tbody></table>' +
      '</div>' +
      '<h2>3. Relação Detalhada das Ocorrências Mapeadas (' + r.geo.length + (r.semGeo > 0 ? ' mapeadas + ' + r.semGeo + ' sem coordenadas' : '') + ')</h2>' +
      '<table><thead><tr><th style="width:6%;text-align:center">Nº</th><th style="width:14%">DATA / HORA</th><th style="width:10%">SETOR</th><th style="width:22%">LOCAL / BAIRRO</th><th style="width:32%">CRIME / DESCRIÇÃO</th><th style="width:16%">' + (r.usarDemo ? 'FONTE PÚBLICA' : 'VIATURA / DESFECHO') + '</th></tr></thead><tbody>' + linhasDet + '</tbody></table>' +
      (r.obs ? '<h2>4. Análise Tática / Considerações para as Autoridades</h2><div class="obs-box">' + esc(r.obs) + '</div>' : '') +
      '<div class="rodape-doc"><span>SISTEMA CCO VIATURAS — GCM VALPARAÍSO DE GOIÁS · PROTOCOLO ' + esc(r.protocolo) + '</span><span>EMITIDO POR ' + esc(r.emitidoPor) + ' EM ' + esc(r.emitidoEm) + '</span></div>' +
      '</body></html>';
  }

  function abrirRelatorioManchaCriminal() {
    if ($('painelManchaMapa')) $('painelManchaMapa').classList.add('oculto');
    const hoje = new Date();
    const hojeYmd = hoje.getFullYear() + '-' + p2(hoje.getMonth() + 1) + '-' + p2(hoje.getDate());
    const d30 = new Date(Date.now() - 30 * 86400000);
    const d30Ymd = d30.getFullYear() + '-' + p2(d30.getMonth() + 1) + '-' + p2(d30.getDate());
    const cats = ['Todas'].concat(categoriasConhecidas());
    const perInit = String(manchaEstado.periodoHoras != null ? manchaEstado.periodoHoras : 720);
    const fonteInit = manchaEstado.modoDemo ? 'demo2026' : 'oficial';
    const catInit = (manchaEstado.modo === 'filtro' && manchaEstado.categoria) ? manchaEstado.categoria : 'Todas';
    const crimeInit = (manchaEstado.modo === 'filtro' && manchaEstado.crimeEspecifico) ? manchaEstado.crimeEspecifico : '';

    const corpo =
      '<div class="res-filtros">' +
        '<div class="grade-2">' +
          '<div><label for="rmFonte">Base de dados do relatório</label>' +
            '<select id="rmFonte">' +
              '<option value="oficial"' + (fonteInit === 'oficial' ? ' selected' : '') + '>Base Oficial do CCO (Ocorrências registradas pela GCM)</option>' +
              '<option value="demo2026"' + (fonteInit === 'demo2026' ? ' selected' : '') + '>Exemplos Reais da Imprensa 2026 (Demonstração)</option>' +
            '</select></div>' +
          '<div><label for="rmEstilo">Tipo de mapa no relatório (print)</label>' +
            '<select id="rmEstilo">' +
              '<option value="completo" selected>Mancha Criminal + Pinos Numerados + Setores</option>' +
              '<option value="mancha">Somente Mancha Criminal (Calor) + Setores</option>' +
              '<option value="pinos">Somente Mapa Criminal (Pinos Numerados) + Setores</option>' +
            '</select></div>' +
        '</div>' +
        '<div class="grade-2">' +
          '<div><label for="rmPeriodo">Período do relatório</label>' +
            '<select id="rmPeriodo">' +
              '<option value="24"' + (perInit === '24' ? ' selected' : '') + '>Últimas 24 horas</option>' +
              '<option value="168"' + (perInit === '168' ? ' selected' : '') + '>Últimos 7 dias (1 semana)</option>' +
              '<option value="360"' + (perInit === '360' ? ' selected' : '') + '>Últimos 15 dias</option>' +
              '<option value="720"' + (perInit === '720' ? ' selected' : '') + '>Últimos 30 dias</option>' +
              '<option value="1440"' + (perInit === '1440' ? ' selected' : '') + '>Últimos 60 dias</option>' +
              '<option value="2160"' + (perInit === '2160' ? ' selected' : '') + '>Últimos 90 dias</option>' +
              '<option value="4320"' + (perInit === '4320' ? ' selected' : '') + '>Últimos 180 dias</option>' +
              '<option value="8760"' + (perInit === '8760' ? ' selected' : '') + '>Último ano (365 dias)</option>' +
              '<option value="0"' + (perInit === '0' ? ' selected' : '') + '>Todo o histórico</option>' +
              '<option value="custom">Período personalizado (escolher datas)</option>' +
            '</select></div>' +
          '<div><label for="rmHorario">Faixa de horário</label>' +
            '<select id="rmHorario">' +
              '<option value="todos"' + (manchaEstado.horario === 'todos' ? ' selected' : '') + '>Todos os horários</option>' +
              '<option value="madrugada"' + (manchaEstado.horario === 'madrugada' ? ' selected' : '') + '>Madrugada (00h às 06h)</option>' +
              '<option value="manha"' + (manchaEstado.horario === 'manha' ? ' selected' : '') + '>Manhã (06h às 12h)</option>' +
              '<option value="tarde"' + (manchaEstado.horario === 'tarde' ? ' selected' : '') + '>Tarde (12h às 18h)</option>' +
              '<option value="noite"' + (manchaEstado.horario === 'noite' ? ' selected' : '') + '>Noite (18h às 00h)</option>' +
            '</select></div>' +
        '</div>' +
        '<div id="rmDatasCustom" class="grade-2 oculto">' +
          '<div><label for="rmDataIni">Data inicial</label><input type="date" id="rmDataIni" value="' + d30Ymd + '"></div>' +
          '<div><label for="rmDataFim">Data final</label><input type="date" id="rmDataFim" value="' + hojeYmd + '"></div>' +
        '</div>' +
        '<div class="grade-2">' +
          '<div><label for="rmCategoria">Categoria criminal</label>' +
            '<select id="rmCategoria">' +
              cats.map((c) => '<option value="' + esc(c) + '"' + (c === catInit ? ' selected' : '') + '>' + esc(c === 'Todas' ? 'Total (Todos os Crimes)' : c) + '</option>').join('') +
            '</select></div>' +
          '<div><label for="rmPeso">Cálculo da mancha</label>' +
            '<select id="rmPeso">' +
              '<option value="incidencia"' + (manchaEstado.peso === 'incidencia' ? ' selected' : '') + '>Por Quantidade (Incidência)</option>' +
              '<option value="gravidade"' + (manchaEstado.peso === 'gravidade' ? ' selected' : '') + '>Por Gravidade (Peso Criminal)</option>' +
            '</select></div>' +
        '</div>' +
        (crimeInit
          ? '<div id="rmCrimeBox" class="pmm-crime-ativo"><span>Crime específico filtrado: <b>' + esc(crimeInit) + '</b></span><button type="button" class="btn btn-mini" id="btnRmLimparCrime">Incluir todos</button></div>'
          : '') +
        '<div class="grade-2">' +
          '<div><label for="rmDestinatario">Destinatário / Autoridade (opcional)</label><input type="text" id="rmDestinatario" placeholder="EX.: COMANDO GCM / PREFEITURA / MINISTÉRIO PÚBLICO"></div>' +
          '<div><label for="rmRaio">Alcance da mancha no mapa</label>' +
            '<select id="rmRaio">' +
              '<option value="compacto"' + (manchaEstado.raio === 'compacto' ? ' selected' : '') + '>Compacto (rua / quadra)</option>' +
              '<option value="medio"' + (manchaEstado.raio === 'medio' ? ' selected' : '') + '>Médio (bairro)</option>' +
              '<option value="amplo"' + (manchaEstado.raio === 'amplo' ? ' selected' : '') + '>Amplo (setor / região)</option>' +
            '</select></div>' +
        '</div>' +
        '<label for="rmObs">Análise Tática / Recomendações para as Autoridades (opcional)</label>' +
        '<textarea id="rmObs" rows="2" placeholder="EX.: SOLICITAÇÃO DE REFORÇO DE PATRULHAMENTO NO SETOR 01 E EIXO DA BR-040 NO PERÍODO NOTURNO..."></textarea>' +
      '</div>' +
      '<div id="rmStatusMapa" class="card-meta" style="margin-bottom:6px">Preparando prévia do relatório e print do mapa...</div>' +
      '<div id="rmPreviaDoc" class="res-previa-doc"></div>';

    let crimeEspecificoAtual = crimeInit;
    let imgMapaAtual = '';
    let htmlDocAtual = '';
    let renderToken = 0;

    const lerCfgRm = () => {
      const selP = $('rmPeriodo');
      return {
        fonte: $('rmFonte').value,
        estiloMapa: $('rmEstilo').value,
        periodo: selP.value,
        periodoTexto: selP.selectedOptions[0] ? selP.selectedOptions[0].text : '',
        dataIni: $('rmDataIni') ? $('rmDataIni').value : '',
        dataFim: $('rmDataFim') ? $('rmDataFim').value : '',
        horario: $('rmHorario').value,
        categoria: $('rmCategoria').value,
        crimeEspecifico: crimeEspecificoAtual,
        peso: $('rmPeso').value,
        raio: $('rmRaio').value,
        destinatario: $('rmDestinatario').value,
        obs: $('rmObs').value
      };
    };

    const nomePdfMancha = () => {
      const cfg = lerCfgRm();
      const dt = hojeYmd;
      const tag = cfg.fonte === 'demo2026' ? '-demo2026' : '';
      return 'Relatorio-Mancha-Criminal-GCM-' + dt + tag + '.pdf';
    };

    const atualizarRelatorioMancha = async () => {
      const meuToken = ++renderToken;
      const cfg = lerCfgRm();
      const st = $('rmStatusMapa');
      if (st) st.textContent = 'Gerando imagem de alta resolução do mapa e da mancha criminal...';
      const r = coletarDadosRelatorioMancha(cfg);
      const imgUrl = await gerarImagemMapaMancha(r.geo, {
        mostrarMancha: cfg.estiloMapa !== 'pinos',
        mostrarPinos: cfg.estiloMapa !== 'mancha',
        mostrarSetores: true,
        peso: cfg.peso,
        raio: cfg.raio
      });
      if (meuToken !== renderToken) return;
      imgMapaAtual = imgUrl;
      htmlDocAtual = htmlDocumentoManchaCriminal(cfg, imgUrl);
      renderPreviaHtmlNoContainer($('rmPreviaDoc'), htmlDocAtual);
      if (st) {
        st.textContent = 'Prévia pronta (' + r.lista.length + ' ocorrência(s), ' + r.geo.length + ' no mapa). Clique em Imprimir ou Baixar PDF abaixo.';
      }
    };

    const botoesRm = [
      { rotulo: 'Fechar', fn: fecharModal },
      { rotulo: 'Copiar Resumo WhatsApp', fn: async () => {
        const txt = textoRelatorioMancha(lerCfgRm());
        try { await navigator.clipboard.writeText(txt); toast('Resumo da Mancha Criminal copiado para o WhatsApp!'); }
        catch (e) { toast('Não foi possível copiar automaticamente.', true); }
      } },
      { rotulo: 'Baixar Print do Mapa (.png)', fn: () => {
        if (!imgMapaAtual) { toast('Aguarde o mapa terminar de carregar.', true); return; }
        const a = document.createElement('a');
        a.href = imgMapaAtual;
        a.download = 'Mancha-Criminal-GCM-' + hojeYmd + '.png';
        document.body.appendChild(a);
        a.click();
        a.remove();
        toast('Print do mapa baixado em PNG!');
      } },
      { rotulo: 'Imprimir', fn: async () => {
        if (!htmlDocAtual) await atualizarRelatorioMancha();
        const r = await window.ccoAPI.salvarRelatorioPdf(htmlDocAtual, nomePdfMancha(), true);
        if (r && !r.ok && !r.cancelado) toast('Falha ao imprimir: ' + r.erro, true);
      } },
      { rotulo: 'Baixar PDF (.pdf)', classe: 'btn-primario', fn: async () => {
        if (!htmlDocAtual) await atualizarRelatorioMancha();
        toast('Gerando PDF oficial da Mancha Criminal com mapa...');
        const r = await window.ccoAPI.salvarRelatorioPdf(htmlDocAtual, nomePdfMancha(), false);
        if (r && r.ok) toast('PDF gerado: ' + r.caminho);
        else if (r && !r.cancelado) toast('Falha ao gerar PDF: ' + r.erro, true);
      } }
    ];

    abrirModal('Relatório Oficial — Mancha Criminal e Mapa Criminal', corpo, botoesRm);

    $('rmPeriodo').addEventListener('change', () => {
      $('rmDatasCustom').classList.toggle('oculto', $('rmPeriodo').value !== 'custom');
      atualizarRelatorioMancha();
    });
    ['rmFonte', 'rmEstilo', 'rmHorario', 'rmCategoria', 'rmPeso', 'rmRaio', 'rmDataIni', 'rmDataFim'].forEach((id) => {
      if ($(id)) $(id).addEventListener('change', () => {
        if (id === 'rmCategoria') {
          crimeEspecificoAtual = '';
          if ($('rmCrimeBox')) $('rmCrimeBox').classList.add('oculto');
        }
        atualizarRelatorioMancha();
      });
    });
    let timerTxtRm = null;
    ['rmDestinatario', 'rmObs'].forEach((id) => {
      if ($(id)) $(id).addEventListener('input', () => {
        clearTimeout(timerTxtRm);
        timerTxtRm = setTimeout(() => {
          htmlDocAtual = htmlDocumentoManchaCriminal(lerCfgRm(), imgMapaAtual);
          renderPreviaHtmlNoContainer($('rmPreviaDoc'), htmlDocAtual);
        }, 250);
      });
    });
    if ($('btnRmLimparCrime')) {
      $('btnRmLimparCrime').addEventListener('click', () => {
        crimeEspecificoAtual = '';
        if ($('rmCrimeBox')) $('rmCrimeBox').classList.add('oculto');
        atualizarRelatorioMancha();
      });
    }

    atualizarRelatorioMancha();
  }

  // ================= Mapeamento de Pontos (30 em 30 min) e Relatórios PDF (Exclusivo Administrador) =================
  function registrarPontoMapeamentoTurno(v, motivo, extra) {
    if (!dados || !v || v.lat == null || v.lon == null) return false;
    const lat = Number(v.lat);
    const lon = Number(v.lon);
    if (!isFinite(lat) || !isFinite(lon)) return false;

    dados.pontosTurno = Array.isArray(dados.pontosTurno) ? dados.pontosTurno : [];
    const agoraIso = (extra && extra.em) || new Date().toISOString();
    const agoraMs = Date.parse(agoraIso) || Date.now();
    const dentroValp = pontoDentroDeValparaiso(lat, lon);
    const setorDet = setorDoPonto(lat, lon);
    const geoCacheInit = obterGeoCacheConfirmado(lat, lon);
    const regiaoForaEst = !dentroValp ? (geoCacheInit && geoCacheInit.regiaoCidade ? geoCacheInit.regiaoCidade : 'Localidade em verificação') : '';
    const setorAtual = setorDet || (dentroValp ? (v.setor || 'Valparaíso de Goiás') : ('Fora de Valparaíso — ' + regiaoForaEst));
    const ult = [...dados.pontosTurno].reverse().find((p) => p.vtrId === v.id);

    // Ciclo oficial de 30 minutos por viatura (separado por viatura):
    // Registra imediatamente se for evento forçado (manual, endereço, relato, início GPS, ciclo 30 min),
    // se mudou de setor ou se saiu/entrou no perímetro de Valparaíso; caso contrário aguarda 30 minutos.
    const mudouPerimetro = !!(ult && (!!ult.foraValparaiso !== !dentroValp));
    if (ult && !(extra && extra.forcar) && !mudouPerimetro) {
      const ultMs = Date.parse(ult.em || 0) || 0;
      const diffMin = (agoraMs - ultMs) / 60000;
      if (ult.setor === setorAtual && diffMin < 30) {
        return false;
      }
    }

    const pltAt = dados.plantao && dados.plantao.atual;
    const autor = resolverAutorAtualParaAuditoria();
    const chefeComp = Array.isArray(v.composicao) ? v.composicao.find((c) => c.chefe) : null;
    const efChefe = chefeComp ? efetivoPor(chefeComp.matricula) : null;
    const equipeTxt = (Array.isArray(v.composicao) && v.composicao.length)
      ? v.composicao.map((c) => {
          const e = efetivoPor(c.matricula);
          return (c.chefe ? '01 ' : '') + (e ? e.nome : c.matricula);
        }).join(', ')
      : '-';

    const geoCache = geoCacheInit;
    const endInit = (extra && extra.localTexto)
      ? String(extra.localTexto)
      : (geoCache ? geoCache.enderecoCompleto : '');

    const novoPonto = {
      id: uid(),
      em: agoraIso,
      vtrId: v.id,
      prefixo: v.prefixo,
      placa: v.placa || '-',
      status: v.status || '-',
      setorDesignado: v.setor || '-',
      setor: setorAtual,
      foraValparaiso: !dentroValp,
      regiaoExterna: !dentroValp ? (geoCache ? geoCache.regiaoCidade : regiaoForaEst) : '',
      enderecoCompleto: endInit,
      cep: geoCache ? (geoCache.cep || '') : '',
      lat,
      lon,
      motivo: String(motivo || 'Registro de posição (ciclo 30 min)'),
      localTexto: (extra && extra.localTexto) ? String(extra.localTexto) : '',
      fonte: String(v.fonteLoc || '-'),
      chefeEquipe: efChefe ? (efChefe.nome + ' (Mat. ' + efChefe.matricula + ')') : (chefeComp ? chefeComp.matricula : '-'),
      equipe: equipeTxt,
      operadorCco: pltAt ? formatarAutorCurto(pltAt) : formatarAutorCurto(autor),
      plantao: pltAt && pltAt.plantao ? up(pltAt.plantao) : '-'
    };

    dados.pontosTurno.push(novoPonto);
    if (dados.pontosTurno.length > 2500) {
      dados.pontosTurno = dados.pontosTurno.slice(-2500);
    }

    // Resolve o endereço completo + CEP em segundo plano para já ficar salvo na nuvem
    if (!novoPonto.enderecoCompleto || !novoPonto.cep || novoPonto.foraValparaiso) {
      reverterEnderecoCompleto(lat, lon).then((geo) => {
        if (!geo) return;
        let alterou = false;
        if (geo.enderecoCompleto && novoPonto.enderecoCompleto !== geo.enderecoCompleto) {
          novoPonto.enderecoCompleto = geo.enderecoCompleto;
          alterou = true;
        }
        if (geo.cep && novoPonto.cep !== geo.cep) {
          novoPonto.cep = geo.cep;
          alterou = true;
        }
        const dentroConfirmado = pontoDentroDeValparaiso(lat, lon, null, geo);
        novoPonto.foraValparaiso = !dentroConfirmado;
        v.enderecoAtual = geo.enderecoCompleto || v.enderecoAtual || '';
        v.regiaoAtual = geo.regiaoCidade || v.regiaoAtual || '';
        if (novoPonto.foraValparaiso) {
          novoPonto.regiaoExterna = geo.confirmado ? geo.regiaoCidade : 'Localidade não confirmada (ver coordenadas)';
          novoPonto.setor = 'Fora de Valparaíso — ' + novoPonto.regiaoExterna;
          alterou = true;
        } else if (geo.confirmado) {
          novoPonto.regiaoExterna = '';
          novoPonto.setor = setorDoPonto(lat, lon) || v.setor || 'Valparaíso de Goiás';
          alterou = true;
        }
        if (alterou) salvar();
      }).catch(() => {});
    }

    return true;
  }

  function executarCicloRegistro30Minutos() {
    if (!dados || !Array.isArray(dados.frota) || ehLeitura()) return;
    const agoraMs = Date.now();
    let registrouAlgum = false;
    dados.frota.forEach((v) => {
      if (v.lat == null || v.lon == null) return;
      if (RESTRITOS.includes(v.status)) return;
      const ult = [...(dados.pontosTurno || [])].reverse().find((p) => p.vtrId === v.id);
      const ultMs = ult ? (Date.parse(ult.em || 0) || 0) : 0;
      const diffMin = (agoraMs - ultMs) / 60000;
      if (!ult || diffMin >= 30) {
        const fora = !pontoDentroDeValparaiso(Number(v.lat), Number(v.lon));
        const mot = fora
          ? 'Registro periódico (ciclo 30 min) — Fora de Valparaíso'
          : 'Registro periódico (ciclo 30 min)';
        if (registrarPontoMapeamentoTurno(v, mot, { forcar: true })) {
          registrouAlgum = true;
        }
      }
    });
    if (registrouAlgum) salvar();
  }

  async function enriquecerEnderecosPontos(pontos) {
    const lista = Array.isArray(pontos) ? pontos : [];
    const chavesVistas = new Set();
    for (let i = 0; i < lista.length; i++) {
      const p = lista[i];
      if (!p || !isFinite(Number(p.lat)) || !isFinite(Number(p.lon))) continue;
      const la = Number(p.lat);
      const lo = Number(p.lon);
      const dentroValp = pontoDentroDeValparaiso(la, lo);
      p.foraValparaiso = !dentroValp;
      const precisaGeo = !p.enderecoConfirmado || !p.enderecoCompleto || (p.foraValparaiso && (!p.regiaoExterna || p.regiaoExterna.indexOf('verificação') >= 0));
      if (!precisaGeo) continue;
      const chave = chaveGeoCoord(la, lo);
      // Respeita limite cortês do Nominatim se houver muitas coordenadas distintas não cacheadas
      const jaCache = !!(cacheGeoReversoMem[chave] && cacheGeoReversoMem[chave].confirmado && cacheGeoReversoMem[chave].enderecoCompleto);
      if (!jaCache && chavesVistas.size > 0) {
        await new Promise((res) => setTimeout(res, 220));
      }
      chavesVistas.add(chave);
      const geo = await reverterEnderecoCompleto(la, lo);
      if (geo) {
        const dentroReal = pontoDentroDeValparaiso(la, lo, null, geo);
        p.foraValparaiso = !dentroReal;
        p.enderecoConfirmado = !!geo.confirmado;
        p.fonteGeo = geo.fonteGeo || '';
        p.enderecoCompleto = geo.enderecoCompleto || ('Endereço não confirmado — Latitude ' + la.toFixed(5) + ', Longitude ' + lo.toFixed(5));
        p.cep = geo.cep || p.cep || '';
        if (p.foraValparaiso) {
          p.regiaoExterna = geo.confirmado ? (geo.regiaoCidade || 'Fora de Valparaíso') : 'Localidade não confirmada (ver coordenadas)';
          p.setor = 'Fora de Valparaíso — ' + p.regiaoExterna;
        } else {
          p.regiaoExterna = '';
          p.setor = setorDoPonto(la, lo) || p.setorDesignado || 'Valparaíso de Goiás';
        }
      }
    }
    return lista;
  }

  function coletarDadosMapeamentoTurno(cfg) {
    const agora = new Date();
    const pltAt = dados.plantao && dados.plantao.atual;
    let iniMs = 0;
    let fimMs = agora.getTime();
    let rotuloPeriodo = '';

    if (cfg.modo === 'plantao_atual' && pltAt && pltAt.assumidoEm) {
      iniMs = Date.parse(pltAt.assumidoEm) || (agora.getTime() - 12 * 3600000);
      fimMs = agora.getTime();
      rotuloPeriodo = 'PLANTÃO CCO ATUAL (DESDE ' + fmtDataHoraCurta(pltAt.assumidoEm) + ')';
    } else if (cfg.modo === 'custom' && cfg.dataIni && cfg.dataFim) {
      iniMs = new Date(cfg.dataIni + 'T00:00:00').getTime();
      fimMs = new Date(cfg.dataFim + 'T23:59:59').getTime();
      rotuloPeriodo = 'DE ' + cfg.dataIni.split('-').reverse().join('/') + ' A ' + cfg.dataFim.split('-').reverse().join('/');
    } else {
      const horas = Number(cfg.horas) || 12;
      iniMs = agora.getTime() - horas * 3600000;
      fimMs = agora.getTime();
      rotuloPeriodo = cfg.periodoTexto || ('ÚLTIMAS ' + horas + ' HORAS');
    }

    const vtrFiltro = cfg.vtrId || 'todas';
    let pontos = (dados.pontosTurno || [])
      .filter((p) => {
        const t = Date.parse(p.em || 0);
        if (isNaN(t) || t < iniMs || t > fimMs) return false;
        if (vtrFiltro !== 'todas' && p.vtrId !== vtrFiltro) return false;
        return true;
      })
      .map((p) => {
        const copia = Object.assign({}, p);
        const la = Number(copia.lat);
        const lo = Number(copia.lon);
        const dentroValp = pontoDentroDeValparaiso(la, lo);
        copia.foraValparaiso = !dentroValp;
        if (!dentroValp && !String(copia.setor || '').toUpperCase().includes('FORA')) {
          const gC = obterGeoCacheConfirmado(la, lo);
          copia.regiaoExterna = (gC && gC.regiaoCidade) || copia.regiaoExterna || 'Localidade em verificação';
          copia.setor = 'Fora de Valparaíso — ' + copia.regiaoExterna;
        }
        return copia;
      })
      .sort((a, b) => new Date(a.em) - new Date(b.em));

    // Garante que viaturas posicionadas no mapa que ainda não tinham histórico no intervalo apareçam com sua posição atual real
    const vtrsComPonto = new Set(pontos.map((p) => p.vtrId));
    dados.frota.forEach((v) => {
      if (vtrFiltro !== 'todas' && v.id !== vtrFiltro) return;
      if (vtrsComPonto.has(v.id)) return;
      if (v.lat != null && v.lon != null) {
        const la = Number(v.lat);
        const lo = Number(v.lon);
        const dentroValp = pontoDentroDeValparaiso(la, lo);
        const gCur = obterGeoCacheConfirmado(la, lo);
        const regExt = !dentroValp ? ((gCur && gCur.regiaoCidade) || v.regiaoAtual || 'Localidade em verificação') : '';
        const sReal = setorDoPonto(la, lo) || (dentroValp ? (v.setor || 'Valparaíso de Goiás') : ('Fora de Valparaíso — ' + regExt));
        pontos.push({
          id: 'cur-' + v.id,
          em: v.atualizadoEm || agora.toISOString(),
          vtrId: v.id,
          prefixo: v.prefixo,
          placa: v.placa || '-',
          status: v.status || '-',
          setorDesignado: v.setor || '-',
          setor: sReal,
          foraValparaiso: !dentroValp,
          regiaoExterna: regExt,
          enderecoCompleto: (v.relato && v.relato.local) || '',
          cep: '',
          lat: la,
          lon: lo,
          motivo: dentroValp ? 'Posição atual registrada no mapa' : 'Posição atual fora do perímetro de Valparaíso',
          localTexto: (v.relato && v.relato.local) || '',
          fonte: v.fonteLoc || '-',
          chefeEquipe: '-',
          equipe: resumoComp(v) || '-',
          operadorCco: pltAt ? formatarAutorCurto(pltAt) : '-',
          plantao: pltAt && pltAt.plantao ? up(pltAt.plantao) : '-'
        });
      }
    });

    if (cfg.somenteForaValparaiso) {
      pontos = pontos.filter((p) => p.foraValparaiso);
    }

    const porVtr = {};
    const porSetor = {};
    const gruposVtr = {};
    pontos.forEach((p) => {
      porVtr[p.prefixo] = (porVtr[p.prefixo] || 0) + 1;
      porSetor[p.setor] = (porSetor[p.setor] || 0) + 1;
      if (!gruposVtr[p.vtrId]) {
        const vObj = viaturaPorId(p.vtrId);
        gruposVtr[p.vtrId] = {
          vtrId: p.vtrId,
          prefixo: p.prefixo,
          placa: (vObj && vObj.placa) || p.placa || '-',
          modelo: (vObj && vObj.modelo) || '-',
          setorDesignado: (vObj && vObj.setor) || p.setorDesignado || '-',
          status: (vObj && vObj.status) || p.status || '-',
          equipe: (vObj && resumoComp(vObj)) || p.equipe || '-',
          pontos: []
        };
      }
      gruposVtr[p.vtrId].pontos.push(p);
    });

    const listaGruposVtr = Object.values(gruposVtr).sort((a, b) => a.prefixo.localeCompare(b.prefixo));
    const rankVtr = Object.entries(porVtr).sort((a, b) => b[1] - a[1]);
    const rankSetor = Object.entries(porSetor).sort((a, b) => b[1] - a[1]);
    const pontosFora = pontos.filter((p) => p.foraValparaiso);

    const autor = resolverAutorAtualParaAuditoria();
    const uAt = window.ccoAuth ? window.ccoAuth.usuarioAtual() : null;
    const emitidoPor = up((uAt && (uAt.nomeCompleto || uAt.nome)) || autor.nome || 'ADMINISTRADOR');
    const emitidoEm = agora.toLocaleString('pt-BR');
    const protocolo = (window.ccoAuth && window.ccoAuth.gerarProtocolo)
      ? window.ccoAuth.gerarProtocolo('MAP-TURNO|' + rotuloPeriodo + '|' + pontos.length + '|' + (cfg.somenteForaValparaiso ? 'EXT' : vtrFiltro) + '|' + emitidoEm)
      : ('CCO-MAP-' + pontos.length);

    const vtrObj = vtrFiltro !== 'todas' ? viaturaPorId(vtrFiltro) : null;
    const escopoVtr = cfg.somenteForaValparaiso
      ? 'VIATURAS COM REGISTRO FORA DE VALPARAÍSO DE GOIÁS'
      : (vtrObj ? (vtrObj.prefixo + ' (' + (vtrObj.placa || '-') + ')') : 'TODAS AS VIATURAS (SEPARADAS POR VIATURA)');
    const operadorResp = pltAt
      ? (up(pltAt.nomeCompleto || pltAt.nome || pltAt.login) + (pltAt.matricula ? ' (MAT. ' + pltAt.matricula + ')' : '') + (pltAt.plantao ? ' · PLANTÃO ' + up(pltAt.plantao) : ''))
      : 'NÃO ASSUMIDO NO MOMENTO';

    return {
      pontos,
      pontosFora,
      gruposVtr: listaGruposVtr,
      rankVtr,
      rankSetor,
      rotuloPeriodo: up(rotuloPeriodo),
      escopoVtr: up(escopoVtr),
      operadorResp,
      destinatario: up((cfg.destinatario || '').trim()),
      obs: up((cfg.obs || '').trim()),
      somenteForaValparaiso: !!cfg.somenteForaValparaiso,
      vtrUnica: vtrFiltro !== 'todas',
      emitidoPor,
      emitidoEm,
      protocolo
    };
  }

  // Renderizador Cartográfico Nativo em HTML5 Canvas (igual à Mancha Criminal — 100% garantido online e offline, sem depender de html2canvas)
  async function gerarImagemMapaTurno(pontos, opcoes) {
    const W = 1160;
    const H = 600;
    const opts = Object.assign({
      tituloMapa: 'MAPEAMENTO CARTOGRÁFICO DO TURNO — VALPARAÍSO DE GOIÁS',
      incluirSetoresValparaiso: true
    }, opcoes || {});

    const lats = [];
    const lons = [];
    (pontos || []).forEach((p) => {
      if (isFinite(Number(p.lat)) && isFinite(Number(p.lon))) {
        lats.push(Number(p.lat));
        lons.push(Number(p.lon));
      }
    });

    const areas = (dados && dados.config && dados.config.areasSetores) || {};
    const listaSet = listaSetores();
    if (opts.incluirSetoresValparaiso) {
      listaSet.forEach((s) => {
        const pts = areas[s];
        if (Array.isArray(pts) && pts.length >= 3) {
          pts.forEach((pt) => { lats.push(Number(pt[0])); lons.push(Number(pt[1])); });
        }
      });
    }
    if (!lats.length) {
      lats.push(CENTRO.lat - 0.022, CENTRO.lat + 0.022);
      lons.push(CENTRO.lon - 0.028, CENTRO.lon + 0.028);
    }

    const minLat = Math.min.apply(null, lats);
    const maxLat = Math.max.apply(null, lats);
    const minLon = Math.min.apply(null, lons);
    const maxLon = Math.max.apply(null, lons);

    // Suporta zoom de 15 até 10 para enquadrar perfeitamente Valparaíso + Gama / Santa Maria / Novo Gama / Brasília quando houver ponto externo
    let zoom = 11;
    for (let zTest = 15; zTest >= 10; zTest--) {
      const spanX = Math.abs(mercX(maxLon, zTest) - mercX(minLon, zTest));
      const spanY = Math.abs(mercY(minLat, zTest) - mercY(maxLat, zTest));
      if (spanX <= W * 0.78 && spanY <= H * 0.72) {
        zoom = zTest;
        break;
      }
    }

    const cx = (mercX(minLon, zoom) + mercX(maxLon, zoom)) / 2;
    const cy = (mercY(minLat, zoom) + mercY(maxLat, zoom)) / 2;
    const originX = cx - W / 2;
    const originY = cy - H / 2;
    const toPx = (lat, lon) => ({ x: mercX(lon, zoom) - originX, y: mercY(lat, zoom) - originY });

    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');

    // 1. Fundo cartográfico limpo + grade
    ctx.fillStyle = '#EEF3F9';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(12, 27, 69, 0.08)';
    ctx.lineWidth = 1;
    for (let gx = 0; gx < W; gx += 64) {
      ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, H); ctx.stroke();
    }
    for (let gy = 0; gy < H; gy += 64) {
      ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke();
    }

    // 2. Carrega tiles reais do OpenStreetMap via CORS
    const txMin = Math.floor(originX / 256);
    const txMax = Math.floor((originX + W) / 256);
    const tyMin = Math.floor(originY / 256);
    const tyMax = Math.floor((originY + H) / 256);
    const maxTileIdx = Math.pow(2, zoom) - 1;
    const promTiles = [];
    for (let tx = txMin; tx <= txMax; tx++) {
      for (let ty = tyMin; ty <= tyMax; ty++) {
        if (tx < 0 || ty < 0 || tx > maxTileIdx || ty > maxTileIdx) continue;
        promTiles.push(carregarTileOsmCors(zoom, tx, ty).then((img) => ({ img, tx, ty })));
      }
    }
    const tilesCarregados = await Promise.all(promTiles);
    let qtdTilesOk = 0;
    tilesCarregados.forEach((t) => {
      if (!t.img) return;
      try {
        ctx.drawImage(t.img, Math.round(t.tx * 256 - originX), Math.round(t.ty * 256 - originY), 256, 256);
        qtdTilesOk++;
      } catch (e) { /* ignora tile invalido */ }
    });

    if (qtdTilesOk === 0) {
      const refs = [
        [-16.0755, -47.9825, 'Valparaíso I (Etapas A-E)'],
        [-16.0620, -47.9830, 'Valparaíso II / Esplanadas'],
        [-16.0585, -48.0030, 'Jardim Céu Azul'],
        [-16.0170, -48.0650, 'GAMA - DF'],
        [-16.0125, -48.0060, 'SANTA MARIA - DF'],
        [-16.0580, -48.0400, 'NOVO GAMA - GO'],
        [-16.0770, -47.9250, 'CIDADE OCIDENTAL - GO']
      ];
      ctx.font = 'bold 13px Arial, sans-serif';
      ctx.fillStyle = 'rgba(12, 27, 69, 0.55)';
      ctx.textAlign = 'center';
      refs.forEach((rf) => {
        const pt = toPx(rf[0], rf[1]);
        if (pt.x > 40 && pt.x < W - 40 && pt.y > 40 && pt.y < H - 40) ctx.fillText(rf[2], pt.x, pt.y);
      });
      ctx.textAlign = 'left';
    }

    // 3. Desenha polígonos dos setores de Valparaíso de Goiás
    listaSet.forEach((nome) => {
      const pts = areas[nome];
      if (!Array.isArray(pts) || pts.length < 3) return;
      const cor = corDoSetor(nome);
      const proj = pts.map((p) => toPx(Number(p[0]), Number(p[1])));
      ctx.save();
      ctx.beginPath();
      proj.forEach((p, i) => { if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); });
      ctx.closePath();
      ctx.fillStyle = cor;
      ctx.globalAlpha = 0.12;
      ctx.fill();
      ctx.globalAlpha = 0.9;
      ctx.strokeStyle = cor;
      ctx.lineWidth = 2.5;
      ctx.setLineDash([7, 4]);
      ctx.stroke();
      ctx.restore();

      const cxS = proj.reduce((s, p) => s + p.x, 0) / proj.length;
      const cyS = proj.reduce((s, p) => s + p.y, 0) / proj.length;
      if (cxS > 20 && cxS < W - 20 && cyS > 20 && cyS < H - 20) {
        ctx.save();
        ctx.font = 'bold 11px Arial, sans-serif';
        const label = up(nome);
        const tw = ctx.measureText(label).width;
        ctx.fillStyle = 'rgba(255,255,255,0.88)';
        ctx.strokeStyle = cor;
        ctx.lineWidth = 1.5;
        ctx.fillRect(cxS - tw / 2 - 6, cyS - 9, tw + 12, 18);
        ctx.strokeRect(cxS - tw / 2 - 6, cyS - 9, tw + 12, 18);
        ctx.fillStyle = '#0C1B45';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, cxS, cyS + 0.5);
        ctx.restore();
      }
    });

    // 4. Desenha trilhas (linhas sequenciais) por viatura
    const porVtr = {};
    (pontos || []).forEach((p) => {
      if (!isFinite(Number(p.lat)) || !isFinite(Number(p.lon))) return;
      (porVtr[p.prefixo] = porVtr[p.prefixo] || []).push(toPx(Number(p.lat), Number(p.lon)));
    });
    const coresTrilha = ['#0C1B45', '#0F766E', '#B45309', '#7E22CE', '#1D4ED8', '#BE123C'];
    Object.keys(porVtr).forEach((pref, idxV) => {
      const tr = porVtr[pref];
      if (tr.length < 2) return;
      ctx.save();
      ctx.strokeStyle = coresTrilha[idxV % coresTrilha.length];
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      tr.forEach((pt, i) => { if (i === 0) ctx.moveTo(pt.x, pt.y); else ctx.lineTo(pt.x, pt.y); });
      ctx.stroke();
      ctx.restore();
    });

    // 5. Desenha marcadores numerados + etiqueta da viatura (vermelho se fora de Valparaíso, azul marinho se dentro)
    (pontos || []).forEach((p, idx) => {
      if (!isFinite(Number(p.lat)) || !isFinite(Number(p.lon))) return;
      const pt = toPx(Number(p.lat), Number(p.lon));
      const fora = !!p.foraValparaiso;
      const corFundo = fora ? '#B91C1C' : '#0C1B45';
      const r = 14;

      ctx.save();
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, r + 2.5, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
      ctx.fillStyle = corFundo;
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#FFFFFF';
      ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 12px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(idx + 1), pt.x, pt.y + 0.5);

      // Etiqueta compacta acima do pino com prefixo + horário (ou região externa)
      const horaCurta = fmtHora(p.em).slice(0, 5);
      const tag = up(p.prefixo) + ' (' + horaCurta + ')' + (fora ? ' · FORA' : '');
      ctx.font = 'bold 10.5px Arial, sans-serif';
      const tw = ctx.measureText(tag).width;
      const bx = Math.max(8, Math.min(W - tw - 20, pt.x - tw / 2 - 6));
      const by = Math.max(46, pt.y - r - 23);
      ctx.fillStyle = fora ? '#FEE2E2' : 'rgba(255,255,255,0.94)';
      ctx.strokeStyle = corFundo;
      ctx.lineWidth = 1.6;
      ctx.fillRect(bx, by, tw + 12, 18);
      ctx.strokeRect(bx, by, tw + 12, 18);
      ctx.fillStyle = fora ? '#7F1D1D' : '#0C1B45';
      ctx.textAlign = 'left';
      ctx.fillText(tag, bx + 6, by + 9.5);
      ctx.restore();
    });

    // 6. Moldura, Faixa de Título, Seta Norte (N) e Barra de Escala
    ctx.strokeStyle = '#0C1B45';
    ctx.lineWidth = 3;
    ctx.strokeRect(1.5, 1.5, W - 3, H - 3);

    // Faixa superior esquerda com título do mapa
    ctx.save();
    ctx.font = 'bold 12px Arial, sans-serif';
    const titW = Math.min(W - 90, ctx.measureText(opts.tituloMapa).width + 22);
    ctx.fillStyle = 'rgba(12, 27, 69, 0.92)';
    ctx.fillRect(14, 14, titW, 28);
    ctx.fillStyle = '#FFFFFF';
    ctx.textBaseline = 'middle';
    ctx.fillText(opts.tituloMapa, 25, 28);
    ctx.restore();

    // Seta Norte
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.strokeStyle = '#0C1B45';
    ctx.lineWidth = 1.8;
    ctx.fillRect(W - 56, 14, 42, 46);
    ctx.strokeRect(W - 56, 14, 42, 46);
    ctx.fillStyle = '#0C1B45';
    ctx.font = 'bold 13px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('N', W - 35, 30);
    ctx.beginPath();
    ctx.moveTo(W - 35, 34);
    ctx.lineTo(W - 27, 52);
    ctx.lineTo(W - 35, 47);
    ctx.lineTo(W - 43, 52);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Barra de escala
    const latMid = (minLat + maxLat) / 2;
    const mPerPx = (156543.03392 * Math.cos((latMid * Math.PI) / 180)) / Math.pow(2, zoom);
    const opcoesEscala = [200, 500, 1000, 2000, 5000, 10000];
    let escM = 1000;
    for (let i = 0; i < opcoesEscala.length; i++) {
      const pxL = opcoesEscala[i] / mPerPx;
      if (pxL >= 75 && pxL <= 190) { escM = opcoesEscala[i]; break; }
    }
    const escPx = Math.round(escM / mPerPx);
    const escTxt = escM >= 1000 ? (escM / 1000) + ' km' : escM + ' m';
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.strokeStyle = '#0C1B45';
    ctx.lineWidth = 1.5;
    ctx.fillRect(W - escPx - 32, H - 46, escPx + 18, 32);
    ctx.strokeRect(W - escPx - 32, H - 46, escPx + 18, 32);
    ctx.fillStyle = '#0C1B45';
    ctx.fillRect(W - escPx - 23, H - 25, escPx, 4);
    ctx.fillRect(W - escPx - 23, H - 30, 2, 9);
    ctx.fillRect(W - 25, H - 30, 2, 9);
    ctx.font = 'bold 11px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Escala: ' + escTxt, W - escPx / 2 - 23, H - 31);
    ctx.restore();

    // Legenda inferior esquerda
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.strokeStyle = '#0C1B45';
    ctx.lineWidth = 1.4;
    ctx.fillRect(14, H - 42, 410, 28);
    ctx.strokeRect(14, H - 42, 410, 28);
    ctx.beginPath(); ctx.arc(30, H - 28, 6, 0, Math.PI * 2); ctx.fillStyle = '#0C1B45'; ctx.fill();
    ctx.fillStyle = '#111'; ctx.font = 'bold 10.5px Arial, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText('Em Valparaíso de Goiás', 42, H - 28);
    ctx.beginPath(); ctx.arc(204, H - 28, 6, 0, Math.PI * 2); ctx.fillStyle = '#B91C1C'; ctx.fill();
    ctx.fillStyle = '#7F1D1D';
    ctx.fillText('Fora do Perímetro (Gama/Sta. Maria/Entorno)', 216, H - 28);
    ctx.restore();

    return canvas.toDataURL('image/png');
  }

  function htmlTabelaPontosTurno(pontos) {
    if (!pontos || !pontos.length) {
      return '<tr><td colspan="6" class="vazio-doc">NENHUM PONTO DE MAPEAMENTO REGISTRADO NO PERÍODO SELECIONADO.</td></tr>';
    }
    return pontos.map((p, idx) => {
      const dtTxt = fmtDataHoraCurta(p.em);
      const coordTxt = Number(p.lat).toFixed(5) + ', ' + Number(p.lon).toFixed(5);
      const endLinha = p.enderecoCompleto
        ? ('<b>' + esc(up(p.enderecoCompleto)) + '</b>' + (p.cep && !String(p.enderecoCompleto).includes(p.cep) ? ' · <b>CEP: ' + esc(p.cep) + '</b>' : ''))
        : (p.localTexto ? esc(up(p.localTexto)) : 'ENDEREÇO EM CONSULTA');
      const foraBadge = p.foraValparaiso
        ? '<div class="tag-fora-doc">FORA DE VALPARAÍSO · ' + esc(up(p.regiaoExterna || 'REGIÃO EXTERNA')) + '</div>'
        : '';
      return '<tr' + (p.foraValparaiso ? ' class="linha-fora-doc"' : '') + '>' +
        '<td style="text-align:center"><span class="num-pin-doc' + (p.foraValparaiso ? ' fora' : '') + '">' + (idx + 1) + '</span></td>' +
        '<td><b>' + esc(dtTxt) + '</b></td>' +
        '<td><b>' + esc(up(p.prefixo)) + '</b><br><span class="peq">' + esc(up(p.status)) + '</span></td>' +
        '<td>' + foraBadge + '<b>' + esc(up(p.setor)) + '</b></td>' +
        '<td>' + endLinha + '<br><span class="peq"><b>EVENTO:</b> ' + esc(up(p.motivo)) + ' · COORD.: ' + esc(coordTxt) + '</span></td>' +
        '<td class="peq"><b>EQUIPE:</b> ' + esc(up(p.equipe || '-')) + '<br><b>CCO:</b> ' + esc(up(p.operadorCco || '-')) + '</td>' +
      '</tr>';
    }).join('');
  }

  function htmlCaixaAvisoForaValparaiso(pontosFora) {
    if (!pontosFora || !pontosFora.length) return '';
    const itens = pontosFora.map((p) => {
      const dtTxt = fmtDataHoraCurta(p.em);
      const confirmada = p.enderecoConfirmado !== false && p.regiaoExterna && !String(p.regiaoExterna).toLowerCase().includes('não confirmada');
      const reg = up(p.regiaoExterna || 'LOCALIDADE NÃO CONFIRMADA');
      const end = up(p.enderecoCompleto || ('ENDEREÇO NÃO CONFIRMADO — LATITUDE ' + Number(p.lat).toFixed(5) + ', LONGITUDE ' + Number(p.lon).toFixed(5)));
      const cepTxt = (p.cep && !end.includes(p.cep)) ? (' — CEP ' + p.cep) : '';
      const fonteTxt = p.fonteGeo ? (' · FONTE: ' + up(p.fonteGeo)) : '';
      return '<div class="fora-item-doc">' +
        '<b>' + esc(up(p.prefixo)) + ' (' + esc(dtTxt) + '):</b> ' +
        (confirmada
          ? ('A VIATURA FOI REGISTRADA FORA DOS LIMITES DE VALPARAÍSO DE GOIÁS, NA REGIÃO DE <b>' + esc(reg) + '</b> — ENDEREÇO COMPLETO: <b>' + esc(end + cepTxt) + '</b> ')
          : ('A VIATURA FOI REGISTRADA FORA DOS LIMITES DE VALPARAÍSO DE GOIÁS (<b>LOCALIDADE EM DÚVIDA / NÃO CONFIRMADA ONLINE</b>) — <b>' + esc(end) + '</b> ')) +
        '<span class="peq">(LAT.: ' + Number(p.lat).toFixed(5) + ', LON.: ' + Number(p.lon).toFixed(5) + esc(fonteTxt) + ' · EQUIPE: ' + esc(up(p.equipe || '-')) + ')</span>.' +
      '</div>';
    }).join('');
    return '<div class="caixa-fora-valp">' +
      '<div class="cfv-tit">INFORMAÇÃO OPERACIONAL IMPORTANTE — REGISTRO FORA DO PERÍMETRO DE VALPARAÍSO DE GOIÁS</div>' +
      '<div class="cfv-sub">REGISTRO DE CIÊNCIA INSTITUCIONAL E SEGURANÇA OPERACIONAL (SEM CARÁTER PUNITIVO), DESTINADO A ESCLARECER EVENTUAL DESLOCAMENTO EXTERNO, APOIO OU INTERCORRÊNCIA:</div>' +
      itens +
    '</div>';
  }

  function htmlDocumentoMapeamentoTurno(r, mapaGeralImg, mapasPorVtr) {
    const mapasVtr = mapasPorVtr || {};
    const tituloDoc = r.somenteForaValparaiso
      ? 'RELATÓRIO OFICIAL — REGISTRO DE VIATURA FORA DO PERÍMETRO DE VALPARAÍSO DE GOIÁS'
      : (r.vtrUnica
          ? ('RELATÓRIO INDIVIDUAL DE MAPEAMENTO DO TURNO (30 EM 30 MIN) — ' + r.escopoVtr)
          : 'RELATÓRIO OFICIAL DE MAPEAMENTO DO TURNO POR VIATURA (CICLO 30 EM 30 MIN)');

    const linhasVtr = r.rankVtr.length
      ? r.rankVtr.map(([pref, qtd]) =>
          '<tr><td><b>' + esc(up(pref)) + '</b></td><td style="text-align:center"><b>' + qtd + '</b></td></tr>'
        ).join('')
      : '<tr><td colspan="2" class="vazio-doc">NENHUMA VIATURA REGISTRADA.</td></tr>';

    const linhasSetor = r.rankSetor.length
      ? r.rankSetor.map(([s, qtd]) =>
          '<tr><td><b>' + esc(up(s)) + '</b></td><td style="text-align:center"><b>' + qtd + '</b></td></tr>'
        ).join('')
      : '<tr><td colspan="2" class="vazio-doc">NENHUM SETOR REGISTRADO.</td></tr>';

    // Quando for Todas as Viaturas, monta uma seção separada (com página própria, mapa próprio e tabela própria) para CADA viatura!
    let secoesSeparadasHtml = '';
    if (!r.vtrUnica && !r.somenteForaValparaiso && r.gruposVtr.length > 0) {
      secoesSeparadasHtml = r.gruposVtr.map((g, idxG) => {
        const imgV = mapasVtr[g.vtrId] || '';
        const ptsForaV = g.pontos.filter((p) => p.foraValparaiso);
        return '<div class="secao-vtr-separada">' +
          '<h2>PARTE ' + p2(idxG + 1) + ' — ' + esc(up(g.prefixo)) + ' (' + esc(up(g.placa)) + ' · ' + esc(up(g.modelo)) + ') · SETOR DESIGNADO: ' + esc(up(g.setorDesignado)) + '</h2>' +
          '<div class="meta-box" style="margin-bottom:7px">' +
            '<div><b>VIATURA / STATUS:</b> ' + esc(up(g.prefixo)) + ' — ' + esc(up(g.status)) + '</div>' +
            '<div><b>REGISTROS (30 EM 30 MIN):</b> ' + g.pontos.length + ' PONTO(S)' + (ptsForaV.length ? ' · <b style="color:#9E1C1C">' + ptsForaV.length + ' FORA DE VALPARAÍSO</b>' : ' · 100% EM VALPARAÍSO') + '</div>' +
            '<div style="width:100%"><b>EQUIPE EMPENHADA:</b> ' + esc(up(g.equipe)) + '</div>' +
          '</div>' +
          htmlCaixaAvisoForaValparaiso(ptsForaV) +
          (imgV
            ? '<div class="mapa-print-box" style="margin-bottom:7px"><img class="mapa-print-img" src="' + imgV + '" alt="Mapa ' + esc(g.prefixo) + '"><div class="mapa-print-leg">CARTA INDIVIDUAL DA ' + esc(up(g.prefixo)) + ': MARCADORES NUMERADOS (#1, #2...) CORRESPONDEM À CRONOLOGIA DE 30 EM 30 MINUTOS ABAIXO.</div></div>'
            : '') +
          '<table><thead><tr><th style="width:5%;text-align:center">#</th><th style="width:13%">DATA / HORA</th><th style="width:11%">VIATURA</th><th style="width:17%">SETOR / REGIÃO</th><th style="width:34%">ENDEREÇO COMPLETO (COM CEP) / EVENTO</th><th style="width:20%">EQUIPE / CCO</th></tr></thead><tbody>' +
            htmlTabelaPontosTurno(g.pontos) +
          '</tbody></table>' +
        '</div>';
      }).join('');
    } else {
      secoesSeparadasHtml =
        '<h2>3. Cronologia Detalhada — Endereço Completo (com CEP) a cada 30 Minutos (' + r.pontos.length + ' registro(s))</h2>' +
        '<table><thead><tr><th style="width:5%;text-align:center">#</th><th style="width:13%">DATA / HORA</th><th style="width:11%">VIATURA</th><th style="width:17%">SETOR / REGIÃO</th><th style="width:34%">ENDEREÇO COMPLETO (COM CEP) / EVENTO</th><th style="width:20%">EQUIPE / CCO</th></tr></thead><tbody>' +
          htmlTabelaPontosTurno(r.pontos) +
        '</tbody></table>';
    }

    return '<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><title>MAPEAMENTO DO TURNO — GCM VALPARAÍSO DE GOIÁS</title>' +
      '<style>' +
      '*{box-sizing:border-box} body{font-family:Arial,Helvetica,sans-serif;font-size:10.3px;color:#111;background:#fff;margin:0;padding:14px 18px;line-height:1.36}' +
      '.cab{display:flex;align-items:center;gap:14px;border-bottom:3px solid #0C1B45;padding-bottom:9px;margin-bottom:10px}' +
      '.cab img{height:68px;width:auto}' +
      '.cab-txt{flex:1} .cab-pref{font-size:10.5px;font-weight:700;letter-spacing:.6px;color:#0C1B45}' +
      '.cab-gcm{font-size:14.5px;font-weight:800;color:#0C1B45;margin:2px 0}' +
      '.cab-tit{font-size:11px;font-weight:700;background:#0C1B45;color:#fff;display:inline-block;padding:3px 9px;border-radius:3px;margin-top:3px}' +
      '.meta-box{display:flex;flex-wrap:wrap;gap:4px 14px;border:1px solid #0C1B45;background:#F4F7FC;padding:7px 10px;border-radius:4px;margin-bottom:9px;font-size:9.8px}' +
      '.meta-box>div{width:calc(50% - 8px);min-width:0;word-break:break-word}' +
      '.kpis{display:flex;flex-wrap:nowrap;gap:6px;margin-bottom:10px}' +
      '.kpi{flex:1;min-width:0;border:1px solid #B5C3DE;border-top:3px solid #0C1B45;border-radius:4px;padding:5px 4px;text-align:center;background:#fff}' +
      '.kpi.alerta{border-top-color:#B91C1C;background:#FEF2F2}' +
      '.kpi b{display:block;font-size:13px;color:#0C1B45;line-height:1.15}' +
      '.kpi.alerta b{color:#B91C1C}' +
      '.kpi span{font-size:8px;font-weight:700;color:#333;display:block;margin-top:2px}' +
      '.caixa-fora-valp{border:2px solid #B91C1C;background:#FEF2F2;border-radius:4px;padding:8px 10px;margin-bottom:9px;page-break-inside:avoid}' +
      '.cfv-tit{font-size:10.5px;font-weight:800;color:#991B1B;margin-bottom:3px}' +
      '.cfv-sub{font-size:9px;color:#7F1D1D;margin-bottom:5px;font-weight:600}' +
      '.fora-item-doc{font-size:9.6px;color:#111;background:#fff;border-left:4px solid #B91C1C;padding:5px 8px;margin-top:4px;border-radius:2px}' +
      'h2{font-size:10.8px;font-weight:800;text-transform:uppercase;color:#fff;background:#0C1B45;padding:4px 8px;border-radius:3px;margin:11px 0 6px;letter-spacing:.35px}' +
      '.secao-vtr-separada{page-break-before:always;break-before:page;padding-top:2px}' +
      '.mapa-print-box{border:1.5px solid #0C1B45;border-radius:4px;padding:6px;background:#fff;page-break-inside:avoid;break-inside:avoid}' +
      '.mapa-print-img{width:100%;height:auto;display:block;border-radius:2px}' +
      '.mapa-print-leg{font-size:8.8px;color:#333;margin-top:5px;padding-top:4px;border-top:1px solid #D3DCEB;font-weight:600}' +
      '.estat-grade{display:flex;gap:10px;align-items:flex-start;page-break-inside:avoid;break-inside:avoid}' +
      '.estat-grade>div{flex:1}' +
      'table{width:100%;border-collapse:collapse;table-layout:fixed;margin-bottom:6px;font-size:9.2px;word-wrap:break-word;overflow-wrap:anywhere}' +
      'th{background:#E6EDF8;color:#0C1B45;text-align:left;padding:4px 5px;border:1px solid #B5C3DE;font-size:8.6px;text-transform:uppercase}' +
      'td{padding:4px 5px;border:1px solid #C6D1E6;vertical-align:top}' +
      'tr.linha-fora-doc td{background:#FEF2F2}' +
      '.tag-fora-doc{display:inline-block;background:#B91C1C;color:#fff;font-size:7.8px;font-weight:800;padding:1.5px 5px;border-radius:3px;margin-bottom:2px}' +
      '.peq{font-size:8.4px;color:#333}' +
      '.vazio-doc{text-align:center;color:#555;padding:9px;font-style:italic}' +
      '.num-pin-doc{display:inline-block;min-width:18px;height:18px;line-height:18px;border-radius:50%;background:#0C1B45;color:#fff;font-size:8.8px;font-weight:800;text-align:center}' +
      '.num-pin-doc.fora{background:#B91C1C}' +
      '.obs-box{border:1px solid #0C1B45;padding:8px 10px;border-radius:4px;background:#F9FBFF;font-size:10px;white-space:pre-wrap;page-break-inside:avoid}' +
      '.assinaturas{display:flex;gap:24px;margin-top:26px;text-align:center;page-break-inside:avoid}' +
      '.assinaturas>div{flex:1}' +
      '.ass-linha{border-top:1px solid #111;padding-top:4px;font-size:9px;font-weight:700}' +
      '.rodape-doc{margin-top:14px;border-top:1.5px solid #0C1B45;padding-top:5px;font-size:8.4px;color:#333;display:flex;justify-content:space-between;gap:10px}' +
      '@media print{html,body{margin:0;padding:0;width:100%}@page{size:A4 portrait;margin:10mm}}' +
      '</style></head><body>' +
      '<div class="cab">' +
        '<img src="__LOGO__" alt="GCM Valparaíso de Goiás">' +
        '<div class="cab-txt">' +
          '<div class="cab-pref">PREFEITURA MUNICIPAL DE VALPARAÍSO DE GOIÁS — ESTADO DE GOIÁS</div>' +
          '<div class="cab-gcm">GUARDA CIVIL MUNICIPAL — CENTRO DE CONTROLE OPERACIONAL (CCO)</div>' +
          '<div class="cab-tit">' + esc(tituloDoc) + '</div>' +
        '</div>' +
      '</div>' +
      '<div class="meta-box">' +
        '<div><b>PERÍODO DO MAPEAMENTO:</b> ' + esc(r.rotuloPeriodo) + '</div>' +
        '<div><b>ESCOPO / VIATURA(S):</b> ' + esc(r.escopoVtr) + '</div>' +
        '<div style="width:100%"><b>OPERADOR CCO RESPONSÁVEL NO TURNO:</b> ' + esc(r.operadorResp) + '</div>' +
        (r.destinatario ? '<div style="width:100%"><b>AUTORIDADE / DESTINATÁRIO:</b> ' + esc(r.destinatario) + '</div>' : '') +
        '<div><b>PROTOCOLO DE AUTENTICIDADE:</b> ' + esc(r.protocolo) + '</div>' +
        '<div><b>EMITIDO POR (ADMIN):</b> ' + esc(r.emitidoPor) + ' EM ' + esc(r.emitidoEm) + '</div>' +
      '</div>' +
      '<div class="kpis">' +
        '<div class="kpi"><b>' + r.pontos.length + '</b><span>PONTOS (30 EM 30 MIN)</span></div>' +
        '<div class="kpi"><b>' + r.rankVtr.length + '</b><span>VIATURAS MAPEADAS</span></div>' +
        '<div class="kpi"><b>' + r.rankSetor.length + '</b><span>SETORES / REGIÕES</span></div>' +
        '<div class="kpi' + (r.pontosFora.length ? ' alerta' : '') + '"><b>' + r.pontosFora.length + '</b><span>REGISTROS FORA DE VALPARAÍSO</span></div>' +
      '</div>' +
      htmlCaixaAvisoForaValparaiso(r.pontosFora) +
      '<h2>1. Carta Cartográfica Geral — Posicionamento e Trajeto no Turno</h2>' +
      '<div class="mapa-print-box">' +
        (mapaGeralImg
          ? '<img class="mapa-print-img" src="' + mapaGeralImg + '" alt="Mapeamento Cartográfico do Turno">'
          : '<div class="vazio-doc">IMAGEM DO MAPA INDISPONÍVEL NESTE MOMENTO.</div>') +
        '<div class="mapa-print-leg">PINOS AZUIS: REGISTROS EM VALPARAÍSO DE GOIÁS · PINOS VERMELHOS: REGISTROS FORA DO PERÍMETRO MUNICIPAL (EX.: GAMA, SANTA MARIA, NOVO GAMA).</div>' +
      '</div>' +
      '<h2>2. Resumo Geral por Viatura e por Setor / Região</h2>' +
      '<div class="estat-grade">' +
        '<div><table><thead><tr><th>VIATURA</th><th style="text-align:center">PONTOS</th></tr></thead><tbody>' + linhasVtr + '</tbody></table></div>' +
        '<div><table><thead><tr><th>SETOR / REGIÃO REGISTRADA</th><th style="text-align:center">PONTOS</th></tr></thead><tbody>' + linhasSetor + '</tbody></table></div>' +
      '</div>' +
      secoesSeparadasHtml +
      (r.obs ? '<h2>Considerações / Esclarecimentos Oficiais</h2><div class="obs-box">' + esc(r.obs) + '</div>' : '') +
      '<div class="assinaturas">' +
        '<div><div class="ass-linha">OPERADOR CCO RESPONSÁVEL PELO TURNO</div></div>' +
        '<div><div class="ass-linha">COMANDO / ADMINISTRADOR GCM VALPARAÍSO</div></div>' +
      '</div>' +
      '<div class="rodape-doc"><span>DOCUMENTO DE SEGURANÇA INSTITUCIONAL — CCO / GCM VALPARAÍSO DE GOIÁS · PROTOCOLO ' + esc(r.protocolo) + '</span><span>EMITIDO POR ' + esc(r.emitidoPor) + ' EM ' + esc(r.emitidoEm) + '</span></div>' +
      '</body></html>';
  }

  function abrirRelatorioMapeamentoTurno() {
    if (!ehAdmin() && !souOperadorPlantaoAtivo()) {
      toast('Acesso restrito: somente Administradores ou o Operador CCO em Plantão podem emitir o Mapeamento do Turno em PDF.', true);
      return;
    }
    const hoje = new Date();
    const hojeYmd = hoje.getFullYear() + '-' + p2(hoje.getMonth() + 1) + '-' + p2(hoje.getDate());
    const pltAt = dados.plantao && dados.plantao.atual;
    const vtrsOpts = '<option value="todas" selected>Todas as viaturas (cada viatura em sua própria página/mapa)</option>' +
      dados.frota.map((v) => '<option value="' + esc(v.id) + '">Somente ' + esc(v.prefixo + ' (' + (v.placa || '-') + ' · ' + v.setor + ')') + '</option>').join('');

    const botoesIndividuaisHtml = dados.frota.map((v) => {
      const fora = (v.lat != null && v.lon != null && !pontoDentroDeValparaiso(Number(v.lat), Number(v.lon)));
      return '<button type="button" class="btn btn-mini' + (fora ? ' btn-perigo' : '') + '" data-mt-pdf-vtr="' + esc(v.id) + '" title="Gerar PDF separado somente da ' + esc(v.prefixo) + '">PDF ' + esc(v.prefixo) + (fora ? ' (Fora Valp.)' : '') + '</button>';
    }).join('');

    const corpo =
      '<div class="res-filtros">' +
        '<p class="card-meta" style="margin-top:0">Relatório exclusivo para Administradores: registra automaticamente a cada <b>30 minutos</b> onde cada viatura esteve com <b>endereço completo e CEP</b>, mapa cartográfico individual e destaque institucional caso alguma viatura saia do perímetro de Valparaíso de Goiás (Gama, Santa Maria, Entorno).</p>' +
        '<div class="grade-2">' +
          '<div><label for="mtModo">Período do mapeamento</label>' +
            '<select id="mtModo">' +
              (pltAt ? '<option value="plantao_atual" selected>Plantão CCO Atual (' + esc(formatarAutorCurto(pltAt)) + ')</option>' : '') +
              '<option value="horas"' + (!pltAt ? ' selected' : '') + '>Últimas 12 horas (turno padrão)</option>' +
              '<option value="24h">Últimas 24 horas</option>' +
              '<option value="custom">Data personalizada</option>' +
            '</select></div>' +
          '<div><label for="mtTipoDoc">Tipo de relatório PDF</label>' +
            '<select id="mtTipoDoc">' +
              '<option value="completo" selected>Mapeamento do Turno (30 em 30 min — separado por viatura)</option>' +
              '<option value="fora">PDF Exclusivo: Deslocamentos Fora de Valparaíso (Endereço Completo + CEP)</option>' +
            '</select></div>' +
        '</div>' +
        '<div id="mtDatasCustom" class="grade-2 oculto">' +
          '<div><label for="mtDataIni">Data inicial</label><input type="date" id="mtDataIni" value="' + hojeYmd + '"></div>' +
          '<div><label for="mtDataFim">Data final</label><input type="date" id="mtDataFim" value="' + hojeYmd + '"></div>' +
        '</div>' +
        '<label for="mtVtr">Viatura exibida na prévia</label>' +
        '<select id="mtVtr">' + vtrsOpts + '</select>' +
        '<div style="margin:8px 0 4px">' +
          '<div class="card-meta" style="margin-bottom:4px"><b>Baixar PDF separado em 1 clique (1 arquivo individual por viatura ou relatório externo):</b></div>' +
          '<div style="display:flex;flex-wrap:wrap;gap:6px">' +
            botoesIndividuaisHtml +
            '<button type="button" class="btn btn-mini btn-perigo" id="btnMtPdfForaDireto">PDF Fora de Valparaíso</button>' +
          '</div>' +
        '</div>' +
        '<label for="mtDestinatario">Autoridade / Destinatário (opcional)</label>' +
        '<input type="text" id="mtDestinatario" placeholder="EX.: COMANDO GCM / SECRETARIA DE SEGURANÇA / MINISTÉRIO PÚBLICO">' +
        '<label for="mtObs">Esclarecimentos / Observações Oficiais (opcional)</label>' +
        '<textarea id="mtObs" rows="2" placeholder="EX.: REGISTRO DE PRESENÇA OPERACIONAL E ESCLARECIMENTO DE DESLOCAMENTO..."></textarea>' +
      '</div>' +
      '<div id="mtStatusMapa" class="card-meta" style="margin-bottom:6px">Consultando endereços completos (CEP) e desenhando carta cartográfica...</div>' +
      '<div id="mtPreviaDoc" class="res-previa-doc"></div>';

    let htmlDocAtual = '';
    let tokenMt = 0;

    const lerCfgMt = (override) => {
      const selM = $('mtModo');
      const valM = selM.value;
      const tipo = $('mtTipoDoc') ? $('mtTipoDoc').value : 'completo';
      return Object.assign({
        modo: valM === '24h' ? 'horas' : valM,
        horas: valM === '24h' ? 24 : 12,
        periodoTexto: selM.selectedOptions[0] ? selM.selectedOptions[0].text : '',
        vtrId: $('mtVtr').value,
        somenteForaValparaiso: tipo === 'fora',
        dataIni: $('mtDataIni') ? $('mtDataIni').value : hojeYmd,
        dataFim: $('mtDataFim') ? $('mtDataFim').value : hojeYmd,
        destinatario: $('mtDestinatario').value,
        obs: $('mtObs').value
      }, override || {});
    };

    const montarHtmlCompleto = async (cfg, onStatus) => {
      const r = coletarDadosMapeamentoTurno(cfg);
      if (onStatus) onStatus('Consultando endereço completo e CEP para ' + r.pontos.length + ' ponto(s)...');
      await enriquecerEnderecosPontos(r.pontos);
      // Atualiza lista de pontos fora após geocodificação reversa
      r.pontosFora = r.pontos.filter((p) => p.foraValparaiso);

      if (onStatus) onStatus('Renderizando carta cartográfica geral em alta resolução...');
      const titGeral = r.somenteForaValparaiso
        ? 'DESLOCAMENTOS FORA DE VALPARAÍSO DE GOIÁS (GAMA / SANTA MARIA / ENTORNO)'
        : (r.vtrUnica ? ('CARTA INDIVIDUAL — ' + r.escopoVtr) : 'CARTA GERAL DO TURNO — TODAS AS VIATURAS');
      const imgGeral = await gerarImagemMapaTurno(r.pontos, { tituloMapa: titGeral, incluirSetoresValparaiso: true });

      const mapasVtr = {};
      if (!r.vtrUnica && !r.somenteForaValparaiso && r.gruposVtr.length > 0) {
        for (let i = 0; i < r.gruposVtr.length; i++) {
          const g = r.gruposVtr[i];
          if (onStatus) onStatus('Desenhando mapa individual da ' + g.prefixo + ' (' + (i + 1) + '/' + r.gruposVtr.length + ')...');
          mapasVtr[g.vtrId] = await gerarImagemMapaTurno(g.pontos, {
            tituloMapa: 'CARTA INDIVIDUAL — ' + up(g.prefixo) + ' (' + up(g.setorDesignado) + ')',
            incluirSetoresValparaiso: true
          });
        }
      }
      return { r, html: htmlDocumentoMapeamentoTurno(r, imgGeral, mapasVtr) };
    };

    const atualizarPrevMt = async () => {
      const meu = ++tokenMt;
      const cfg = lerCfgMt();
      const st = $('mtStatusMapa');
      const resMont = await montarHtmlCompleto(cfg, (msg) => {
        if (meu === tokenMt && st) st.textContent = msg;
      });
      if (meu !== tokenMt) return;
      htmlDocAtual = resMont.html;
      renderPreviaHtmlNoContainer($('mtPreviaDoc'), htmlDocAtual);
      if (st) {
        const qtdF = resMont.r.pontosFora.length;
        st.textContent = 'Prévia pronta: ' + resMont.r.pontos.length + ' ponto(s) com endereço completo e mapa cartográfico' + (qtdF ? (' (' + qtdF + ' registro(s) fora de Valparaíso destacados).') : '.');
      }
    };

    const baixarPdfComCfg = async (override, nomeArq, imprimirDireto) => {
      if (!ehAdmin() && !souOperadorPlantaoAtivo()) return;
      const st = $('mtStatusMapa');
      if (st) st.textContent = 'Preparando PDF oficial com endereços completos e mapa...';
      const cfg = lerCfgMt(override);
      const resMont = await montarHtmlCompleto(cfg, (msg) => { if (st) st.textContent = msg; });
      const res = await window.ccoAPI.salvarRelatorioPdf(resMont.html, nomeArq, !!imprimirDireto);
      if (st) st.textContent = 'Documento gerado com sucesso.';
      if (res && res.ok) toast('PDF salvo: ' + res.caminho);
      else if (res && !res.cancelado && res.erro) toast(res.erro, true);
    };

    abrirModal('Mapeamento do Turno e Endereços (PDF Admin)', corpo, [
      { rotulo: 'Fechar', fn: fecharModal },
      {
        rotulo: 'Imprimir',
        fn: async () => {
          if (!ehAdmin() && !souOperadorPlantaoAtivo()) return;
          if (!htmlDocAtual) await atualizarPrevMt();
          const res = await window.ccoAPI.salvarRelatorioPdf(htmlDocAtual, 'Mapeamento-Turno-GCM-' + hojeYmd + '.pdf', true);
          if (res && !res.ok && res.erro) toast(res.erro, true);
        }
      },
      {
        rotulo: 'Baixar PDF da Prévia',
        classe: 'btn-primario',
        fn: async () => {
          if (!ehAdmin() && !souOperadorPlantaoAtivo()) return;
          if (!htmlDocAtual) await atualizarPrevMt();
          const cfg = lerCfgMt();
          const vObj = cfg.vtrId !== 'todas' ? viaturaPorId(cfg.vtrId) : null;
          const sufixo = cfg.somenteForaValparaiso
            ? 'Fora-Valparaiso'
            : (vObj ? vObj.prefixo.replace(/[^A-Za-z0-9_-]/g, '') : 'Todas-Viaturas');
          const res = await window.ccoAPI.salvarRelatorioPdf(htmlDocAtual, 'Mapeamento-' + sufixo + '-' + hojeYmd + '.pdf', false);
          if (res && res.ok) toast('PDF salvo: ' + res.caminho);
          else if (res && !res.cancelado && res.erro) toast(res.erro, true);
        }
      }
    ]);

    $('mtModo').addEventListener('change', () => {
      $('mtDatasCustom').classList.toggle('oculto', $('mtModo').value !== 'custom');
      atualizarPrevMt();
    });
    $('mtTipoDoc').addEventListener('change', atualizarPrevMt);
    $('mtVtr').addEventListener('change', atualizarPrevMt);
    $('mtDataIni').addEventListener('change', atualizarPrevMt);
    $('mtDataFim').addEventListener('change', atualizarPrevMt);
    let timerMtTxt = null;
    ['mtDestinatario', 'mtObs'].forEach((id) => {
      $(id).addEventListener('input', () => {
        clearTimeout(timerMtTxt);
        timerMtTxt = setTimeout(atualizarPrevMt, 350);
      });
    });

    // Botões de download individual em 1 clique por viatura
    document.querySelectorAll('[data-mt-pdf-vtr]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const vid = btn.dataset.mtPdfVtr;
        const vObj = viaturaPorId(vid);
        const pref = vObj ? vObj.prefixo.replace(/[^A-Za-z0-9_-]/g, '') : vid;
        baixarPdfComCfg({ vtrId: vid, somenteForaValparaiso: false }, 'Mapeamento-' + pref + '-' + hojeYmd + '.pdf', false);
      });
    });
    if ($('btnMtPdfForaDireto')) {
      $('btnMtPdfForaDireto').addEventListener('click', () => {
        baixarPdfComCfg({ vtrId: 'todas', somenteForaValparaiso: true }, 'Deslocamento-Fora-Valparaiso-' + hojeYmd + '.pdf', false);
      });
    }

    atualizarPrevMt();
  }

  function renderOcorrencias() {
    const f = filtrosOc();
    const lista = ocFiltradas(f.horas, f.setor, f.categoria).sort((a, b) => new Date(b.em) - new Date(a.em));
    $('listaOcorrencias').innerHTML = lista.length ? lista.map((o) => {
      const ci = infoCorOcorrencia(o);
      return '<div class="item-linha" style="border-left:4px solid ' + ci.cor + '"><div><span class="oc-cor-dot" style="background:' + ci.cor + '" title="' + esc(ci.curto) + '"></span><b>' + esc((o.condutas || [o.tipo]).join('; ')) + '</b> <span class="badge-sit' + (o.resultado === 'Resolvida' ? ' ok' : '') + '">' + esc(o.resultado) + '</span>' +
      '<div class="sub">' + esc((o.categorias || []).join(' · ')) + '</div>' +
      '<div class="sub">' + esc(fmt(o.em)) + ' · ' + esc(o.prefixo) + ' · ' + esc(o.setor) + (o.local ? ' · ' + esc(o.local) : '') + (o.lat != null ? ' · local no mapa' : '') + '</div>' +
      (o.registradoPor ? '<div class="sub">Operador CCO: ' + esc(o.registradoPor.nomeCompleto || o.registradoPor.nome || o.registradoPor.login) + (o.registradoPor.matricula ? ' (Mat. ' + esc(o.registradoPor.matricula) + ')' : '') + '</div>' : '') +
      (o.descricao ? '<div class="sub">' + esc(o.descricao) + '</div>' : '') + '</div>' +
      '<div><button class="btn btn-mini" data-acao="editar-oc" data-id="' + esc(o.id) + '">Editar</button> ' +
      '<button class="btn btn-mini btn-perigo" data-acao="excluir-oc" data-id="' + esc(o.id) + '">Excluir</button></div></div>';
    }).join('') : '<div class="vazio">Nenhuma ocorrência no período.</div>';
    renderCamadaOc(lista);
  }

  // ---------- mapa: tempo real, trajeto das ocorrências ou ambos ----------
  function renderCamadaOc(lista) {
    if (!mapa) return;
    const leg = $('legendaOc');
    if (!camadaOc) camadaOc = L.featureGroup(); else camadaOc.clearLayers();
    if (modoMapa === 'tempo' || (manchaEstado.ativo && manchaEstado.ocultarPinos)) {
      if (mapa.hasLayer(camadaOc)) mapa.removeLayer(camadaOc);
      leg.classList.add('oculto');
      return;
    }
    const grupos = {};
    const ordenadas = lista.filter((o) => o.lat != null && o.lon != null)
      .sort((a, b) => new Date(a.em) - new Date(b.em));
    ordenadas.forEach((o) => { (grupos[o.viaturaId] = grupos[o.viaturaId] || []).push(o); });

    const contagemCrimes = {};
    Object.keys(grupos).forEach((vid, i) => {
      const corLinha = PALETA[i % PALETA.length];
      const pts = grupos[vid];
      if (pts.length > 1) {
        L.polyline(pts.map((o) => [o.lat, o.lon]), { color: corLinha, weight: 3, opacity: 0.72, dashArray: '8 6' }).addTo(camadaOc);
      }
      pts.forEach((o, n) => {
        const ci = infoCorOcorrencia(o);
        if (!contagemCrimes[ci.curto]) contagemCrimes[ci.curto] = { cor: ci.cor, prio: ci.prio, n: 0 };
        contagemCrimes[ci.curto].n++;
        L.marker([o.lat, o.lon], {
          icon: L.divIcon({
            className: 'oc-pino',
            html: '<div class="oc-num" style="background:' + ci.cor + ';color:' + ci.txt + '">' + (n + 1) + '</div>',
            iconSize: [26, 26],
            iconAnchor: [13, 13]
          })
        })
          .bindPopup(
            '<div class="cartao-tatico">' +
              '<div><span class="leg-cor" style="background:' + ci.cor + ';border-color:#0C1B45"></span><b>' + esc(ci.curto) + '</b></div>' +
              '<b>' + esc(o.prefixo) + ' (' + esc(o.setor) + ') · ocorrência ' + (n + 1) + '</b><br>' + esc(fmt(o.em)) +
              '<br>' + esc((o.condutas || [o.tipo]).join('; ')) + (o.local ? '<br>' + esc(o.local) : '') + '<br><b>' + esc(o.resultado) + '</b>' +
              '<br><a class="btn btn-mini" style="text-decoration:none;display:inline-block;margin-top:6px" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=' + o.lat + ',' + o.lon + '">Abrir no Google Maps</a>' +
            '</div>',
            { maxWidth: 330 }
          )
          .addTo(camadaOc);
      });
    });

    const itensLeg = Object.entries(contagemCrimes)
      .sort((a, b) => a[1].prio - b[1].prio)
      .map(([nome, info]) => '<div><span class="leg-cor" style="background:' + info.cor + '"></span>' + esc(nome) + ' (' + info.n + ')</div>');

    const periodo = $('ocPeriodo').selectedOptions[0] ? $('ocPeriodo').selectedOptions[0].text : '';
    leg.innerHTML = '<b>Ocorrências por categoria</b><div class="leg-sub">' + esc(periodo) + ' (cores por natureza do crime)</div>' +
      (itensLeg.length ? itensLeg.join('') : '<div>Nenhuma ocorrência com local marcado no período.</div>');
    leg.classList.toggle('oculto', !!manchaEstado.ativo);
    if (!mapa.hasLayer(camadaOc)) camadaOc.addTo(mapa);
  }
  function definirModoMapa(m, ajustar) {
    modoMapa = m;
    document.querySelectorAll('#mapaModos .modo').forEach((b) => b.classList.toggle('ativo', b.dataset.modo === m));
    renderMapa();
    renderOcorrencias();
    if (ajustar !== false && mapa && m !== 'tempo' && camadaOc) {
      const b = camadaOc.getBounds();
      if (b.isValid()) mapa.fitBounds(b.pad(0.25), { maxZoom: 16 });
    }
  }
  function definirMapaExpandido(expandir) {
    const princ = $('principal');
    if (!princ) return;
    const exp = typeof expandir === 'boolean' ? expandir : !princ.classList.contains('mapa-expandido');
    princ.classList.toggle('mapa-expandido', exp);
    if ($('btnExpandir')) $('btnExpandir').textContent = exp ? 'Reduzir mapa' : 'Expandir mapa';
    if ($('btnReabrirPainelDir')) $('btnReabrirPainelDir').classList.toggle('oculto', !exp);
    setTimeout(() => { if (mapa) mapa.invalidateSize(); }, 160);
  }

  function alternarExpandir() {
    definirMapaExpandido();
  }

  function aplicarLarguraPainelDir(pct) {
    const princ = $('principal');
    if (!princ) return;
    const lim = Math.max(22, Math.min(76, Math.round(pct)));
    princ.style.setProperty('--painel-pct', lim + '%');
    try { localStorage.setItem('cco_painel_pct', String(lim)); } catch (e) { /* ignora */ }
  }

  function iniciarDivisorArrastavel() {
    const div = $('divisorPainel');
    const princ = $('principal');
    if (!div || !princ) return;

    // Restaura largura salva pelo usuario no PC
    try {
      const salvo = Number(localStorage.getItem('cco_painel_pct'));
      if (isFinite(salvo) && salvo >= 22 && salvo <= 76) {
        princ.style.setProperty('--painel-pct', salvo + '%');
      }
    } catch (e) { /* ignora */ }

    let arrastando = false;
    const atualizarPorX = (clientX) => {
      const rect = princ.getBoundingClientRect();
      if (!rect.width) return;
      const larguraDir = rect.right - clientX;
      const pct = (larguraDir / rect.width) * 100;
      aplicarLarguraPainelDir(pct);
      if (mapa) mapa.invalidateSize();
    };

    const iniciarArraste = (ev) => {
      if (ev.target && ev.target.closest && ev.target.closest('#btnTogglePainelDir')) return;
      if (window.innerWidth <= 960) return;
      arrastando = true;
      document.body.classList.add('arrastando-divisor');
      div.classList.add('ativo');
      ev.preventDefault();
    };

    const moverArraste = (ev) => {
      if (!arrastando) return;
      const pt = ev.touches && ev.touches[0] ? ev.touches[0] : ev;
      atualizarPorX(pt.clientX);
    };

    const finalizarArraste = () => {
      if (!arrastando) return;
      arrastando = false;
      document.body.classList.remove('arrastando-divisor');
      div.classList.remove('ativo');
      if (mapa) setTimeout(() => mapa.invalidateSize(), 80);
    };

    div.addEventListener('mousedown', iniciarArraste);
    div.addEventListener('touchstart', iniciarArraste, { passive: false });
    window.addEventListener('mousemove', moverArraste);
    window.addEventListener('touchmove', moverArraste, { passive: true });
    window.addEventListener('mouseup', finalizarArraste);
    window.addEventListener('touchend', finalizarArraste);

    div.addEventListener('dblclick', (ev) => {
      if (ev.target && ev.target.closest && ev.target.closest('#btnTogglePainelDir')) return;
      aplicarLarguraPainelDir(35);
      if (mapa) setTimeout(() => mapa.invalidateSize(), 80);
      toast('Largura padrão do painel restaurada.');
    });

    if ($('btnTogglePainelDir')) {
      $('btnTogglePainelDir').addEventListener('click', (ev) => {
        ev.stopPropagation();
        definirMapaExpandido(true);
      });
    }
    if ($('btnReabrirPainelDir')) {
      $('btnReabrirPainelDir').addEventListener('click', (ev) => {
        ev.stopPropagation();
        definirMapaExpandido(false);
      });
    }
  }

  // ---------- marcar o local da ocorrência no mapa ----------
  function iniciarMarcacaoOc(rascunho) {
    if (!mapa) { toast('Mapa indisponível neste momento.', true); return; }
    if (window.ccoMobile) window.ccoMobile.irParaMapa();
    marcandoOc = rascunho;
    fecharModal();
    mapa.closePopup();
    mapa.getContainer().style.cursor = 'crosshair';
    $('textoReposicionar').textContent = 'Clique no mapa para marcar o local da ocorrência';
    $('avisoReposicionar').classList.remove('oculto');
  }
  function encerrarMarcacaoUI() {
    if (mapa) mapa.getContainer().style.cursor = '';
    $('avisoReposicionar').classList.add('oculto');
  }
  async function concluirMarcacaoOc(ll) {
    const r = marcandoOc;
    marcandoOc = null;
    encerrarMarcacaoUI();
    r.marcado = { lat: ll.lat, lon: ll.lng };
    if (!r.local || !r.local.trim()) {
      const endRev = await reverterEndereco(ll.lat, ll.lng);
      if (endRev) r.local = endRev;
    }
    abrirOcorrencia(r.ocId, null, r);
  }
  function cancelarMarcacaoOc() {
    const r = marcandoOc;
    marcandoOc = null;
    encerrarMarcacaoUI();
    abrirOcorrencia(r.ocId, null, r);
  }

  // ---------- registrar / editar ocorrência ----------
  function lerFormOc(marcado, ocId) {
    return {
      ocId: ocId || null, vtrId: $('oVtr').value, setor: $('oSetor') ? $('oSetor').value : '', data: $('oData').value,
      condutas: Array.from(document.querySelectorAll('#modalCorpo input[data-ci]:checked')).map((c) => c.value),
      outras: $('oOutras').value, local: $('oLocal').value, desc: $('oDesc').value, res: $('oRes').value, marcado: marcado
    };
  }
  function abrirOcorrencia(ocId, viaturaId, rascunho) {
    if (ehLeitura()) { avisarLeitura(); return; }
    const ed = ocId ? dados.ocorrencias.find((o) => o.id === ocId) : null;
    if (!ed && viaturaId && !rascunho) {
      const vv = viaturaPorId(viaturaId);
      if (vv && RESTRITOS.includes(vv.status)) { alerta('Viatura "' + vv.status + '": não é possível registrar ocorrência atendida por ela.'); return; }
    }
    const ativas = dados.frota.filter((v) => !RESTRITOS.includes(v.status) || (ed && ed.viaturaId === v.id));
    if (!ativas.length) { alerta('Não há viatura em operação ou disponível para registrar a ocorrência.'); return; }
    const r = rascunho || null;
    const vSel = r ? r.vtrId : (ed ? ed.viaturaId : (viaturaId || ativas[0].id));
    const d0 = new Date(ed ? ed.em : Date.now());
    const p2 = (n) => String(n).padStart(2, '0');
    const dtLocal = r ? r.data : (d0.getFullYear() + '-' + p2(d0.getMonth() + 1) + '-' + p2(d0.getDate()) + 'T' + p2(d0.getHours()) + ':' + p2(d0.getMinutes()));
    const selecionadas = new Set(r ? r.condutas : (ed ? ed.condutas : []));
    const conhecidas = new Set();
    catalogo().forEach((c) => c.itens.forEach((i) => conhecidas.add(i)));
    const outrasTxt = r ? r.outras : (ed ? ed.condutas.filter((x) => !conhecidas.has(x)).join('; ') : '');
    let marcado = r ? r.marcado : (ed && ed.lat != null ? { lat: ed.lat, lon: ed.lon } : null);
    const opt = (lista, sel) => lista.map((x) => '<option' + (x === sel ? ' selected' : '') + '>' + esc(x) + '</option>').join('');
    const checklist = catalogo().map((c) => {
      const n = c.itens.filter((i) => selecionadas.has(i)).length;
      return '<details class="cat"' + (n ? ' open' : '') + '><summary>' + esc(c.categoria) + (n ? ' (' + n + ' marcada(s))' : '') + '</summary>' +
        c.itens.map((i) => '<label class="chip item"><input type="checkbox" data-ci="1" value="' + esc(i) + '"' + (selecionadas.has(i) ? ' checked' : '') + '> ' + esc(i) + '</label>').join('') + '</details>';
    }).join('');
    abrirModal(ed ? 'Editar ocorrência' : 'Nova ocorrência',
      '<div class="grade-2">' +
        '<div><label>Viatura</label><select id="oVtr">' + ativas.map((v) => '<option value="' + esc(v.id) + '"' + (v.id === vSel ? ' selected' : '') + '>' + esc(v.prefixo) + ' · ' + esc(v.setor) + '</option>').join('') + '</select></div>' +
        '<div><label>Setor da ocorrência (auto-detectado pelo mapa)</label><select id="oSetor">' +
          listaSetores().map((s) => {
            const setInit = (r && r.setor) || (ed && ed.setor) || ((viaturaPorId(vSel) || {}).setor) || listaSetores()[0];
            return '<option value="' + esc(s) + '"' + (s === setInit ? ' selected' : '') + '>' + esc(s) + '</option>';
          }).join('') +
        '</select></div>' +
      '</div>' +
      '<label>Data e hora do atendimento</label><input type="datetime-local" id="oData" value="' + esc(dtLocal) + '">' +
      '<label>Endereço / Local / Etapa (busca automática estilo Uber — fixa no mapa sozinho)</label>' +
      '<div class="auto-wrap"><div class="auto-input-linha">' +
        '<input type="text" id="oLocal" value="' + esc(r ? r.local : (ed ? ed.local : '')) + '" placeholder="Ex.: Etapa A, Rua 18, Casa 11 ou Parque Esplanada III">' +
        '<button type="button" class="btn btn-mini" id="oBuscarEnd">Buscar</button>' +
      '</div><div id="oEndLista" class="auto-lista oculto"></div></div>' +
      '<div class="linha-botoes" style="margin-top:5px;align-items:center">' +
        '<button class="btn btn-mini" id="oMarcar" type="button">Marcar no mapa (manual)</button>' +
        '<button class="btn btn-mini" id="oLimpar" type="button">Limpar ponto</button>' +
        '<span class="card-meta auto-status" id="oMarcaTxt" style="margin:0"></span>' +
      '</div>' +
      '<label>Condutas / Crimes atendidos (Código Penal, Leis Especiais e Competência GCM)</label>' +
      '<input type="search" id="oBuscaCrime" placeholder="Filtrar crime, artigo ou palavra-chave (ex.: 157, furto, Maria da Penha, escola, arma...)">' +
      '<div id="oSelecionadasBox" class="sel-crimes-box"></div>' +
      '<div id="oChecklistWrap" class="checklist-wrap">' + checklist + '</div>' +
      '<label>Outras condutas (digite; separe por ponto e vírgula)</label><input type="text" id="oOutras" value="' + esc(outrasTxt) + '">' +
      '<label>Descrição completa do atendimento (o que houve)</label><textarea id="oDesc" rows="3" placeholder="Relate os fatos, envolvidos, providências e destino">' + esc(r ? r.desc : (ed ? ed.descricao : '')) + '</textarea>' +
      '<label>Situação / Desfecho da Ocorrência (o que deu)</label><select id="oRes">' + opt(RESULTADOS, r ? r.res : (ed ? ed.resultado : 'Resolvida')) + '</select>' +
      '<div class="motivo" id="mErro"></div>',
      [{ rotulo: 'Cancelar', fn: fecharModal },
        { rotulo: 'Salvar ocorrência', classe: 'btn-primario', fn: async () => {
          const v = viaturaPorId($('oVtr').value);
          const data = new Date($('oData').value);
          if (!v) { erroInline('Selecione a viatura.'); return; }
          if (isNaN(data.getTime())) { erroInline('Informe data e hora válidas.'); return; }
          if (data.getTime() > Date.now() + 60000) { erroInline('A data e hora não podem estar no futuro.'); return; }
          const condutas = Array.from(document.querySelectorAll('#modalCorpo input[data-ci]:checked')).map((c) => c.value);
          $('oOutras').value.split(';').map((s) => s.trim()).filter(Boolean).forEach((x) => { if (!condutas.includes(x)) condutas.push(x); });
          if (!condutas.length) { erroInline('Marque ao menos uma conduta no checklist (ou digite em "Outras condutas").'); return; }
          const localTxt = $('oLocal').value.trim();
          // Se o operador digitou um endereço mas não clicou na sugestão, tenta fixar automaticamente no mapa ao salvar
          if (!marcado && localTxt.length >= 4) {
            try {
              const achados = await buscarEnderecos(localTxt);
              if (achados.length) {
                let lat = achados[0].lat, lon = achados[0].lon;
                if ((lat == null || lon == null) && achados[0].placeId) {
                  const det = await resolverPlaceGoogle(achados[0].placeId);
                  if (det) { lat = det.lat; lon = det.lon; }
                }
                if (isFinite(lat) && isFinite(lon)) marcado = { lat, lon };
              }
            } catch (e) { /* segue sem travar o salvamento */ }
          }
          const categorias = Array.from(new Set(condutas.map((x) => categoriaDe(x) || OUTROS_CAT)));
          const setorDetect = marcado ? setorDoPonto(marcado.lat, marcado.lon) : null;
          const setorEscolhido = ($('oSetor') && $('oSetor').value) || setorDetect || (ed ? ed.setor : v.setor);
          const reg = {
            id: ed ? ed.id : uid(), em: data.toISOString(), viaturaId: v.id, prefixo: v.prefixo,
            setor: setorEscolhido,
            equipeResumo: (ed && ed.equipeResumo) ? ed.equipeResumo : snapshotEquipeViatura(v),
            condutas: condutas, categorias: categorias, tipo: condutas.join('; '),
            local: localTxt, descricao: $('oDesc').value.trim(), resultado: $('oRes').value,
            registradoPor: (ed && ed.registradoPor) ? ed.registradoPor : resolverAutorOcorrencia(),
            alteradoPor: ed ? resolverAutorOcorrencia() : null,
            lat: marcado ? marcado.lat : (ed ? null : (v.lat == null ? null : v.lat)),
            lon: marcado ? marcado.lon : (ed ? null : (v.lon == null ? null : v.lon))
          };
          if (ed) Object.assign(ed, reg); else dados.ocorrencias.push(reg);
          log((ed ? 'Ocorrência alterada: ' : 'Ocorrência registrada: ') + reg.prefixo + ' (' + reg.setor + ') | ' + reg.tipo + ' | Categoria: ' + categorias.join(', ') + ' | Local: ' + (reg.local || '-') + ' | ' + reg.resultado);
          if (!ed && !RESTRITOS.includes(v.status) && Date.now() - data.getTime() < 7200000) {
            const sit = { 'Resolvida': 'Resolvido', 'Encaminhada à Polícia': 'Resolvido', 'Em andamento': 'Em atendimento' }[reg.resultado] || '';
            v.relato = { local: reg.local, descricao: reg.tipo, situacao: sit, em: new Date().toISOString() };
            if (marcado) {
              v.lat = marcado.lat; v.lon = marcado.lon;
              v.fonteLoc = 'Ocorrência (' + (reg.local || 'mapa') + ')';
              v.atualizadoEm = new Date().toISOString();
            }
          }
          salvar(); fecharModal(); renderTudo();
        } }]);

    const rotulo = (atualizarSetor) => {
      if (marcado) {
        const sDet = setorDoPonto(marcado.lat, marcado.lon);
        if (atualizarSetor && sDet && $('oSetor')) $('oSetor').value = sDet;
        $('oMarcaTxt').innerHTML = '<span class="auto-ok">Fixado no mapa (' + marcado.lat.toFixed(5) + ', ' + marcado.lon.toFixed(5) + ')' + (sDet ? ' · ' + esc(sDet) : '') + '</span>';
      } else {
        $('oMarcaTxt').innerHTML = ed ? 'Sem ponto no mapa.' : 'Digite o endereço acima para fixar automaticamente.';
      }
    };
    rotulo(!!(r && r.marcado));

    const autoOc = ligarAutocompleteEndereco($('oLocal'), $('oEndLista'), $('oMarcaTxt'), (sel) => {
      marcado = { lat: sel.lat, lon: sel.lon };
      rotulo(true);
    });
    $('oBuscarEnd').addEventListener('click', () => autoOc.buscarAgora());
    $('oLimpar').addEventListener('click', () => { marcado = null; rotulo(); });
    $('oMarcar').addEventListener('click', () => iniciarMarcacaoOc(lerFormOc(marcado, ocId)));

    // Filtro rápido de crimes/artigos e resumo de selecionados
    const atualizarResumoCrimes = () => {
      const marc = Array.from(document.querySelectorAll('#oChecklistWrap input[data-ci]:checked')).map((c) => c.value);
      $('oSelecionadasBox').innerHTML = marc.length
        ? '<b>' + marc.length + ' marcada(s):</b> ' + marc.map((x) => '<span class="sel-chip">' + esc(x) + '</span>').join(' ')
        : '<span class="card-meta">Nenhuma conduta marcada ainda. Use a busca acima ou abra uma categoria.</span>';
    };
    atualizarResumoCrimes();
    $('oChecklistWrap').addEventListener('change', atualizarResumoCrimes);
    $('oBuscaCrime').addEventListener('input', (ev) => {
      const termo = normTexto(ev.target.value.trim());
      document.querySelectorAll('#oChecklistWrap details.cat').forEach((det) => {
        const sumTxt = normTexto(det.querySelector('summary').textContent);
        let visiveis = 0;
        det.querySelectorAll('label.chip.item').forEach((lbl) => {
          const bate = !termo || sumTxt.includes(termo) || normTexto(lbl.textContent).includes(termo);
          lbl.classList.toggle('oculto', !bate);
          if (bate) visiveis++;
        });
        det.classList.toggle('oculto', visiveis === 0);
        if (termo && visiveis > 0) det.open = true;
      });
    });
  }
  async function excluirOcorrencia(id) {
    if (!ehAdminMestre()) { avisarMestre(); return; }
    const o = dados.ocorrencias.find((x) => x.id === id);
    if (!o) return;
    if (!(await confirmar('Excluir a ocorrência "' + o.tipo + '" de ' + o.prefixo + ' (' + fmt(o.em) + ')?', 'Excluir'))) return;
    dados.ocorrencias = dados.ocorrencias.filter((x) => x.id !== id);
    log('Ocorrência excluída: ' + o.prefixo + ' | ' + o.tipo + ' | ' + fmt(o.em));
    salvar(); renderTudo();
  }

  // ---------- foco dos setores e catálogo ----------
  function abrirFocoSetores() {
    if (!ehAdminMestre()) { avisarMestre(); return; }
    const cats = catalogo().map((c) => c.categoria);
    const setores = listaSetores();
    const foco = dados.config.focoSetores || {};
    abrirModal('Foco dos Setores (competência criminal)',
      '<p class="card-meta">Marque as categorias de condutas que cada setor deve priorizar. O Painel por Setor mostra quanto das ocorrências reais ficou dentro desse foco.</p>' +
      setores.map((s, i) => '<fieldset class="foco"><legend>' + esc(s) + '</legend>' +
        cats.map((t, j) => '<label class="chip"><input type="checkbox" data-s="' + i + '" data-t="' + j + '"' + ((foco[s] || []).includes(t) ? ' checked' : '') + '> ' + esc(t) + '</label>').join('') + '</fieldset>').join(''),
      [{ rotulo: 'Cancelar', fn: fecharModal },
        { rotulo: 'Salvar', classe: 'btn-primario', fn: () => {
          const novo = {};
          document.querySelectorAll('#modalCorpo input[data-s]:checked').forEach((c) => {
            const s = setores[Number(c.dataset.s)];
            (novo[s] = novo[s] || []).push(cats[Number(c.dataset.t)]);
          });
          dados.config.focoSetores = novo;
          log('Foco criminal dos setores atualizado');
          salvar(); fecharModal(); renderTudo();
        } }]);
  }
  function abrirCatalogo() {
    if (!ehAdminMestre()) { avisarMestre(); return; }
    abrirModal('Catálogo de condutas (checklist)',
      '<p class="card-meta">Cada linha que começa com # é uma categoria. As linhas abaixo dela são as condutas do checklist. Pode incluir, apagar e renomear. Ocorrências já registradas não mudam.</p>' +
      '<textarea id="cTexto" rows="18" class="relatorio-texto">' + esc(catalogoParaTexto(catalogo())) + '</textarea><div class="motivo" id="mErro"></div>',
      [{ rotulo: 'Cancelar', fn: fecharModal },
        { rotulo: 'Restaurar catálogo padrão', fn: () => { $('cTexto').value = catalogoParaTexto(CATALOGO_PADRAO); } },
        { rotulo: 'Salvar', classe: 'btn-primario', fn: () => {
          const novo = textoParaCatalogo($('cTexto').value);
          if (!novo.length) { erroInline('Informe ao menos uma categoria (linha com #) com condutas embaixo.'); return; }
          dados.config.catalogoCrimes = novo;
          const nomes = novo.map((c) => c.categoria);
          Object.keys(dados.config.focoSetores).forEach((s) => { dados.config.focoSetores[s] = dados.config.focoSetores[s].filter((c) => nomes.includes(c)); });
          log('Catálogo de condutas atualizado (' + novo.length + ' categorias)');
          salvar(); fecharModal(); renderTudo();
        } }]);
  }

  // ---------- painel: mapa criminal por setor ----------
  function htmlPainelOc(horas) {
    const lista = ocFiltradas(horas);
    if (!lista.length) return '<div class="vazio">Sem ocorrências no período.</div>';
    const barra = (n, max, rot) => '<div class="barra-linha"><span class="barra-rot" title="' + esc(rot) + '">' + esc(rot) + '</span><div class="barra-trilho"><div class="barra-preench" style="width:' + (max ? Math.round(n / max * 100) : 0) + '%"></div></div><span class="barra-num">' + n + '</span></div>';
    const contar = (arr, fn) => {
      const m = {};
      arr.forEach((o) => fn(o).forEach((k) => { m[k] = (m[k] || 0) + 1; }));
      return Object.entries(m).sort((a, b) => b[1] - a[1]);
    };
    const bloco = (titulo, pares, max) => '<div class="sub-titulo">' + titulo + '</div>' + pares.map((x) => barra(x[1], max, x[0])).join('');
    const geralCat = contar(lista, (o) => o.categorias || [OUTROS_CAT]);
    const geralCond = contar(lista, (o) => o.condutas || [o.tipo]).slice(0, 10);
    let html = '<div class="card-meta">Total no período: <b>' + lista.length + '</b> ocorrência(s)</div>' +
      '<div class="painel-setor"><h3>Mapa criminal geral</h3>' + bloco('Por categoria', geralCat, geralCat[0][1]) + bloco('Condutas mais atendidas', geralCond, geralCond[0][1]) + '</div>';
    const setores = Array.from(new Set(listaSetores().concat(lista.map((o) => o.setor))));
    setores.forEach((s) => {
      const doSetor = lista.filter((o) => o.setor === s);
      if (!doSetor.length) return;
      const porCat = contar(doSetor, (o) => o.categorias || [OUTROS_CAT]);
      const porCond = contar(doSetor, (o) => o.condutas || [o.tipo]).slice(0, 8);
      const porFaixa = FAIXAS.map((f) => [f[0], doSetor.filter((o) => { const h = new Date(o.em).getHours(); return h >= f[1] && h < f[2]; }).length]);
      const foco = (dados.config.focoSetores || {})[s] || [];
      let aderencia;
      if (foco.length) {
        const dentro = doSetor.filter((o) => (o.categorias || []).some((c) => foco.includes(c))).length;
        aderencia = '<div class="card-meta">Foco do setor: ' + esc(foco.join(', ')) + ' · <b>' + Math.round(dentro / doSetor.length * 100) + '%</b> das ocorrências dentro do foco (' + dentro + ' de ' + doSetor.length + ')</div>';
      } else aderencia = '<div class="card-meta">Foco do setor não definido (use "Foco dos Setores").</div>';
      const maxF = Math.max.apply(null, porFaixa.map((x) => x[1]));
      html += '<div class="painel-setor"><h3>' + esc(s) + ' · ' + doSetor.length + ' ocorrência(s)</h3>' + aderencia +
        bloco('Por categoria', porCat, porCat[0][1]) + bloco('Condutas mais atendidas', porCond, porCond[0][1]) + bloco('Por horário', porFaixa, maxF) + '</div>';
    });
    const mapaLoc = {};
    lista.forEach((o) => {
      if (!o.local) return;
      const k = o.local.trim().toLowerCase();
      if (!mapaLoc[k]) mapaLoc[k] = { rot: o.local.trim(), n: 0 };
      mapaLoc[k].n++;
    });
    const locais = Object.values(mapaLoc).sort((a, b) => b.n - a.n).slice(0, 10);
    if (locais.length) html += '<div class="painel-setor"><h3>Locais e endereços com mais ocorrências</h3>' + locais.map((x) => barra(x.n, locais[0].n, x.rot)).join('') + '</div>';
    return html;
  }
  function abrirPainelOc() {
    abrirModal('Mapa criminal por Setor',
      '<label>Período</label><select id="pPeriodo"><option value="24">Últimas 24 horas</option><option value="168" selected>Últimos 7 dias</option><option value="360">Últimos 15 dias</option><option value="720">Últimos 30 dias</option><option value="2160">Últimos 90 dias</option><option value="0">Todo o período</option></select><div id="pConteudo"></div>',
      [
        { rotulo: 'Fechar', fn: fecharModal },
        { rotulo: 'Imprimir / PDF Mancha e Mapa', classe: 'btn-primario', fn: () => abrirRelatorioManchaCriminal() }
      ]);
    const atualizar = () => { $('pConteudo').innerHTML = htmlPainelOc(Number($('pPeriodo').value)); };
    $('pPeriodo').addEventListener('change', atualizar);
    atualizar();
  }

  // ================= Eventos =================
  function ligarEventos() {
    document.addEventListener('click', (ev) => {
      const el = ev.target.closest('[data-acao]');
      if (!el || el.tagName === 'SELECT') return;
      const id = el.dataset.id;
      switch (el.dataset.acao) {
        case 'editar': editarViatura(id); break;
        case 'endereco-vtr': posicionarPorEndereco(id); break;
        case 'centralizar': centralizar(id); break;
        case 'abrir-plantao': abrirPlantaoCCO('atual'); break;
        case 'pausa-plantao': abrirModalPausaCCO(false); break;
        case 'retornar-pausa': retornarDaPausaCCO(false); break;
        case 'encerrar-plantao': abrirEncerrarPlantaoCCO(); break;
        case 'relato': abrirRelato(id); break;
        case 'ficha': abrirFicha(id); break;
        case 'ocorrencia': abrirOcorrencia(null, id); break;
        case 'editar-oc': abrirOcorrencia(id, null); break;
        case 'excluir-oc': excluirOcorrencia(id); break;
        case 'reposicionar': iniciarReposicionar(id); break;
        case 'assumir-gps-vtr': assumirViaturaELigarGps(id); break;
        case 'desligar-gps-vtr': desligarGpsAoVivoLocal(false); break;
        case 'editar-efetivo': editarEfetivoForm(id); break;
        case 'excluir-efetivo': excluirEfetivo(id); break;
        case 'editar-frota': editarFrotaForm(id); break;
        case 'excluir-frota': excluirFrota(id); break;
        default: break;
      }
    }, true);
    document.addEventListener('change', (ev) => {
      const el = ev.target;
      if (el.matches && el.matches('select[data-acao="status"]')) mudarStatus(el.dataset.id, el.value);
    });
    document.querySelectorAll('.contador').forEach((b) => b.addEventListener('click', () => {
      filtros.status = b.dataset.filtro;
      $('filtroStatus').value = filtros.status;
      renderContadores(); renderOperacao(); renderMapa();
    }));
    $('filtroStatus').addEventListener('change', (e) => { filtros.status = e.target.value; renderContadores(); renderOperacao(); renderMapa(); });
    $('filtroSetor').addEventListener('change', (e) => { filtros.setor = e.target.value; renderOperacao(); renderMapa(); });
    $('buscaOperacao').addEventListener('input', (e) => { filtros.busca = e.target.value; renderOperacao(); renderMapa(); });
    $('buscaHistorico').addEventListener('input', renderHistorico);
    document.querySelectorAll('.aba').forEach((a) => a.addEventListener('click', () => {
      document.querySelectorAll('.aba').forEach((x) => x.classList.toggle('ativa', x === a));
      document.querySelectorAll('.painel-aba').forEach((p) => p.classList.toggle('oculto', p.id !== 'aba-' + a.dataset.aba));
    }));
    $('buscaEfetivo').addEventListener('input', renderEfetivo);
    if ($('btnNovoEfetivoFlutuante')) {
      $('btnNovoEfetivoFlutuante').addEventListener('click', () => abrirModalEfetivo(null));
    }
    iniciarDivisorArrastavel();
    $('btnSalvarFrota').addEventListener('click', salvarFrota);
    $('btnLimparFrota').addEventListener('click', limparFrota);
    $('btnGps').addEventListener('click', abrirConfigGps);
    $('btnSimular').addEventListener('click', alternarSimulacao);
    if ($('btnPlantao')) $('btnPlantao').addEventListener('click', () => abrirPlantaoCCO('atual'));
    if ($('btnGavetaPlantao')) $('btnGavetaPlantao').addEventListener('click', () => abrirPlantaoCCO('atual'));
    if ($('btnGavetaResumo')) $('btnGavetaResumo').addEventListener('click', () => abrirResumo('atual'));
    if ($('btnGavetaRelatorioMancha')) $('btnGavetaRelatorioMancha').addEventListener('click', abrirRelatorioManchaCriminal);
    if ($('btnGavetaMapeamentoTurno')) $('btnGavetaMapeamentoTurno').addEventListener('click', abrirRelatorioMapeamentoTurno);
    if ($('btnAlertaEncerrarPlantao')) $('btnAlertaEncerrarPlantao').addEventListener('click', abrirEncerrarPlantaoCCO);
    if ($('btnAlertaSilenciar')) $('btnAlertaSilenciar').addEventListener('click', () => {
      alertaPlantaoSilenciadoAte = Date.now() + 15 * 60000;
      $('alertaPlantaoBanner').classList.add('oculto');
      toast('Aviso silenciado por 15 minutos.');
    });
    if ($('btnAlertaFazerBackup')) $('btnAlertaFazerBackup').addEventListener('click', abrirBackup);
    if ($('btnGpsBannerCentralizar')) $('btnGpsBannerCentralizar').addEventListener('click', () => {
      if (gpsTransmissaoAtual && gpsTransmissaoAtual.vtrId) centralizar(gpsTransmissaoAtual.vtrId);
    });
    if ($('btnGpsBannerDesligar')) $('btnGpsBannerDesligar').addEventListener('click', () => desligarGpsAoVivoLocal(false));
    if ($('btnPerimetroVerMapa')) $('btnPerimetroVerMapa').addEventListener('click', () => {
      const vid = $('alertaPerimetroBanner') ? $('alertaPerimetroBanner').dataset.vtrId : '';
      if (vid) centralizar(vid);
    });
    if ($('btnPerimetroCiente')) $('btnPerimetroCiente').addEventListener('click', () => {
      alertaPerimetroSilenciadoAte = Date.now() + 30 * 60000;
      $('alertaPerimetroBanner').classList.add('oculto');
      toast('Aviso de perímetro silenciado por 30 minutos.');
    });
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && gpsTransmissaoAtual) ativarWakeLockGps();
    });
    window.addEventListener('beforeunload', () => {
      if (gpsTransmissaoAtual && gpsTransmissaoAtual.vtrId && window.ccoCloud && window.ccoCloud.encerrarGpsAoVivo) {
        window.ccoCloud.encerrarGpsAoVivo(gpsTransmissaoAtual.vtrId, {});
      }
    });
    if ($('btnAlertaBackupSilenciar')) $('btnAlertaBackupSilenciar').addEventListener('click', () => {
      alertaBackupSilenciadoAte = Date.now() + 4 * 3600000;
      $('alertaBackupBanner').classList.add('oculto');
      toast('Aviso de backup silenciado por 4 horas nesta sessão.');
    });
    $('btnResumo').addEventListener('click', () => abrirResumo('atual'));
    if ($('btnBiblioteca')) $('btnBiblioteca').addEventListener('click', () => abrirResumo('biblioteca'));
    $('btnBackup').addEventListener('click', abrirBackup);
    $('btnConfig').addEventListener('click', abrirConfigMapa);
    $('btnCancelarReposicionar').addEventListener('click', cancelarReposicionar);
    $('btnNovaOc').addEventListener('click', () => abrirOcorrencia(null, null));
    $('btnPainelOc').addEventListener('click', abrirPainelOc);
    if ($('btnRelatorioMancha')) $('btnRelatorioMancha').addEventListener('click', abrirRelatorioManchaCriminal);
    if ($('btnRelatorioManchaOc')) $('btnRelatorioManchaOc').addEventListener('click', abrirRelatorioManchaCriminal);
    $('btnFocoOc').addEventListener('click', abrirFocoSetores);
    $('btnCatalogoOc').addEventListener('click', abrirCatalogo);
    $('btnTema').addEventListener('click', alternarTema);
    document.querySelectorAll('#mapaModos .modo').forEach((b) => b.addEventListener('click', () => definirModoMapa(b.dataset.modo)));
    $('btnExpandir').addEventListener('click', alternarExpandir);
    $('btnSetoresMapa').addEventListener('click', () => {
      if ($('painelManchaMapa')) $('painelManchaMapa').classList.add('oculto');
      const p = $('painelSetoresMapa');
      p.classList.toggle('oculto');
      if (!p.classList.contains('oculto')) renderPainelSetoresMapa();
    });
    if ($('btnManchaMapa')) {
      $('btnManchaMapa').addEventListener('click', () => {
        if ($('painelSetoresMapa')) $('painelSetoresMapa').classList.add('oculto');
        const p = $('painelManchaMapa');
        p.classList.toggle('oculto');
        if (!p.classList.contains('oculto')) renderPainelManchaCriminal();
      });
    }
    if ($('btnFecharManchaMapa')) {
      $('btnFecharManchaMapa').addEventListener('click', () => $('painelManchaMapa').classList.add('oculto'));
    }
    if ($('btnManchaToggle')) {
      $('btnManchaToggle').addEventListener('click', () => {
        manchaEstado.ativo = !manchaEstado.ativo;
        renderManchaCriminal();
        if (manchaEstado.ativo) {
          const geo = filtrarBaseMancha(false).filter((o) => o.lat != null && o.lon != null);
          if (geo.length && mapa) {
            mapa.fitBounds(L.latLngBounds(geo.map((o) => [o.lat, o.lon])).pad(0.25), { maxZoom: 15 });
          }
          toast(geo.length ? ('Mancha Criminal ligada (' + geo.length + ' ocorrência(s)).') : 'Mancha Criminal ligada (aguardando ocorrências georreferenciadas ou use a prévia demonstrativa).');
        }
      });
    }
    if ($('btnManchaModoTotal')) {
      $('btnManchaModoTotal').addEventListener('click', () => {
        manchaEstado.modo = 'total';
        manchaEstado.crimeEspecifico = '';
        manchaEstado.categoria = 'Todas';
        renderManchaCriminal();
      });
    }
    if ($('btnManchaModoFiltro')) {
      $('btnManchaModoFiltro').addEventListener('click', () => {
        manchaEstado.modo = 'filtro';
        renderManchaCriminal();
      });
    }
    if ($('manchaCategoria')) {
      $('manchaCategoria').addEventListener('change', () => {
        manchaEstado.modo = 'filtro';
        manchaEstado.categoria = $('manchaCategoria').value;
        manchaEstado.crimeEspecifico = '';
        if (!manchaEstado.ativo) manchaEstado.ativo = true;
        renderManchaCriminal();
      });
    }
    if ($('btnManchaLimparCrime')) {
      $('btnManchaLimparCrime').addEventListener('click', () => {
        manchaEstado.crimeEspecifico = '';
        manchaEstado.categoria = 'Todas';
        manchaEstado.modo = 'total';
        renderManchaCriminal();
      });
    }
    if ($('manchaPeriodo')) {
      $('manchaPeriodo').addEventListener('change', () => {
        manchaEstado.periodoHoras = Number($('manchaPeriodo').value) || 0;
        renderManchaCriminal();
      });
    }
    if ($('manchaHorario')) {
      $('manchaHorario').addEventListener('change', () => {
        manchaEstado.horario = $('manchaHorario').value || 'todos';
        renderManchaCriminal();
      });
    }
    if ($('manchaPeso')) {
      $('manchaPeso').addEventListener('change', () => {
        manchaEstado.peso = $('manchaPeso').value || 'incidencia';
        renderManchaCriminal();
      });
    }
    if ($('manchaRaio')) {
      $('manchaRaio').addEventListener('change', () => {
        manchaEstado.raio = $('manchaRaio').value || 'medio';
        renderManchaCriminal();
      });
    }
    if ($('chkManchaOcultarPinos')) {
      $('chkManchaOcultarPinos').addEventListener('change', () => {
        manchaEstado.ocultarPinos = $('chkManchaOcultarPinos').checked;
        renderManchaCriminal();
      });
    }
    if ($('chkManchaContornoSetores')) {
      $('chkManchaContornoSetores').addEventListener('change', () => {
        manchaEstado.contornoSetores = $('chkManchaContornoSetores').checked;
        if (!manchaEstado.contornoSetores) {
          setoresVisiveis = new Set();
        } else {
          setoresVisiveis = new Set(listaSetores());
        }
        salvarSetoresVisiveis();
        renderPainelSetoresMapa();
        renderManchaCriminal();
      });
    }
    const alternarDemoMancha = () => {
      manchaEstado.modoDemo = !manchaEstado.modoDemo;
      if (manchaEstado.modoDemo) {
        manchaEstado.ativo = true;
        manchaEstado.modo = 'total';
        manchaEstado.crimeEspecifico = '';
        manchaEstado.categoria = 'Todas';
        manchaEstado.periodoHoras = 0;
        manchaEstado.horario = 'todos';
        if ($('manchaPeriodo')) $('manchaPeriodo').value = '0';
        if ($('manchaHorario')) $('manchaHorario').value = 'todos';
        if (mapa) mapa.setView([CENTRO.lat, CENTRO.lon], 13);
        toast('Exemplos reais da imprensa 2026 em Valparaíso carregados (somente visualização — nada salvo no banco).');
      } else {
        manchaEstado.periodoHoras = 720;
        if ($('manchaPeriodo')) $('manchaPeriodo').value = '720';
        toast('Exemplos 2026 desligados. Voltando à base oficial limpa do CCO.');
      }
      renderManchaCriminal();
    };
    if ($('btnManchaDemo')) $('btnManchaDemo').addEventListener('click', alternarDemoMancha);
    if ($('btnManchaSairDemo')) $('btnManchaSairDemo').addEventListener('click', alternarDemoMancha);
    $('btnFecharSetoresMapa').addEventListener('click', () => $('painelSetoresMapa').classList.add('oculto'));
    $('btnSetoresTodos').addEventListener('click', () => {
      setoresVisiveis = new Set(listaSetores());
      salvarSetoresVisiveis();
      renderCamadaSetores();
      renderPainelSetoresMapa();
      if (camadaSetores && camadaSetores.getLayers().length && mapa) {
        try { mapa.fitBounds(camadaSetores.getBounds().pad(0.12), { maxZoom: 14 }); } catch (e) { /* ignora */ }
      } else {
        toast('Nenhum setor possui limite desenhado ainda. Um Administrador pode clicar em "Restaurar modelo Valparaíso".', true);
      }
    });
    $('btnSetoresNenhum').addEventListener('click', () => {
      setoresVisiveis = new Set();
      salvarSetoresVisiveis();
      renderCamadaSetores();
      renderPainelSetoresMapa();
    });
    $('btnSetoresModelo').addEventListener('click', async () => {
      if (!ehAdmin()) { toast('Apenas Administradores (Mestre ou Auxiliar) podem restaurar o modelo de setores.', true); return; }
      if (!(await confirmar('Carregar os limites sugeridos dos Setores 01 a 06 sobre Valparaíso de Goiás? Isso substituirá os polígonos atuais desses setores e salvará na nuvem para todos.', 'Carregar modelo'))) return;
      Object.keys(AREAS_SETORES_SUGERIDAS).forEach((s) => {
        dados.config.areasSetores[s] = JSON.parse(JSON.stringify(AREAS_SETORES_SUGERIDAS[s]));
      });
      dados.config.areasSetoresVersao = 2;
      dados.config.areasSetoresApagadoManual = false;
      setoresVisiveis = new Set(listaSetores());
      salvarSetoresVisiveis();
      log('Limites territoriais sugeridos de Valparaíso de Goiás carregados e salvos na nuvem');
      renderCamadaSetores();
      renderPainelSetoresMapa();
      if (camadaSetores && camadaSetores.getLayers().length && mapa) {
        try { mapa.fitBounds(camadaSetores.getBounds().pad(0.12), { maxZoom: 14 }); } catch (e) { /* ignora */ }
      }
      await salvarAgora();
      toast('Modelo de setores de Valparaíso salvo permanentemente na nuvem para todos os usuários.');
    });
    $('btnSetoresLimparTodos').addEventListener('click', async () => {
      if (!ehAdmin()) { toast('Apenas Administradores (Mestre ou Auxiliar) podem apagar os limites dos setores.', true); return; }
      if (!(await confirmar('Apagar os limites desenhados de TODOS os setores?', 'Apagar limites'))) return;
      dados.config.areasSetores = {};
      dados.config.areasSetoresVersao = 2;
      dados.config.areasSetoresApagadoManual = true;
      log('Todos os limites territoriais dos setores foram apagados');
      renderCamadaSetores();
      renderPainelSetoresMapa();
      await salvarAgora();
      toast('Todos os limites territoriais foram apagados.');
    });
    $('btnDesfazerPontoSetor').addEventListener('click', desfazerPontoSetor);
    if ($('btnLimparPontosSetor')) $('btnLimparPontosSetor').addEventListener('click', limparPontosSetor);
    $('btnConcluirSetor').addEventListener('click', concluirDesenhoSetor);
    $('btnCancelarDesenhoSetor').addEventListener('click', cancelarDesenhoSetor);

    ['ocPeriodo', 'ocSetor', 'ocTipo'].forEach((i) => $(i).addEventListener('change', renderOcorrencias));
    $('modalFechar').addEventListener('click', () => { fecharModal(); renderTudo(); });
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      if (desenhandoSetor) cancelarDesenhoSetor();
      else if (reposicionandoId || marcandoOc) cancelarReposicionar();
      else if ($('painelManchaMapa') && !$('painelManchaMapa').classList.contains('oculto')) $('painelManchaMapa').classList.add('oculto');
      else if (!$('painelSetoresMapa').classList.contains('oculto')) $('painelSetoresMapa').classList.add('oculto');
      else if (!$('modalFundo').classList.contains('oculto')) { fecharModal(); renderTudo(); }
    });
    window.addEventListener('beforeunload', () => { salvarAgora(); });
  }

  // ================= Tema: modo noturno (azul escuro) e modo claro =================
  function aplicarTema(t) {
    const tema = t === 'claro' ? 'claro' : 'noturno';
    document.documentElement.setAttribute('data-tema', tema);
    $('btnTema').textContent = tema === 'claro' ? 'Modo noturno' : 'Modo claro';
    try { localStorage.setItem('cco_tema_local', tema); } catch (e) { /* ignora */ }
  }
  function alternarTema() {
    aplicarTema(document.documentElement.getAttribute('data-tema') === 'claro' ? 'noturno' : 'claro');
  }

  function iniciarRelogio() {
    const tick = () => { $('relogio').textContent = new Date().toLocaleString('pt-BR'); };
    tick();
    setInterval(tick, 1000);
    // atualiza horários dos cards sem atrapalhar quem está digitando/selecionando
    setInterval(() => {
      renderIndicadorPlantao();
      verificarAlertaBackupAdmin();
      verificarAlertaPerimetroValparaiso();
      executarCicloRegistro30Minutos();
      const t = document.activeElement && document.activeElement.tagName;
      if (t !== 'SELECT' && t !== 'INPUT' && t !== 'TEXTAREA') renderOperacao();
    }, 20000);
  }

  // ================= Inicialização (Nuvem Firebase + Local) =================
  async function iniciar() {
    if (window.ccoAuth) await window.ccoAuth.aguardarLogin();
    if (window.ccoCloud) window.ccoCloud.iniciar();

    let carregadoNuvem = null;
    if (window.ccoCloud) {
      try { carregadoNuvem = await window.ccoCloud.carregarInicial(); } catch (e) { carregadoNuvem = null; }
    }
    let carregadoLocal = null;
    try { carregadoLocal = await window.ccoAPI.carregarDados(); } catch (e) { carregadoLocal = null; }

    if (carregadoNuvem) {
      const versaoAreasAntes = carregadoNuvem && carregadoNuvem.config ? carregadoNuvem.config.areasSetoresVersao : 0;
      dados = normalizar(carregadoNuvem);
      try { await window.ccoAPI.salvarDados(dados); } catch (e) { /* ignora */ }
      if (versaoAreasAntes !== 2 && !ehLeitura() && window.ccoCloud) {
        try { await window.ccoCloud.salvar(dados); } catch (e) { /* ignora */ }
      }
    } else if (carregadoLocal) {
      dados = normalizar(carregadoLocal);
      if (window.ccoCloud && !ehLeitura()) await window.ccoCloud.salvar(dados);
    } else {
      dados = criarDadosIniciais();
      if (!ehLeitura()) await salvarAgora();
    }

    // Aplica imediatamente a elevação dinâmica caso o usuário logado seja o Operador CCO em Plantão
    sincronizarStatusOperadorPlantao();

    let temaSalvo = null;
    try { temaSalvo = localStorage.getItem('cco_tema_local'); } catch (e) { /* ignora */ }
    aplicarTema(temaSalvo || dados.config.tema);
    // Vincula automaticamente usuarios ativos (e quem fez login agora) na aba Efetivo
    if (!ehLeitura() && window.ccoAuth && window.ccoAuth.listarUsuarios) {
      if (sincronizarListaUsuariosNoEfetivo(window.ccoAuth.listarUsuarios())) {
        await salvarAgora();
      }
    }
    iniciarMapa();
    ligarEventos();
    iniciarRelogio();
    renderTudo();
    iniciarGps();

    // Escuta alterações feitas em outros PCs ou celulares em tempo real
    if (window.ccoCloud) {
      if (typeof window.ccoCloud.escutarGpsAoVivo === 'function') {
        window.ccoCloud.escutarGpsAoVivo((mapaGps) => { aoReceberGpsAoVivoRemoto(mapaGps); });
      }
      window.ccoCloud.escutarTempoReal((remoto) => {
        dados = normalizar(remoto);
        sincronizarStatusOperadorPlantao();
        try { window.ccoAPI.salvarDados(dados); } catch (e) { /* ignora */ }
        const modalAberto = !$('modalFundo').classList.contains('oculto');
        const ativoTag = document.activeElement && document.activeElement.tagName;
        const digitando = ativoTag === 'INPUT' || ativoTag === 'TEXTAREA' || ativoTag === 'SELECT';
        if (modalAberto || digitando) {
          renderContadores();
          renderMapa();
        } else {
          renderTudo();
        }
      });
    }

    window.addEventListener('resize', () => { if (mapa) setTimeout(() => mapa.invalidateSize(), 120); });
    if (mapa) setTimeout(() => mapa.invalidateSize(), 300);
  }

  document.addEventListener('DOMContentLoaded', iniciar);
})();

/*
==========================================================================
 COMO GERAR O EXECUTÁVEL (.exe) NO WINDOWS
 Pré-requisito: Node.js LTS instalado (https://nodejs.org)
 Abra o Prompt de Comando (ou PowerShell) DENTRO da pasta cco-viaturas:

   npm install
   npm start          (abre o programa para testar)
   npm run dist       (gera o instalador e a versão portátil)

 Os arquivos .exe ficam na pasta  cco-viaturas\dist
   - CCO-Viaturas-Instalador-1.0.0.exe  (instalador NSIS)
   - CCO-Viaturas-Portatil-1.0.0.exe    (versão portátil)

 Os dados ficam em: %APPDATA%\cco-viaturas\dados-cco.json
==========================================================================
*/
