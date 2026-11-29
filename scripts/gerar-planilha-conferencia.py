"""
Gera a planilha de conferência manual de propostas de extensão.

Espelha o motor de validação (src/validacao/): as mesmas 5 verificações,
as mesmas contas e a mesma regra de parecer. Acompanha o guia em PDF
(docs/guia-conferencia-propostas.pdf).

Uso:
  python scripts/gerar-planilha-conferencia.py                 # gera docs/planilha-conferencia-propostas.xlsx
  python scripts/gerar-planilha-conferencia.py saida.xlsx casos.json   # (teste) usa outros casos
"""
import json
import sys
from datetime import datetime

from openpyxl import Workbook
from openpyxl.formatting.rule import CellIsRule, FormulaRule
from openpyxl.styles import Alignment, Border, Font, PatternFill, Protection, Side
from openpyxl.utils import get_column_letter
from openpyxl.workbook.defined_name import DefinedName
from openpyxl.worksheet.datavalidation import DataValidation

N_PROPOSTAS = 200      # linhas prontas na aba Propostas
N_ATIVIDADES = 1000    # linhas prontas na aba Atividades
L0 = 5                 # primeira linha de dados

# ── Paleta (a mesma do guia em PDF) ─────────────────────────────────────────
INK, INK2, INK3 = "151C27", "465163", "737E8C"
ACCENT, ACC_BG = "2F4577", "E3E8F3"
CALC_BG, RULE = "EEF2F6", "CDD5DF"
OK, OK_BG = "2A6D4B", "DEEDE4"
WARN, WARN_BG = "87600F", "F5EBD5"
BAD, BAD_BG = "9A3029", "F5DFDC"

FONT = "Calibri"
thin = Side(style="thin", color=RULE)
BORDA = Border(left=thin, right=thin, top=thin, bottom=thin)


def fill(c):
    return PatternFill("solid", start_color=c, end_color=c)


def d(s):
    return datetime.strptime(s, "%d/%m/%Y") if s else None


# ── Exemplos (os mesmos do guia; os 3 primeiros são propostas reais de 2026) ──
def casos_padrao():
    def membros(chs):
        return [[f"Participante {i + 1:02d}", ch] for i, ch in enumerate(chs)]

    return {
        "propostas": [
            {"id": 5571, "codigo": "EVxxx-2026", "titulo": "UFRA nas comunidades: uma ação de promoção à saúde e bioeconomia",
             "categoria": "EVENTO", "real": ["13/08/2026", "16/08/2026"], "curso": ["13/08/2026", "16/08/2026"], "ch": 50,
             "tipo": "FEIRA", "fonte": "AÇÃO AUTO-FINANCIADA", "obs": "EXEMPLO real — apague antes de usar"},
            {"id": 5533, "codigo": "EVxxx-2026", "titulo": "Oficina de troca de saberes sobre agroecologia e mercados",
             "categoria": "EVENTO", "real": ["17/07/2026", "19/07/2026"], "curso": ["17/07/2026", "19/07/2026"], "ch": 24,
             "tipo": "OFICINA", "fonte": "FINANCIAMENTO EXTERNO", "obs": "EXEMPLO real — apague antes de usar"},
            {"id": 5567, "codigo": "EVxxx-2026", "titulo": "Conhecimento que Transforma: aula magna do Programa de Pós-graduação",
             "categoria": "EVENTO", "real": ["01/09/2026", "01/09/2026"], "curso": ["01/09/2026", "01/09/2026"], "ch": 4,
             "tipo": "MESA REDONDA", "fonte": "AÇÃO AUTO-FINANCIADA", "obs": "EXEMPLO real — apague antes de usar"},
            {"id": "EX-1", "codigo": "", "titulo": "Inseminação artificial em bovinos e bubalinos",
             "categoria": "CURSO", "real": ["03/02/2026", "06/02/2026"], "curso": ["03/02/2026", "06/02/2026"], "ch": 40,
             "tipo": "QUALIFICAÇÃO PROFISSIONAL", "fonte": "AÇÃO AUTO-FINANCIADA", "obs": "EXEMPLO ilustrativo — apague antes de usar"},
            {"id": "EX-2", "codigo": "", "titulo": "Minicurso de boas práticas de laboratório",
             "categoria": "CURSO", "real": ["10/03/2026", "11/03/2026"], "curso": ["10/03/2026", "11/03/2026"], "ch": 20,
             "tipo": "MINICURSO", "fonte": "AÇÃO AUTO-FINANCIADA", "obs": "EXEMPLO ilustrativo — apague antes de usar"},
            {"id": "EX-3", "codigo": "", "titulo": "Curso de introdução à apicultura",
             "categoria": "CURSO", "real": ["10/03/2026", "12/03/2026"], "curso": [None, None], "ch": 20,
             "tipo": "CURSO LIVRE", "fonte": "EDITAL INTERNO", "obs": "EXEMPLO ilustrativo — apague antes de usar"},
        ],
        "atividades": [
            {"id": 5571, "desc": "Apoio e atendimento ao público", "ini": "13/08/2026", "fim": "16/08/2026", "ch": 30,
             "membros": membros([30, 30, 20, 20] + [10] * 20 + [5] * 25)},
            {"id": 5533, "desc": "Oficina de troca de saberes na comunidade quilombola", "ini": "17/07/2026", "fim": "19/07/2026", "ch": 24,
             "membros": membros([24] * 4)},
            {"id": 5567, "desc": "Organização do evento", "ini": "01/09/2026", "fim": "01/09/2026", "ch": 1,
             "membros": membros([1] * 2)},
            {"id": 5567, "desc": "Realização da mesa redonda", "ini": "01/09/2026", "fim": "01/09/2026", "ch": 2,
             "membros": membros([2] * 10)},
            {"id": "EX-1", "desc": "Aulas teóricas e práticas", "ini": "03/02/2026", "fim": "06/02/2026", "ch": 40,
             "membros": [["Coordenadora", 40], ["Instrutor", 16]]},
            {"id": "EX-2", "desc": "Organização do minicurso", "ini": "10/03/2026", "fim": "10/03/2026", "ch": 8,
             "membros": [["Monitora", 16], ["Coordenador", 8]]},
        ],
    }


