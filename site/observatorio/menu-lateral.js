/* ============================================================
   MENU LATERAL DO OBSERVATÓRIO — um só, para todas as páginas (07/12/2026)
   Cada página põe, no lugar onde o menu deve nascer:
       <script src="menu-lateral.js"></script>
   e carrega menu-lateral.css no <head>. O script escreve o menu ali mesmo,
   na hora (sem piscar), marca a página atual e cuida de abrir e fechar.

   Para mudar o menu — um item novo, outro ícone, outra ordem — é só aqui.
   ============================================================ */
(function () {
  // Ícones: os desenhos do lucide, escritos aqui para o menu não depender de
  // a página carregar o lucide (várias não carregam).
  var ICO = {
    'x': '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
    'layout-grid': '<rect width="7" height="7" x="3" y="3" rx="1"/><rect width="7" height="7" x="14" y="3" rx="1"/><rect width="7" height="7" x="14" y="14" rx="1"/><rect width="7" height="7" x="3" y="14" rx="1"/>',
    'shapes': '<path d="M8.3 10a.7.7 0 0 1-.626-1.079L11.4 3a.7.7 0 0 1 1.198-.043L16.3 8.9a.7.7 0 0 1-.572 1.1Z"/><rect x="3" y="14" width="7" height="7" rx="1"/><circle cx="17.5" cy="17.5" r="3.5"/>',
    'chevron-down': '<path d="m6 9 6 6 6-6"/>',
    'layers': '<path d="M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83z"/><path d="M2 12a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 12"/><path d="M2 17a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 17"/>',
    'folder-kanban': '<path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.93a2 2 0 0 1-1.66-.9l-.82-1.2A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13c0 1.1.9 2 2 2"/><path d="M8 10v4"/><path d="M12 10v2"/><path d="M16 10v6"/>',
    'graduation-cap': '<path d="M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z"/><path d="M22 10v6"/><path d="M6 12.5V16a6 3 0 0 0 12 0v-3.5"/>',
    'mic': '<path d="M12 19v3"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><rect x="9" y="2" width="6" height="13" rx="3"/>',
    'wrench': '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.106-3.105c.32-.322.863-.22.983.218a6 6 0 0 1-8.259 7.057l-7.91 7.91a1 1 0 0 1-2.999-3l7.91-7.91a6 6 0 0 1 7.057-8.259c.438.12.54.662.219.984z"/>',
    'package': '<path d="M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z"/><path d="M12 22V12"/><polyline points="3.29 7 12 12 20.71 7"/><path d="m7.5 4.27 9 5.15"/>',
    'gauge': '<path d="m12 14 4-4"/><path d="M3.34 19a10 10 0 1 1 17.32 0"/>',
    'book-open-check': '<path d="M12 5v16"/><path d="m16 12 2 2 4-4"/><path d="M22 6V5a2 2 0 0 0-1.999-2L16 3.002A5 5 0 0 0 12 5a5 5 0 0 0-4-2H4a2 2 0 0 0-2 2v12a2 2 0 0 0 1.999 2H8a5 5 0 0 1 4 2 5 5 0 0 1 4-2h4.001A2 2 0 0 0 22 17v-1.344"/>',
    'users': '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><path d="M16 3.128a4 4 0 0 1 0 7.744"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><circle cx="9" cy="7" r="4"/>',
    'target': '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
    'smartphone': '<rect width="14" height="20" x="5" y="2" rx="2" ry="2"/><path d="M12 18h.01"/>',
    'file-text': '<path d="M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z"/><path d="M14 2v5a1 1 0 0 0 1 1h5"/><path d="M10 9H8"/><path d="M16 13H8"/><path d="M16 17H8"/>',
    'school': '<path d="M14 22v-4a2 2 0 1 0-4 0v4"/><path d="m18 10 3.447 1.724a1 1 0 0 1 .553.894V20a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-7.382a1 1 0 0 1 .553-.894L6 10"/><path d="M18 5v17"/><path d="m4 6 7.106-3.553a2 2 0 0 1 1.788 0L20 6"/><path d="M6 5v17"/><circle cx="12" cy="9" r="2"/>',
    'shield-check': '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/>',
    'lock': '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>'
  };
  function ic(nome, classe) {
    return '<svg' + (classe ? ' class="' + classe + '"' : '') + ' viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + ICO[nome] + '</svg>';
  }

  // Página atual, pelo nome do arquivo ("/observatorio/" é a Visão Geral).
  var arq = (location.pathname.split('/').pop() || 'index.html').replace(/\.html?$/i, '') || 'index';
  function item(href, icone, nome, extra) {
    var pag = href.replace(/\.html$/, '');
    var classes = 'nav-item' + (pag === arq ? ' active' : '') + (extra ? ' ' + extra : '');
    return '<a class="' + classes + '" href="' + href + '"' + (pag === arq ? ' aria-current="page"' : '') + '>' + ic(icone) + '<span>' + nome + '</span></a>';
  }

  // As cinco modalidades moram dentro de um item só (06/12/2026): é o que faz
  // o menu caber no trilho recolhido. A ordem de dentro é a institucional — o
  // programa é guarda-chuva do projeto.
  var MODALIDADES = [
    ['programas.html', 'layers', 'Programas'],
    ['projetos.html', 'folder-kanban', 'Projetos'],
    ['cursos.html', 'graduation-cap', 'Cursos'],
    ['eventos.html', 'mic', 'Eventos'],
    ['servicos.html', 'wrench', 'Prestação de Serviços']
  ];

  var html =
    '<div class="nav-scrim" id="navScrim"></div>' +
    '<aside class="sidenav" id="sidenav" aria-label="Menu do Observatório">' +
      '<div class="nav-head">' +
        // A marca do trilho é a espiral retangular da Trama Intercalada dentro
        // de um aro. É também o botão que abre o menu.
        '<button type="button" class="nav-mark" id="railToggle" aria-label="Abrir menu" aria-expanded="false" data-rot="Abrir menu">' +
          '<svg viewBox="0 0 40 40" fill="none" stroke="#CFB17A" aria-hidden="true"><circle cx="20" cy="20" r="18" stroke-width="1.6"/><path d="M9.5 14.2h21v11.6h-21v-7.9h16.3v4.2h-11.6" stroke-width="1.7" stroke-linejoin="miter"/></svg>' +
        '</button>' +
        '<div class="nav-brand"><div class="nav-prod"><span>Observatório</span><span class="ac">da Extensão</span><span class="regua" aria-hidden="true"></span></div></div>' +
        '<button type="button" class="nav-close" id="navClose" aria-label="Recolher menu">' + ic('x') + '</button>' +
      '</div>' +
      '<nav class="nav-list">' +
        '<div class="nav-cap">Painéis</div>' +
        item('index.html', 'layout-grid', 'Visão Geral') +
        '<div class="nav-group" id="navMod">' +
          '<button type="button" class="nav-item nav-parent" id="navModBtn" aria-expanded="false" aria-controls="navModSub">' + ic('shapes') + '<span>Modalidades</span>' + ic('chevron-down', 'nav-chev') + '</button>' +
          '<div class="nav-sub" id="navModSub"><div class="nav-sub-cap">Modalidades</div>' +
            MODALIDADES.map(function (m) { return item(m[0], m[1], m[2]); }).join('') +
          '</div>' +
        '</div>' +
        item('produtos.html', 'package', 'Produtos') +
        item('indicadores.html', 'gauge', 'Indicadores Brasileiros') +
        item('curricularizacao.html', 'book-open-check', 'Curricularização') +
        item('publicos.html', 'users', 'Quem Faz e Para Quem') +
        item('forma-para-pos.html', 'school', 'Forma Pará e Pós-Graduação') +
        item('ods.html', 'target', 'ODS · Agenda 2030') +
        '<div class="nav-div" aria-hidden="true"></div>' +
        '<div class="nav-cap">Agenda</div>' +
        item('feed.html', 'smartphone', 'Feed da Extensão', 'disc') +
        '<div class="nav-cap">Gestão</div>' +
        item('relatorios.html', 'file-text', 'Relatórios') +
        item('qualidade.html', 'shield-check', 'Validade e Confiabilidade') +
        '<a class="nav-item fim" href="https://observatorio-extensao-production.up.railway.app/area/">' + ic('lock') + '<span>Área restrita</span></a>' +
      '</nav>' +
      '<div class="nav-foot"><img class="nav-marca" src="logo-proex-branco-horizontal.svg" width="773" height="259" alt="PROEX — Pró-Reitoria de Extensão da UFRA" /><div class="nav-inst">Universidade Federal Rural da Amazônia</div></div>' +
    '</aside>';

  // As fontes do menu (Manrope e a serifada do título), para as páginas que
  // ainda não as carregam.
  if (!document.querySelector('link[href*="Source+Serif+4"]')) {
    var f = document.createElement('link');
    f.rel = 'stylesheet';
    f.href = 'https://fonts.googleapis.com/css2?family=Manrope:wght@400..800&family=Source+Serif+4:opsz,wght@8..60,400..600&display=swap';
    document.head.appendChild(f);
  }

  var aqui = document.currentScript;
  aqui.insertAdjacentHTML('beforebegin', html);

  var nav = document.getElementById('sidenav');
  var scrim = document.getElementById('navScrim');
  // Encaixe: dentro do slide que encolhe (#report de 1600×900) ou preso à janela.
  var pai = nav.parentElement;
  var noSlide = pai && pai.id === 'report' && document.documentElement.dataset.escala !== 'janela';
  var modo = noSlide ? 'ml-slide' : 'ml-fixo';
  nav.classList.add(modo); scrim.classList.add(modo);
  if (noSlide) pai.classList.add('ml-com-trilho');
  else document.documentElement.classList.add('ml-fixo');

  var grupo = document.getElementById('navMod');
  var paiMod = document.getElementById('navModBtn');
  var trilho = document.getElementById('railToggle');
  var abrirGrupo = function (v) { grupo.classList.toggle('aberto', v); paiMod.setAttribute('aria-expanded', v ? 'true' : 'false'); };
  var temAtiva = !!grupo.querySelector('.nav-sub .nav-item.active');
  grupo.classList.toggle('tem-ativa', temAtiva);

  // O nome de cada item vira a etiqueta que aparece ao lado do trilho.
  nav.querySelectorAll('.nav-list > .nav-item, .nav-group > .nav-item').forEach(function (el) {
    var t = el.querySelector('span'); if (t) el.dataset.rot = t.textContent.trim();
  });

  function abrir(v) {
    nav.classList.toggle('open', v);
    scrim.classList.toggle('open', v);
    trilho.setAttribute('aria-expanded', v ? 'true' : 'false');
    // Aberto, a sanfona só nasce aberta se a página atual for uma modalidade;
    // recolhido, o balão começa sempre fechado.
    abrirGrupo(v && temAtiva);
    try { localStorage.setItem('oe_nav_open', v ? '1' : '0'); } catch (e) {}
  }
  window.MenuLateral = { abrir: abrir };

  trilho.addEventListener('click', function () { abrir(true); });
  document.getElementById('navClose').addEventListener('click', function () { abrir(false); });
  scrim.addEventListener('click', function () { abrir(false); });
  paiMod.addEventListener('click', function (e) { e.stopPropagation(); abrirGrupo(!grupo.classList.contains('aberto')); });
  // O botão de menu do cabeçalho (celular) vem depois na página: por isso a
  // escuta é no documento, e não no botão.
  document.addEventListener('click', function (e) {
    if (e.target.closest && e.target.closest('#menuBtn')) { abrir(!nav.classList.contains('open')); return; }
    // Clique fora fecha o balão das modalidades (com o menu aberto a sanfona fica).
    if (!nav.classList.contains('open') && !(e.target.closest && e.target.closest('#navMod'))) abrirGrupo(false);
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (!nav.classList.contains('open') && grupo.classList.contains('aberto')) { abrirGrupo(false); paiMod.focus(); }
    else if (nav.classList.contains('open')) abrir(false);
  });
  try { if (localStorage.getItem('oe_nav_open') === '1') abrir(true); } catch (e) {}
})();
