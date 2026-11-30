// Acesso da área restrita às suas duas tabelas (usuarios_area, auditoria_area),
// direto pela API REST do Supabase. Usa a chave SECRETA do servidor: as tabelas
// têm RLS sem política, então nenhuma outra chave as enxerga.

require('dotenv').config();

async function rest(metodo, caminho, { corpo, prefer } = {}) {
  const url = process.env.SUPABASE_URL;
  const chave = process.env.SUPABASE_KEY;
  if (!url || !chave) throw new Error('SUPABASE_URL/SUPABASE_KEY não definidas');
  const resposta = await fetch(`${url}/rest/v1/${caminho}`, {
    method: metodo,
    headers: {
      apikey: chave,
      Authorization: `Bearer ${chave}`,
      'Content-Type': 'application/json',
      ...(prefer ? { Prefer: prefer } : {}),
    },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
    signal: AbortSignal.timeout(15000),
  });
  if (!resposta.ok) {
    throw new Error(`banco: HTTP ${resposta.status} em ${metodo} ${caminho.split('?')[0]}: ${(await resposta.text()).slice(0, 200)}`);
  }
  const texto = await resposta.text();
  return texto ? JSON.parse(texto) : null;
}

const enc = encodeURIComponent;
const COLUNAS_USUARIO = 'id,login,nome,senha_hash,ativo,convite_hash,convite_expira_em,ultimo_acesso_em,criado_em,permissoes';

async function usuarioPorLogin(login) {
  const linhas = await rest('GET', `usuarios_area?login=eq.${enc(login)}&select=${COLUNAS_USUARIO}`);
  return linhas[0] || null;
}

async function usuarioPorId(id) {
  const linhas = await rest('GET', `usuarios_area?id=eq.${enc(id)}&select=${COLUNAS_USUARIO}`);
  return linhas[0] || null;
}

async function listarUsuarios() {
  return rest('GET', 'usuarios_area?select=id,login,nome,ativo,senha_hash,convite_expira_em,ultimo_acesso_em,permissoes&order=login');
}

async function criarUsuario({ login, nome }) {
  const linhas = await rest('POST', 'usuarios_area', { corpo: { login, nome }, prefer: 'return=representation' });
  return linhas[0];
}

async function atualizarUsuario(id, mudancas) {
  await rest('PATCH', `usuarios_area?id=eq.${enc(id)}`, { corpo: mudancas });
}

async function gravarAuditoria(linha) {
  await rest('POST', 'auditoria_area', { corpo: linha });
}

async function listarAuditoria(limite = 50) {
  const n = Math.max(1, Math.min(200, Number(limite) || 50));
  return rest('GET', `auditoria_area?select=id,quando,usuario_login,usuario_nome,acao,detalhes&order=quando.desc&limit=${n}`);
}

module.exports = {
  usuarioPorLogin, usuarioPorId, listarUsuarios, criarUsuario, atualizarUsuario,
  gravarAuditoria, listarAuditoria,
};