# ── Helpers de estilo ─────────────────────────────────────────────────────────
def titulo(ws, texto, sub):
    ws["A1"] = texto
    ws["A1"].font = Font(name=FONT, size=16, bold=True, color=INK)
    ws["A2"] = sub
    ws["A2"].font = Font(name=FONT, size=10, color=INK2)


def cabecalho(ws, col, texto, calc):
    c = ws.cell(row=L0 - 1, column=col, value=texto)
    c.font = Font(name=FONT, size=9, bold=True, color="FFFFFF" if not calc else INK)
    c.fill = fill(ACCENT if not calc else "D5DDE7")
    c.alignment = Alignment(wrap_text=True, vertical="center", horizontal="center")
    c.border = BORDA


def grupo(ws, col_ini, col_fim, texto, calc):
    ws.merge_cells(start_row=L0 - 2, start_column=col_ini, end_row=L0 - 2, end_column=col_fim)
    c = ws.cell(row=L0 - 2, column=col_ini, value=texto)
    c.font = Font(name=FONT, size=8, bold=True, color=ACCENT if not calc else INK3)
    c.fill = fill(ACC_BG if not calc else CALC_BG)
    c.alignment = Alignment(horizontal="left", vertical="center", indent=1)


def celula_entrada(c, fmt=None):
    c.border = BORDA
    c.font = Font(name=FONT, size=10, color=INK)
    c.alignment = Alignment(vertical="top", wrap_text=True)
    c.protection = Protection(locked=False)
    if fmt:
        c.number_format = fmt


def celula_calc(c, fmt=None, bold=False, center=True):
    c.border = BORDA
    c.fill = fill(CALC_BG)
    c.font = Font(name=FONT, size=10, color=INK, bold=bold)
    c.alignment = Alignment(vertical="top", horizontal="center" if center else "left", wrap_text=True)
    if fmt:
        c.number_format = fmt


def selos(ws, rng):
    regras = [
        ("CONFORME", OK, OK_BG), ("APROVAR", OK, OK_BG), ("NÃO", OK, OK_BG),
        ("PENDÊNCIA", BAD, BAD_BG), ("DEVOLVER", BAD, BAD_BG), ("SIM", BAD, BAD_BG),
        ("ATENÇÃO", WARN, WARN_BG), ("REVISAR", WARN, WARN_BG),
        ("NÃO SE APLICA", INK3, CALC_BG), ("PULADA", WARN, WARN_BG),
    ]
    for txt, fg, bg in regras:
        ws.conditional_formatting.add(rng, CellIsRule(operator="equal", formula=[f'"{txt}"'],
                                                      font=Font(bold=True, color=fg), fill=fill(bg)))
    primeira = rng.split(":")[0]
    ws.conditional_formatting.add(rng, FormulaRule(formula=[f'OR(LEFT({primeira},8)="CONFERIR",LEFT({primeira},8)="CORRIGIR",LEFT({primeira},5)="FALTA",LEFT({primeira},9)="ATIVIDADE",LEFT({primeira},7)="ESCOLHA")'],
                                                   font=Font(bold=True, color="FFFFFF"), fill=fill(BAD)))


