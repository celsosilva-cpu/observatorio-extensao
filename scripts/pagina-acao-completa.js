// A PÁGINA COMPLETA DE UMA AÇÃO (05/12/2026) — o segundo nível de detalhe.
//
// O feed tem dois jeitos de mostrar uma ação. O rápido é a folha que sobe por
// cima do cartão, para quem está deslizando. O completo é esta página: um
// endereço próprio, `acao/<sid>.html`, com tudo escrito no próprio arquivo.
// Isso é o que deixa a ação ser achada pelo Google e aberta direto, sem passar
// pelo feed — a folha, montada pelo navegador, nenhum buscador enxerga.
//
// O link que se COMPARTILHA continua sendo o do cartão no feed (a/<sid>.html,
// decisão do Celso em 05/12/2026). Esta página é o "Ver página completa".
//
// Fundo claro, como pede a proposta B para os detalhes (a clareza da direção C):
// a folha escura serve a quem está no meio do feed; aqui a pessoa veio para ler.
//
// Nada aqui depende do dia em que a página foi escrita. A situação ("inscrições
// abertas", "acontecendo agora") é calculada pelo navegador de quem abre, a
// partir das datas: assim a página não envelhece entre uma publicação e outra,
// e o servidor só regrava o arquivo quando um DADO da ação muda.

const { rotuloDeData, linkDoSigaa, nomeCurto, iniciais } = require('../site/observatorio/feed.js');

const ODS_NOMES = ['Erradicação da Pobreza', 'Fome Zero e Agricultura Sustentável', 'Saúde e Bem-Estar',
  'Educação de Qualidade', 'Igualdade de Gênero', 'Água Potável e Saneamento', 'Energia Limpa e Acessível',
  'Trabalho Decente e Crescimento Econômico', 'Indústria, Inovação e Infraestrutura',
  'Redução das Desigualdades', 'Cidades e Comunidades Sustentáveis', 'Consumo e Produção Responsáveis',
  'Ação Contra a Mudança Global do Clima', 'Vida na Água', 'Vida Terrestre',
  'Paz, Justiça e Instituições Eficazes', 'Parcerias e Meios de Implementação'];

const esc = (s) => String(s == null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

// "DIA DE CAMPO" → "Dia de Campo": maiúscula em cada palavra, menos nas
// miúdas (de, da, do, e…), que no meio do nome ficam minúsculas.
const MIUDAS = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'em', 'na', 'no', 'a', 'o', 'para', 'com']);
const caixaDeGente = (t) => String(t || '').toLowerCase().split(/(\s+|-|\/)/)
  .map((w, i) => (i > 0 && MIUDAS.has(w)) || !w.trim() ? w : w.charAt(0).toUpperCase() + w.slice(1))
  .join('');

const IC = {
  cal: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>',
  pin: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>',
  rel: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  share: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3.5M7.5 8 12 3.5 16.5 8"/><path d="M4.5 13.5v4.5a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-4.5"/></svg>',
};

function linhaMeta(ic, texto) {
  return `<p class="meta">${ic}<span>${esc(texto)}</span></p>`;
}

function campo(k, v, mudo) {
  return `<div class="campo"><span class="k">${esc(k)}</span><span class="v${mudo ? ' mudo' : ''}">${esc(v)}</span></div>`;
}

/**
 * @param {object} o
 * @param {object} o.acao      o item do feed.json
 * @param {object} [o.det]     a ficha conferida (feed-detalhes.json → acoes[cod])
 * @param {string} [o.resumo]  o resumo do SIGAA (resumos/<ano>.json)
 * @param {string[]} [o.publicos] a tabela de nomes de público-alvo da ficha
 * @param {string} [o.vinculo] "Docente", "Técnico-administrativo"…
 * @param {string} [o.nomeCompleto] o nome da coordenação como a ficha grava
 * @param {string} [o.foto]    caminho do retrato, relativo à raiz do site
 * @param {object} o.capa      { arquivo, tipo, selo } de escolherCapa
 * @param {string} o.imagem    a imagem deitada da prévia, em share/
 * @param {string} o.base      endereço público do site
 * @param {string} o.descricao a linha de resumo da prévia
 */
