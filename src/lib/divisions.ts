// Divisões, Armas, Tropas, Departamentos e Comandos Regionais do Exército Brasileiro / EB Emperor.
const ARMA = "--division-arma";
const SERVICO = "--division-servico";
const TERRENO = "--division-terreno";
const MOVEL = "--division-movel";
const TECH = "--division-tech";
const GUARDA = "--division-guarda";
const ELITE = "--division-elite";

export type DivisionDef = {
  code: string;
  name: string;
  short: string;
  group: string;
  colorVar: string;
  rare?: boolean;
};

export const DIVISIONS: readonly DivisionDef[] = [
  // Armas Base
  {
    code: "INF",
    name: "Infantaria (Leve, Blindada, Motorizada, Mecanizada)",
    short: "Infantaria",
    group: "Armas Base",
    colorVar: ARMA,
  },
  {
    code: "CAV",
    name: "Cavalaria (Blindada, Mecanizada, de Guarda)",
    short: "Cavalaria",
    group: "Armas Base",
    colorVar: ARMA,
  },
  {
    code: "ART",
    name: "Artilharia (Campanha, Antiaérea, Mísseis/Foguetes)",
    short: "Artilharia",
    group: "Armas Base",
    colorVar: ARMA,
  },
  {
    code: "ENG",
    name: "Engenharia (Combate, Construção)",
    short: "Engenharia",
    group: "Armas Base",
    colorVar: ARMA,
  },
  {
    code: "COM",
    name: "Comunicações e Guerra Eletrônica (Com / CIGE)",
    short: "Comunicações",
    group: "Armas Base",
    colorVar: TECH,
  },
  // Tropas de Elite e Operações Especiais
  {
    code: "COPESP",
    name: "Comando de Operações Especiais (COpEsp)",
    short: "COpEsp",
    group: "Tropas de Elite e Operações Especiais",
    colorVar: ELITE,
    rare: true,
  },
  {
    code: "BAC",
    name: "Comandos (BAC)",
    short: "Comandos (BAC)",
    group: "Tropas de Elite e Operações Especiais",
    colorVar: ELITE,
    rare: true,
  },
  {
    code: "FE",
    name: "Forças Especiais (FE)",
    short: "Forças Especiais",
    group: "Tropas de Elite e Operações Especiais",
    colorVar: ELITE,
    rare: true,
  },
  {
    code: "PQD",
    name: "Brigada de Infantaria Paraquedista (Bda Inf Pqdt / PREC)",
    short: "Paraquedista",
    group: "Tropas de Elite e Operações Especiais",
    colorVar: MOVEL,
    rare: true,
  },
  {
    code: "CIGS",
    name: "Guerra na Selva (CIGS)",
    short: "Selva (CIGS)",
    group: "Tropas de Elite e Operações Especiais",
    colorVar: TERRENO,
    rare: true,
  },
  {
    code: "CAAT",
    name: "Operações na Caatinga (CIOpC)",
    short: "Caatinga",
    group: "Tropas de Elite e Operações Especiais",
    colorVar: TERRENO,
  },
  {
    code: "PANT",
    name: "Operações no Pantanal (17º B Fron)",
    short: "Pantanal",
    group: "Tropas de Elite e Operações Especiais",
    colorVar: TERRENO,
  },
  {
    code: "MONT",
    name: "Operações em Montanha (11º BI Mth)",
    short: "Montanha",
    group: "Tropas de Elite e Operações Especiais",
    colorVar: TERRENO,
  },
  {
    code: "FAR",
    name: "Força de Ação Rápida (FAR)",
    short: "FAR",
    group: "Tropas de Elite e Operações Especiais",
    colorVar: MOVEL,
    rare: true,
  },
  // Polícia e Guarda
  {
    code: "PE",
    name: "Polícia do Exército (PE)",
    short: "PE",
    group: "Polícia e Guarda",
    colorVar: GUARDA,
  },
  {
    code: "BGP",
    name: "Batalhão da Guarda Presidencial (BGP)",
    short: "BGP",
    group: "Polícia e Guarda",
    colorVar: GUARDA,
  },
  {
    code: "RCG",
    name: "Dragões da Independência (1º RCG)",
    short: "Dragões (1º RCG)",
    group: "Polícia e Guarda",
    colorVar: GUARDA,
  },
  {
    code: "BPEB",
    name: "Batalhão de Polícia do Exército de Brasília (BPEB)",
    short: "BPEB",
    group: "Polícia e Guarda",
    colorVar: GUARDA,
  },
  // Aviação, Quadros e Apoio
  {
    code: "AVEX",
    name: "Aviação do Exército (AvEx)",
    short: "AvEx",
    group: "Aviação, Quadros e Apoio",
    colorVar: MOVEL,
    rare: true,
  },
  {
    code: "INT",
    name: "Intendência (Int)",
    short: "Intendência",
    group: "Aviação, Quadros e Apoio",
    colorVar: SERVICO,
  },
  {
    code: "MB",
    name: "Material Bélico (Mat Bel)",
    short: "Mat Bel",
    group: "Aviação, Quadros e Apoio",
    colorVar: SERVICO,
  },
  {
    code: "SAU",
    name: "Saúde (Médicos, Enfermagem, Resgate Tático)",
    short: "Saúde",
    group: "Aviação, Quadros e Apoio",
    colorVar: SERVICO,
  },
  {
    code: "QEM",
    name: "Quadro de Engenheiros Militares (QEM)",
    short: "QEM",
    group: "Aviação, Quadros e Apoio",
    colorVar: SERVICO,
  },
  {
    code: "QAO",
    name: "Quadro Auxiliar de Oficiais (QAO)",
    short: "QAO",
    group: "Aviação, Quadros e Apoio",
    colorVar: SERVICO,
  },
  {
    code: "QCO",
    name: "Quadro Complementar de Oficiais (QCO)",
    short: "QCO",
    group: "Aviação, Quadros e Apoio",
    colorVar: SERVICO,
  },
  {
    code: "SAREX",
    name: "Capelania (SAREx)",
    short: "SAREx",
    group: "Aviação, Quadros e Apoio",
    colorVar: SERVICO,
  },
  // Departamentos e Ensino
  {
    code: "DECEX",
    name: "DECEx (Academia Militar / Escola de Formação e Instrutores)",
    short: "DECEx",
    group: "Departamentos e Ensino",
    colorVar: TECH,
  },
  {
    code: "EME",
    name: "Estado-Maior do Exército (EME)",
    short: "EME",
    group: "Departamentos e Ensino",
    colorVar: ELITE,
    rare: true,
  },
  {
    code: "DGP",
    name: "Departamento-Geral do Pessoal (DGP)",
    short: "DGP",
    group: "Departamentos e Ensino",
    colorVar: TECH,
  },
  {
    code: "CIE",
    name: "Centro de Inteligência do Exército (CIE)",
    short: "CIE",
    group: "Departamentos e Ensino",
    colorVar: TECH,
    rare: true,
  },
  {
    code: "CCOMSEX",
    name: "Comunicação Social (CCOMSEx)",
    short: "CCOMSEx",
    group: "Departamentos e Ensino",
    colorVar: TECH,
  },
  {
    code: "DCT",
    name: "Ciência e Tecnologia (DCT)",
    short: "DCT",
    group: "Departamentos e Ensino",
    colorVar: TECH,
  },
  {
    code: "JM",
    name: "Justiça Militar / Corregedoria",
    short: "Justiça Militar",
    group: "Departamentos e Ensino",
    colorVar: GUARDA,
  },
  // Comandos Militares Regionais
  {
    code: "CMA",
    name: "Comando Militar da Amazônia (CMA)",
    short: "CMA",
    group: "Comandos Militares Regionais",
    colorVar: TERRENO,
  },
  {
    code: "CMN",
    name: "Comando Militar do Norte (CMN)",
    short: "CMN",
    group: "Comandos Militares Regionais",
    colorVar: TERRENO,
  },
  {
    code: "CMNE",
    name: "Comando Militar do Nordeste (CMNE)",
    short: "CMNE",
    group: "Comandos Militares Regionais",
    colorVar: TERRENO,
  },
  {
    code: "CMO",
    name: "Comando Militar do Oeste (CMO)",
    short: "CMO",
    group: "Comandos Militares Regionais",
    colorVar: TERRENO,
  },
  {
    code: "CMP",
    name: "Comando Militar do Planalto (CMP)",
    short: "CMP",
    group: "Comandos Militares Regionais",
    colorVar: GUARDA,
  },
  {
    code: "CML",
    name: "Comando Militar do Leste (CML)",
    short: "CML",
    group: "Comandos Militares Regionais",
    colorVar: ARMA,
  },
  {
    code: "CMSE",
    name: "Comando Militar do Sudeste (CMSE)",
    short: "CMSE",
    group: "Comandos Militares Regionais",
    colorVar: ARMA,
  },
  {
    code: "CMS",
    name: "Comando Militar do Sul (CMS)",
    short: "CMS",
    group: "Comandos Militares Regionais",
    colorVar: ARMA,
  },
];

export const DIVISION_GROUPS: { group: string; divisions: DivisionDef[] }[] = [];
for (const div of DIVISIONS) {
  const last = DIVISION_GROUPS[DIVISION_GROUPS.length - 1];
  if (last && last.group === div.group) last.divisions.push(div);
  else DIVISION_GROUPS.push({ group: div.group, divisions: [div] });
}

export const NO_DIVISION = {
  code: null,
  short: "Sem divisão",
  name: "Sem divisão",
  colorVar: "--muted-foreground",
} as const;

export const DIVISION_CODES: string[] = DIVISIONS.map((d) => d.code);

export const RARE_DIVISION_CODES: string[] = DIVISIONS.filter((d) => d.rare).map((d) => d.code);

export function divisionInfo(code: string | null | undefined) {
  if (!code) return NO_DIVISION;
  return (
    DIVISIONS.find((d) => d.code === code) ?? {
      code,
      short: code,
      name: code,
      colorVar: "--muted-foreground",
    }
  );
}

export function divisionLabel(code: string | null | undefined) {
  return divisionInfo(code).name;
}