# ── Aba Parâmetros ────────────────────────────────────────────────────────────
def aba_parametros(wb):
    ws = wb.create_sheet("Parâmetros")
    titulo(ws, "Parâmetros das regras", "Mudou a norma? Altere aqui — todas as contas da planilha acompanham.")
    ws["A4"] = "Horas por dia (teto)"
    ws["B4"] = 12
    ws["C4"] = "Parâmetro institucional da PROEX — V1, V2 e V4"
    ws["A6"] = "Tipo reconhecido"
    ws["B6"] = "Mínimo (h)"
    ws["C6"] = "Máximo (h)"
    ws["D6"] = "O tipo do curso contém…"
    faixas = [("MINICURSO", 6, 14, "minicurso"), ("DIVULGAÇÃO", 15, 29, "divulg"), ("ATUALIZAÇÃO", 30, 59, "atualiz"),
              ("QUALIFICAÇÃO", 40, 60, "qualific"), ("CAPACITAÇÃO", 60, None, "capacit")]
    for i, (k, mn, mx, chave) in enumerate(faixas):
        r = 7 + i
        ws.cell(row=r, column=1, value=k)
        ws.cell(row=r, column=2, value=mn)
        ws.cell(row=r, column=3, value=mx)
        ws.cell(row=r, column=4, value=chave)
    ws["A12"] = "Res. CONSEPE/UFRA nº 248/2015 (Qualificação Profissional: art. 9º, § 4º). Capacitação sem máximo: deixe em branco."
    ws["A12"].font = Font(name=FONT, size=9, italic=True, color=INK3)

    listas = {
        "F": ("Categorias", ["CURSO", "EVENTO", "PRODUTO"]),
        "G": ("Tipos de curso (sugestão)", ["MINICURSO", "CURSO DE DIVULGAÇÃO", "CURSO DE ATUALIZAÇÃO",
                                            "QUALIFICAÇÃO PROFISSIONAL", "CAPACITAÇÃO"]),
        "H": ("Fontes (sugestão)", ["AÇÃO AUTO-FINANCIADA", "FINANCIAMENTO EXTERNO", "FINANCIAMENTO INTERNO"]),
        "I": ("Tipo de linha", ["ATIVIDADE", "PARTICIPANTE"]),
    }
    for col, (nome, itens) in listas.items():
        ws[f"{col}6"] = nome
        for i, v in enumerate(itens):
            ws[f"{col}{7 + i}"] = v

    for c in ["A4"] + [f"{x}6" for x in "ABCDFGHI"]:
        ws[c].font = Font(name=FONT, size=10, bold=True, color=INK)
    for c in ["A6", "B6", "C6", "D6", "F6", "G6", "H6", "I6"]:
        ws[c].fill = fill("D5DDE7")
    ws["B4"].fill = fill(ACC_BG)
    ws["B4"].font = Font(name=FONT, size=12, bold=True, color=ACCENT)
    for w, col in zip([24, 12, 12, 24, 3, 14, 30, 26, 16], "ABCDEFGHI"):
        ws.column_dimensions[col].width = w

    wb.defined_names["HPD"] = DefinedName("HPD", attr_text="'Parâmetros'!$B$4")
    wb.defined_names["FAIXAS"] = DefinedName("FAIXAS", attr_text="'Parâmetros'!$A$7:$C$11")
    return ws


# ── Aba Propostas ─────────────────────────────────────────────────────────────
COLS_P = [
    # (cabeçalho, largura, tipo) tipo: in=entrada, date, num, calc
    ("Nº SIGAA\n(ou identificação)", 11, "in"),              # A
    ("Código", 13, "in"),                                     # B
    ("Título", 34, "in"),                                     # C
    ("Coordenador(a)", 20, "in"),                             # D
    ("Categoria", 11, "in"),                                  # E
    ("Período de Realização\ninício", 12, "date"),            # F
    ("Período de Realização\nfim", 12, "date"),               # G
    ("Período do Evento\nou do Curso\ninício", 12, "date"),     # H
    ("Período do Evento\nou do Curso\nfim", 12, "date"),        # I
    ("Carga horária\n(horas)", 10, "num"),                    # J
    ("Tipo do Curso\n(só curso)", 20, "in"),                  # K
    ("Fonte de\nFinanciamento", 22, "in"),                    # L
    ("Período\nusado", 11, "calc"),                           # M
    ("Início\nusado", 11, "calc"),                            # N
    ("Fim\nusado", 11, "calc"),                               # O
    ("Dias", 10, "calc"),                                     # P
    ("Teto\n(dias × 12)", 9, "calc"),                         # Q
    ("V1\nCH do evento", 12, "calc"),                         # R
    ("V2\nCH do curso", 12, "calc"),                          # S
    ("Tipo\nreconhecido", 14, "calc"),                        # T
    ("Faixa\ndo tipo", 11, "calc"),                           # U
    ("V3\nTipo × CH", 12, "calc"),                            # V
    ("V4\nAtividades", 13, "calc"),                           # W
    ("V5\nRecursos", 13, "calc"),                             # X
    ("PARECER", 14, "calc"),                                  # Y
    ("Motivos", 42, "calc"),                                  # Z
    ("Observações", 30, "in"),                                # AA
]