function paginaCompleta(o) {
  const a = o.acao;
  const det = o.det || null;
  const sid = encodeURIComponent(a.sid);
  const titulo = a.tit || (det && det.tt) || 'Ação de extensão';
  const classe = [a.tipo, a.tipoEsp].filter(Boolean).join(' · ');
  const data = rotuloDeData(a.ini, a.fim);
  const lugar = a.mun || a.campus || '';
  const link = linkDoSigaa(a.sid);
  const noFeed = `../feed.html?acao=${sid}`;
  const endereco = `${o.base}/acao/${sid}.html`;

  const capa = o.capa && o.capa.arquivo
    ? `<img src="../capas/${esc(o.capa.arquivo)}" alt="" />`
    : '<div class="sem-capa" aria-hidden="true"></div>';
  const selo = o.capa && o.capa.selo && o.capa.tipo !== 'desenho'
    ? `<span class="selo">${esc(o.capa.selo.charAt(0).toUpperCase() + o.capa.selo.slice(1))}</span>` : '';

  let metas = '';
  if (data) metas += linhaMeta(IC.cal, data);
  if (lugar) metas += linhaMeta(IC.pin, lugar);
  if (a.ch) metas += linhaMeta(IC.rel, `${a.ch} horas`);

  // Os números: medido quando há lista, previsto quando só há o cadastro, e
  // nunca um zero que pareça resultado.
  const nums = [];
  if (a.vagas && a.vagas.total) {
    nums.push(a.vagas.restantes == null
      ? [a.vagas.total, 'vagas oferecidas']
      : [a.vagas.restantes, `de ${a.vagas.total} vagas ainda abertas`]);
  }
  if (det && det.pt) {
    nums.push([det.pt, 'participações registradas']);
    nums.push([det.px || 0, 'de público externo']);
  } else if (a.part) {
    nums.push([a.part, 'participações conferidas']);
  }
  if (a.pubEst) nums.push([a.pubEst, 'público previsto no cadastro']);
  const blocoNums = nums.length
    ? `<section class="nums">${nums.slice(0, 4).map(([n, r]) => `<div><strong>${esc(n)}</strong><span>${esc(r)}</span></div>`).join('')}</section>`
    : '';

  const equipe = a.eq && a.eq.total ? a.eq.total
    : (det && det.eq ? det.eq.reduce((t, x) => t + x, 0) : 0);
  const area = a.area || (det && det.ar) || '';
  const campos = campo('Modalidade', caixaDeGente(classe) || '—')
    + campo('Campus', a.campus || (det && det.cp) || 'não declarado', !(a.campus || (det && det.cp)))
    + campo('Município', lugar || 'não declarado', !lugar)
    + campo('Área temática', area ? caixaDeGente(area) : 'não declarada', !area)
    + campo('Carga horária', a.ch ? `${a.ch} h` : 'não declarada', !a.ch)
    + campo('Equipe', equipe ? `${equipe} ${equipe === 1 ? 'pessoa' : 'pessoas'}` : 'nenhuma no cadastro', !equipe)
    + (a.cod ? campo('Código no SIGAA', a.cod) : '');

  const publicos = det && det.pu && o.publicos
    ? det.pu.map((i) => o.publicos[i]).filter(Boolean) : [];
  const ods = det && det.od ? det.od : [];

  // Quem coordena: nome e rosto só de quem exerce a função pública. O resto da
  // equipe, como em todo o site, aparece em número.
  let coord = '';
  if (a.coord) {
    const nome = o.nomeCompleto || caixaDeGente(a.coord);
    const cara = o.foto
      ? `<img src="../${esc(o.foto)}" alt="" />`
      : esc(iniciais(a.coord));
    coord = `<section class="bloco"><h2>Conheça quem faz acontecer</h2>
      <div class="pessoa"><span class="cara">${cara}</span><div>
        <p class="nome">${esc(nome)}</p>
        <p class="vinc">${esc(['Coordenação', o.vinculo].filter(Boolean).join(' · '))}</p>
      </div></div>
      <a class="ver-trajetoria" href="${noFeed}&amp;quem=1">Ver a trajetória de ${esc(nomeCurto(a.coord))} no feed →</a>
    </section>`;
  }

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
<title>${esc(titulo)} — Extensão UFRA</title>
<meta name="description" content="${esc(o.descricao)}" />
<link rel="canonical" href="${endereco}" />
<meta property="og:type" content="article" />
<meta property="og:site_name" content="Observatório da Extensão da UFRA" />
<meta property="og:locale" content="pt_BR" />
<meta property="og:title" content="${esc(titulo)}" />
<meta property="og:description" content="${esc(o.descricao)}" />
<meta property="og:url" content="${endereco}" />
<meta property="og:image" content="${o.base}/share/${o.imagem}" />
<meta property="og:image:width" content="800" />
<meta property="og:image:height" content="420" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="theme-color" content="#F7F8F4" />
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Sora:wght@600;700;800&display=swap" rel="stylesheet" />
<link rel="stylesheet" href="../acao.css" />
</head>
<body>
<main class="pagina">
  <nav class="topo"><a class="voltar" href="${noFeed}">← Ver no feed</a><span class="marca">UFRA · PROEX</span></nav>

  <div class="foto">${capa}${selo}</div>

  <p class="classe">${esc(classe)}</p>
  <h1>${esc(titulo)}</h1>
  <span class="estado" id="estado" data-ini="${esc(a.ini || '')}" data-fim="${esc(a.fim || '')}" data-insc="${esc(a.inscAte || '')}"></span>
  <div class="metas">${metas}<p class="meta" id="prazo" hidden>${IC.rel}<span></span></p></div>

  <div class="acoes">
    <a class="botao principal" id="principal" href="${noFeed}">Ver no feed</a>
    <button class="botao secundario" id="compartilhar" type="button" aria-label="Compartilhar">${IC.share}<span>Compartilhar</span></button>
  </div>

  ${blocoNums}

  <section class="bloco"><h2>Sobre esta oportunidade</h2>
    ${o.resumo ? `<p class="resumo">${esc(o.resumo)}</p>` : '<p class="resumo mudo">O SIGAA não traz resumo para esta ação.</p>'}
  </section>

  ${coord}

  <section class="bloco"><h2>A ação</h2>${campos}</section>

  ${publicos.length ? `<section class="bloco"><h2>Público-alvo declarado</h2><div class="tags">${publicos.map((p) => `<span>${esc(p)}</span>`).join('')}</div></section>` : ''}

  ${ods.length ? `<section class="bloco"><h2>ODS declarados</h2><div class="tags">${ods.map((i) => `<span>${i} · ${esc(ODS_NOMES[i - 1] || '')}</span>`).join('')}</div>
    <p class="nota">No SIGAA o ODS é declaração de quem cadastra, sem ordem de importância.</p></section>` : ''}

  ${det ? '' : '<p class="nota">Esta ação ainda não passou pela coleta detalhada do Observatório: o que está aqui é o que o portal público do SIGAA anuncia.</p>'}

  ${link ? `<a class="sigaa" href="${esc(link)}" target="_blank" rel="noopener">Abrir no SIGAA ↗</a>` : ''}

  <p class="fonte">Fonte: SIGAA · Observatório da Extensão da UFRA</p>
</main>
<script>
(function () {
  // A situação é do dia de quem abre, não do dia em que a página foi escrita.
  var el = document.getElementById('estado');
  var d = new Date();
  var hoje = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  var ini = el.dataset.ini, fim = el.dataset.fim, insc = el.dataset.insc;
  var MESES = ['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
  var dias = function (a, b) { return Math.round((Date.parse(b) - Date.parse(a)) / 864e5); };
  var principal = document.getElementById('principal');
  if (insc && insc >= hoje && (!fim || fim >= hoje)) {
    var falta = dias(hoje, insc);
    el.textContent = falta === 0 ? 'Inscrições encerram hoje' : falta === 1 ? 'Inscrições encerram amanhã'
      : falta <= 3 ? 'Inscrições encerram em ' + falta + ' dias' : 'Inscrições abertas';
    el.className = 'estado ' + (falta <= 3 ? 'breve' : 'aberta');
    var p = insc.split('-');
    var prazo = document.getElementById('prazo');
    prazo.querySelector('span').textContent = 'Inscrições até ' + Number(p[2]) + ' de ' + MESES[Number(p[1]) - 1];
    prazo.hidden = false;
    ${link ? `principal.href = ${JSON.stringify(link)};
    principal.target = '_blank'; principal.rel = 'noopener';
    principal.textContent = 'Inscrever-se no SIGAA';
    principal.classList.add('inscrever');` : ''}
  } else if (ini && ini > hoje) {
    var f = dias(hoje, ini);
    el.textContent = f === 1 ? 'Começa amanhã' : f <= 7 ? 'Começa em ' + f + ' dias' : 'Vai acontecer';
  } else if (fim && fim < hoje) {
    el.textContent = 'Já aconteceu';
  } else if (ini || fim) {
    el.textContent = 'Acontecendo agora'; el.className = 'estado agora';
  }
  document.getElementById('compartilhar').addEventListener('click', function () {
    // O link que se compartilha é o do cartão no feed, com a prévia de foto.
    var url = ${JSON.stringify(`${o.base}/a/${sid}.html`)};
    if (navigator.share) navigator.share({ title: document.title, url: url }).catch(function () {});
    else if (navigator.clipboard) navigator.clipboard.writeText(url).then(function () {
      var b = document.querySelector('#compartilhar span'); b.textContent = 'Link copiado';
      setTimeout(function () { b.textContent = 'Compartilhar'; }, 2000);
    });
  });
})();
</script>
</body>
</html>
`;
}

module.exports = { paginaCompleta, caixaDeGente, ODS_NOMES };