def formulas_proposta(r):
    at = "Atividades"
    return {
        "M": f'=IF(A{r}="","",IF(OR(E{r}="EVENTO",E{r}="CURSO"),IF(OR(H{r}<>"",I{r}<>""),"Evento/Curso","Realização"),"—"))',
        "N": f'=IF(M{r}="Evento/Curso",IF(H{r}="","",H{r}),IF(M{r}="Realização",IF(F{r}="","",F{r}),""))',
        "O": f'=IF(M{r}="Evento/Curso",IF(I{r}="","",I{r}),IF(M{r}="Realização",IF(G{r}="","",G{r}),""))',
        "P": f'=IF(OR(M{r}="",M{r}="—"),"",IF(AND(ISNUMBER(N{r}),ISNUMBER(O{r})),IF(O{r}>=N{r},O{r}-N{r}+1,"fim antes do início"),"período incompleto"))',
        "Q": f'=IF(ISNUMBER(P{r}),P{r}*HPD,"")',
        "R": f'=IF(A{r}="","",IF(E{r}<>"EVENTO","—",IF(OR(NOT(ISNUMBER(P{r})),NOT(ISNUMBER(J{r}))),"ATENÇÃO",IF(INT(J{r})<=Q{r},"CONFORME","PENDÊNCIA"))))',
        "S": f'=IF(A{r}="","",IF(E{r}<>"CURSO","—",IF(OR(NOT(ISNUMBER(P{r})),NOT(ISNUMBER(J{r}))),"ATENÇÃO",IF(INT(J{r})<=Q{r},"CONFORME","PENDÊNCIA"))))',
        "T": (f'=IF(OR(A{r}="",E{r}<>"CURSO"),"",IF(ISNUMBER(SEARCH("minicurso",K{r})),"MINICURSO",'
              f'IF(ISNUMBER(SEARCH("divulg",K{r})),"DIVULGAÇÃO",IF(ISNUMBER(SEARCH("qualific",K{r})),"QUALIFICAÇÃO",'
              f'IF(ISNUMBER(SEARCH("atualiz",K{r})),"ATUALIZAÇÃO",IF(ISNUMBER(SEARCH("capacit",K{r})),"CAPACITAÇÃO","não reconhecido"))))))'),
        "U": (f'=IF(OR(T{r}="",T{r}="não reconhecido"),"",VLOOKUP(T{r},FAIXAS,2,0)&'
              f'IF(VLOOKUP(T{r},FAIXAS,3,0)=0," h ou mais"," a "&VLOOKUP(T{r},FAIXAS,3,0)&" h"))'),
        "V": (f'=IF(A{r}="","",IF(E{r}<>"CURSO","—",IF(NOT(ISNUMBER(J{r})),"ATENÇÃO",IF(T{r}="não reconhecido","ATENÇÃO",'
              f'IF(AND(INT(J{r})>=VLOOKUP(T{r},FAIXAS,2,0),OR(VLOOKUP(T{r},FAIXAS,3,0)=0,INT(J{r})<=VLOOKUP(T{r},FAIXAS,3,0))),"CONFORME","PENDÊNCIA")))))'),
        "W": (f'=IF(A{r}="","",IF(AND(E{r}<>"CURSO",E{r}<>"EVENTO",E{r}<>"PRODUTO"),"—",'
              f'IF(COUNTIFS({at}!$A:$A,A{r},{at}!$O:$O,"ATIVIDADE NÃO ENCONTRADA")+COUNTIFS({at}!$A:$A,A{r},{at}!$O:$O,"ESCOLHA O TIPO DA LINHA")>0,"CONFERIR ATIVIDADES",'
              f'IF(COUNTIFS({at}!$A:$A,A{r},{at}!$O:$O,"SIM")>0,"PENDÊNCIA","CONFORME"))))'),
        "X": f'=IF(A{r}="","",IF(OR(TRIM(L{r})="",AND(ISNUMBER(SEARCH("auto",L{r})),ISNUMBER(SEARCH("financiada",L{r})))),"NÃO SE APLICA","ATENÇÃO"))',
        "Y": (f'=IF(A{r}="","",IF(E{r}="","FALTA A CATEGORIA",IF(W{r}="CONFERIR ATIVIDADES","CORRIGIR ATIVIDADES",'
              f'IF(COUNTIF(R{r}:X{r},"PENDÊNCIA")>0,"DEVOLVER",IF(COUNTIF(R{r}:X{r},"ATENÇÃO")>0,"REVISAR","APROVAR")))))'),
        "Z": (f'=IF(A{r}="","",'
              f'IF(R{r}="PENDÊNCIA","V1: "&J{r}&" h em "&P{r}&" dia(s), teto "&Q{r}&" h. ","")&'
              f'IF(R{r}="ATENÇÃO","V1: período incompleto ou inválido, ou carga horária ausente. ","")&'
              f'IF(S{r}="PENDÊNCIA","V2: "&J{r}&" h em "&P{r}&" dia(s), teto "&Q{r}&" h. ","")&'
              f'IF(S{r}="ATENÇÃO","V2: período incompleto ou inválido, ou carga horária ausente. ","")&'
              f'IF(V{r}="PENDÊNCIA","V3: "&T{r}&" com "&J{r}&" h, faixa "&U{r}&". ","")&'
              f'IF(V{r}="ATENÇÃO","V3: tipo do curso não reconhecido ou carga horária ausente. ","")&'
              f'IF(W{r}="PENDÊNCIA","V4: atividade ou participante acima do teto (ver aba Atividades). ","")&'
              f'IF(W{r}="CONFERIR ATIVIDADES","V4: há linha na aba Atividades com erro de preenchimento. ","")&'
              f'IF(X{r}="ATENÇÃO","V5: fonte “"&L{r}&"” — verificar trâmite (Res. 248/2015 art. 40; Reg. PROEX art. 6º). ",""))'),
    }


def aba_propostas(wb, casos):
    ws = wb.create_sheet("Propostas")
    titulo(ws, "Conferência de propostas — uma linha por proposta", "")
    ws["A2"] = (f'="Propostas: "&COUNTA(A{L0}:A{L0 + N_PROPOSTAS - 1})&"     Aprovar: "&COUNTIF(Y{L0}:Y{L0 + N_PROPOSTAS - 1},"APROVAR")'
                f'&"     Revisar: "&COUNTIF(Y{L0}:Y{L0 + N_PROPOSTAS - 1},"REVISAR")&"     Devolver: "&COUNTIF(Y{L0}:Y{L0 + N_PROPOSTAS - 1},"DEVOLVER")')
    ws["A2"].font = Font(name=FONT, size=10, bold=True, color=ACCENT)

    grupo(ws, 1, 12, "VOCÊ PREENCHE (células brancas) — copie do SIGAA, ícone impressora", False)
    grupo(ws, 13, 26, "A PLANILHA CALCULA (células cinza) — não digite aqui", True)
    c = ws.cell(row=L0 - 2, column=27, value="VOCÊ PREENCHE")
    c.font = Font(name=FONT, size=8, bold=True, color=ACCENT)
    c.fill = fill(ACC_BG)

    for i, (cab, larg, tipo) in enumerate(COLS_P, start=1):
        cabecalho(ws, i, cab, tipo == "calc")
        ws.column_dimensions[get_column_letter(i)].width = larg
    ws.row_dimensions[L0 - 1].height = 48
    ws.cell(row=L0 - 1, column=25).fill = fill(ACCENT)
    ws.cell(row=L0 - 1, column=25).font = Font(name=FONT, size=10, bold=True, color="FFFFFF")

    for k in range(N_PROPOSTAS):
        r = L0 + k
        f = formulas_proposta(r)
        for i, (_, _, tipo) in enumerate(COLS_P, start=1):
            col = get_column_letter(i)
            cell = ws.cell(row=r, column=i)
            if tipo == "calc":
                cell.value = f[col]
                fmt = "dd/mm/yyyy" if col in "NO" else None
                celula_calc(cell, fmt, bold=(col == "Y"), center=(col not in ("Z",)))
            else:
                celula_entrada(cell, "dd/mm/yyyy" if tipo == "date" else ("0.##" if tipo == "num" else "@" if col == "A" and False else None))

    for k, p in enumerate(casos["propostas"]):
        r = L0 + k
        vals = [p["id"], p["codigo"], p["titulo"], "", p["categoria"], d(p["real"][0]), d(p["real"][1]),
                d(p["curso"][0]), d(p["curso"][1]), p["ch"], p["tipo"], p["fonte"]]
        for i, v in enumerate(vals, start=1):
            if v not in (None, ""):
                ws.cell(row=r, column=i, value=v)
        ws.cell(row=r, column=27, value=p.get("obs"))

    fim = L0 + N_PROPOSTAS - 1
    dv_cat = DataValidation(type="list", formula1="='Parâmetros'!$F$7:$F$9", allow_blank=True,
                            showErrorMessage=True, errorTitle="Categoria", error="Escolha CURSO, EVENTO ou PRODUTO.")
    dv_tipo = DataValidation(type="list", formula1="='Parâmetros'!$G$7:$G$11", allow_blank=True, showErrorMessage=False)
    dv_fonte = DataValidation(type="list", formula1="='Parâmetros'!$H$7:$H$9", allow_blank=True, showErrorMessage=False)
    dv_data = DataValidation(type="date", operator="between", formula1="DATE(2000,1,1)", formula2="DATE(2100,12,31)",
                             allow_blank=True, showErrorMessage=True, errorTitle="Data",
                             error="Digite a data no formato dd/mm/aaaa (ex.: 17/07/2026).")
    dv_num = DataValidation(type="decimal", operator="greaterThanOrEqual", formula1="0", allow_blank=True,
                            showErrorMessage=True, errorTitle="Carga horária",
                            error="Digite só o número de horas (ex.: 24).")
    for dv, rng in [(dv_cat, f"E{L0}:E{fim}"), (dv_tipo, f"K{L0}:K{fim}"), (dv_fonte, f"L{L0}:L{fim}"),
                    (dv_data, f"F{L0}:I{fim}"), (dv_num, f"J{L0}:J{fim}")]:
        dv.add(rng)
        ws.add_data_validation(dv)

    selos(ws, f"R{L0}:Y{fim}")
    ws.freeze_panes = f"B{L0}"
    ws.auto_filter.ref = f"A{L0 - 1}:AA{fim}"
    proteger(ws)
    return ws


# ── Aba Atividades ────────────────────────────────────────────────────────────
COLS_A = [
    ("Nº SIGAA\n(igual à aba Propostas)", 12, "in"),   # A
    ("Atividade\n(descrição — escreva igual em todas as linhas dela)", 36, "in"),  # B
    ("Linha", 13, "in"),                                 # C
    ("Nome do participante\n(só em PARTICIPANTE)", 26, "in"),  # D
    ("Período\ninício\n(só em ATIVIDADE)", 12, "date"),  # E
    ("Período\nfim\n(só em ATIVIDADE)", 12, "date"),     # F
    ("Carga horária\n(horas)", 10, "num"),               # G
    ("Chave", 6, "calc"),                                # H
    ("Linha da\natividade", 9, "calc"),                  # I
    ("Início\nusado", 11, "calc"),                       # J
    ("Fim\nusado", 11, "calc"),                          # K
    ("CH da\natividade", 9, "calc"),                     # L
    ("Dias", 7, "calc"),                                 # M
    ("Teto\n(dias × 12)", 9, "calc"),                    # N
    ("Acima do\nteto?", 16, "calc"),                     # O
]


def formulas_atividade(r):
    return {
        "H": f'=IF(C{r}="ATIVIDADE",A{r}&"|"&B{r},"")',
        "I": f'=IF(C{r}="PARTICIPANTE",IFERROR(MATCH(A{r}&"|"&B{r},$H:$H,0),"—"),"")',
        "J": f'=IF(C{r}="ATIVIDADE",IF(E{r}="","",E{r}),IF(ISNUMBER(I{r}),IF(INDEX($E:$E,I{r})="","",INDEX($E:$E,I{r})),""))',
        "K": f'=IF(C{r}="ATIVIDADE",IF(F{r}="","",F{r}),IF(ISNUMBER(I{r}),IF(INDEX($F:$F,I{r})="","",INDEX($F:$F,I{r})),""))',
        "L": f'=IF(C{r}="ATIVIDADE",IF(ISNUMBER(G{r}),G{r},""),IF(ISNUMBER(I{r}),IF(ISNUMBER(INDEX($G:$G,I{r})),INDEX($G:$G,I{r}),""),""))',
        "M": f'=IF(AND(ISNUMBER(J{r}),ISNUMBER(K{r})),IF(K{r}>=J{r},K{r}-J{r}+1,"—"),"")',
        "N": f'=IF(ISNUMBER(M{r}),M{r}*HPD,"")',
        "O": (f'=IF(A{r}="","",IF(AND(C{r}<>"ATIVIDADE",C{r}<>"PARTICIPANTE"),"ESCOLHA O TIPO DA LINHA",'
              f'IF(AND(C{r}="PARTICIPANTE",NOT(ISNUMBER(I{r}))),"ATIVIDADE NÃO ENCONTRADA",'
              f'IF(OR(NOT(ISNUMBER(N{r})),NOT(ISNUMBER(L{r}))),"PULADA",'
              f'IF(NOT(ISNUMBER(G{r})),"PULADA",IF(G{r}>N{r},"SIM","NÃO"))))))'),
    }


def aba_atividades(wb, casos):
    ws = wb.create_sheet("Atividades")
    titulo(ws, "Atividades e participantes — uma linha por atividade e uma por participante",
           "Copie da lupa → Objetivos/Atividades. Primeiro a linha ATIVIDADE (com período e carga horária); "
           "depois uma linha PARTICIPANTE para cada pessoa, com a MESMA descrição da atividade.")
    ws["A2"].alignment = Alignment(wrap_text=False)

    grupo(ws, 1, 7, "VOCÊ PREENCHE (células brancas) — copie do SIGAA, ícone lupa", False)
    grupo(ws, 8, 15, "A PLANILHA CALCULA (células cinza)", True)
    for i, (cab, larg, tipo) in enumerate(COLS_A, start=1):
        cabecalho(ws, i, cab, tipo == "calc")
        ws.column_dimensions[get_column_letter(i)].width = larg
    ws.row_dimensions[L0 - 1].height = 58

    for k in range(N_ATIVIDADES):
        r = L0 + k
        f = formulas_atividade(r)
        for i, (_, _, tipo) in enumerate(COLS_A, start=1):
            col = get_column_letter(i)
            cell = ws.cell(row=r, column=i)
            if tipo == "calc":
                cell.value = f[col]
                celula_calc(cell, "dd/mm/yyyy" if col in "JK" else None, bold=(col == "O"))
                if col in "HI":
                    cell.font = Font(name=FONT, size=8, color=INK3)
            else:
                celula_entrada(cell, "dd/mm/yyyy" if tipo == "date" else ("0.##" if tipo == "num" else None))

    r = L0
    for a in casos["atividades"]:
        for i, v in enumerate([a["id"], a["desc"], "ATIVIDADE", None, d(a["ini"]), d(a["fim"]), a["ch"]], start=1):
            if v not in (None, ""):
                ws.cell(row=r, column=i, value=v)
        r += 1
        for nome, ch in a["membros"]:
            for i, v in enumerate([a["id"], a["desc"], "PARTICIPANTE", nome, None, None, ch], start=1):
                if v not in (None, ""):
                    ws.cell(row=r, column=i, value=v)
            r += 1

    fim = L0 + N_ATIVIDADES - 1
    dv_linha = DataValidation(type="list", formula1="='Parâmetros'!$I$7:$I$8", allow_blank=True,
                              showErrorMessage=True, errorTitle="Linha", error="Escolha ATIVIDADE ou PARTICIPANTE.")
    dv_data = DataValidation(type="date", operator="between", formula1="DATE(2000,1,1)", formula2="DATE(2100,12,31)",
                             allow_blank=True, showErrorMessage=True, errorTitle="Data",
                             error="Digite a data no formato dd/mm/aaaa.")
    dv_num = DataValidation(type="decimal", operator="greaterThanOrEqual", formula1="0", allow_blank=True,
                            showErrorMessage=True, errorTitle="Carga horária", error="Digite só o número de horas.")
    for dv, rng in [(dv_linha, f"C{L0}:C{fim}"), (dv_data, f"E{L0}:F{fim}"), (dv_num, f"G{L0}:G{fim}")]:
        dv.add(rng)
        ws.add_data_validation(dv)

    selos(ws, f"O{L0}:O{fim}")
    ws.freeze_panes = f"C{L0}"
    ws.auto_filter.ref = f"A{L0 - 1}:O{fim}"
    proteger(ws)
    return ws


def proteger(ws):
    # Sem senha: protege as fórmulas de apagamento acidental.
    # Para desbloquear: Revisão → Desproteger Planilha.
    p = ws.protection
    p.sheet = True
    p.autoFilter = False
    p.sort = False
    p.formatColumns = False
    p.formatRows = False
    p.formatCells = False


# ── Aba Como usar ─────────────────────────────────────────────────────────────
def aba_como_usar(wb):
    ws = wb.active
    ws.title = "Como usar"
    ws.sheet_view.showGridLines = False
    ws.column_dimensions["A"].width = 3
    ws.column_dimensions["B"].width = 22
    ws.column_dimensions["C"].width = 92

    ws["B2"] = "Planilha de Conferência de Propostas de Extensão"
    ws["B2"].font = Font(name=FONT, size=18, bold=True, color=INK)
    ws["B3"] = "DEC/PROEX · UFRA — mesmas verificações, contas e parecer do sistema automático. Acompanha o Guia de Conferência (PDF)."
    ws["B3"].font = Font(name=FONT, size=10, color=INK2)

    linhas = [
        ("sec", "PASSO A PASSO"),
        ("1", "Aba Propostas: uma linha por proposta SUBMETIDA. Preencha as células brancas copiando do SIGAA (ícone impressora)."),
        ("2", "Período do Evento ou do Curso: é daí que sai a conta das 12 h por dia. Se ficar em branco, a planilha usa o Período de Realização — igual ao sistema."),
        ("3", "Carga horária: digite só o número (24, não “24 horas”). Datas no formato dd/mm/aaaa."),
        ("4", "Aba Atividades: abra a lupa → Objetivos/Atividades. Uma linha ATIVIDADE com período e carga horária; embaixo, uma linha PARTICIPANTE por pessoa, repetindo o Nº SIGAA e a descrição da atividade exatamente iguais."),
        ("5", "Proposta sem atividades cadastradas: não lance nada na aba Atividades (a V4 fica CONFORME, como no sistema)."),
        ("6", "Leia o PARECER e os Motivos na aba Propostas. Registre dúvidas na coluna Observações."),
        ("sec", "COMO O PARECER É DECIDIDO"),
        ("DEVOLVER", "Pelo menos uma verificação com PENDÊNCIA."),
        ("REVISAR", "Nenhuma pendência, mas pelo menos uma ATENÇÃO (recurso externo, dado incompleto, tipo de curso não reconhecido)."),
        ("APROVAR", "Todas as verificações aplicáveis CONFORME."),
        ("sec", "AS CINCO VERIFICAÇÕES"),
        ("V1", "EVENTO — carga horária ≤ dias do Período do Evento (ou, em branco, de Realização) × 12 h."),
        ("V2", "CURSO — carga horária ≤ dias do Período do Curso (ou, em branco, de Realização) × 12 h."),
        ("V3", "CURSO — carga horária dentro da faixa do tipo (Res. 248/2015): Minicurso 6–14 · Divulgação 15–29 · Atualização 30–59 · Qualificação 40–60 · Capacitação ≥ 60."),
        ("V4", "CURSO, EVENTO, PRODUTO — cada atividade e cada participante ≤ dias da atividade × 12 h."),
        ("V5", "Todas — fonte diferente de “Ação auto-financiada” gera ATENÇÃO (Res. 248/2015 art. 40; Regimento PROEX art. 6º)."),
        ("sec", "AVISOS DA PLANILHA"),
        ("PULADA", "Atividade sem período ou sem carga horária, ou participante sem carga horária: não entra na conta (o sistema faz o mesmo). Anote em Observações."),
        ("CORRIGIR ATIVIDADES", "Participante cuja atividade não foi achada (descrição ou Nº SIGAA digitados diferente) ou linha sem tipo. Corrija na aba Atividades."),
        ("sec", "CUIDADOS"),
        ("Exemplos", "As primeiras linhas das duas abas são EXEMPLOS (3 propostas reais e 3 ilustrativas do guia). Para começar, selecione as células brancas preenchidas e aperte Delete — não exclua linhas."),
        ("Proteção", "As células cinza estão protegidas contra apagamento acidental (sem senha). Para mudar algo: Revisão → Desproteger Planilha."),
        ("Norma mudou?", "Altere o teto de horas ou as faixas na aba Parâmetros; todas as contas acompanham."),
    ]
    r = 5
    for chave, texto in linhas:
        if chave == "sec":
            r += 1
            c = ws.cell(row=r, column=2, value=texto)
            c.font = Font(name=FONT, size=9, bold=True, color=ACCENT)
            ws.cell(row=r, column=3).border = Border(bottom=Side(style="thin", color=ACCENT))
            c.border = Border(bottom=Side(style="thin", color=ACCENT))
        else:
            k = ws.cell(row=r, column=2, value=chave)
            t = ws.cell(row=r, column=3, value=texto)
            k.font = Font(name=FONT, size=10, bold=True, color=INK)
            k.alignment = Alignment(vertical="top")
            t.font = Font(name=FONT, size=10, color=INK)
            t.alignment = Alignment(wrap_text=True, vertical="top")
            cores = {"DEVOLVER": (BAD, BAD_BG), "REVISAR": (WARN, WARN_BG), "APROVAR": (OK, OK_BG),
                     "PULADA": (WARN, WARN_BG), "CORRIGIR ATIVIDADES": ("FFFFFF", BAD)}
            if chave in cores:
                fg, bg = cores[chave]
                k.font = Font(name=FONT, size=10, bold=True, color=fg)
                k.fill = fill(bg)
            ws.row_dimensions[r].height = 15 * max(1, -(-len(texto) // 95))
        r += 1


def gerar(saida, casos):
    wb = Workbook()
    aba_como_usar(wb)
    aba_propostas(wb, casos)
    aba_atividades(wb, casos)
    aba_parametros(wb)
    wb.active = 0
    wb.calculation.fullCalcOnLoad = True
    wb.save(saida)


if __name__ == "__main__":
    saida = sys.argv[1] if len(sys.argv) > 1 else "docs/planilha-conferencia-propostas.xlsx"
    casos = json.load(open(sys.argv[2], encoding="utf-8")) if len(sys.argv) > 2 else casos_padrao()
    gerar(saida, casos)
    print("Planilha gerada:", saida)
