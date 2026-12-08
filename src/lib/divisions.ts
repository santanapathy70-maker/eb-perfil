// Divisões, Armas, Tropas, Departamentos, Comandos Regionais e Divisões Especiais/Limitadas do EB Emperor.
import type { CustomDivisionRecord } from "./app-types";
import { getStudioItem, type StudioItem } from "./studio";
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
  colorHex?: string;
  description?: string;
  leaderNick?: string;
  minRank?: string;
  customId?: string;
  rare?: boolean;
  specialItemId?: string;
  glowClass?: string;
  icon?: string;
  limited?: boolean;
  studioItem?: StudioItem;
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

/** 10 Divisões Especiais da Loja de Moedas com insígnias brilhantes e animações. */
export const SPECIAL_SHOP_DIVISIONS: readonly DivisionDef[] = [
  {
    code: "DIV-FANTASMA",
    specialItemId: "div_fantasma",
    name: "Divisão Fantasma",
    short: "Divisão Fantasma",
    group: "Divisões Especiais da Loja",
    colorVar: "--div-fantasma",
    glowClass: "badge-shimmer tag-glow",
    icon: "👻",
    rare: true,
  },
  {
    code: "DIV-CHOQUE",
    specialItemId: "div_choque_neon",
    name: "Tropa de Choque Neon",
    short: "Choque Neon",
    group: "Divisões Especiais da Loja",
    colorVar: "--div-choque",
    glowClass: "badge-shimmer tag-glow",
    icon: "⚡",
    rare: true,
  },
  {
    code: "DIV-IMPERIAL",
    specialItemId: "div_esquadrao_imperial",
    name: "Esquadrão Imperial",
    short: "Esq. Imperial",
    group: "Divisões Especiais da Loja",
    colorVar: "--div-imperial",
    glowClass: "badge-shimmer tag-glow",
    icon: "👑",
    rare: true,
  },
  {
    code: "DIV-GALACTICO",
    specialItemId: "div_comando_galactico",
    name: "Comando Galáctico",
    short: "Cmd Galáctico",
    group: "Divisões Especiais da Loja",
    colorVar: "--div-galactico",
    glowClass: "badge-shimmer tag-glow",
    icon: "🌌",
    rare: true,
  },
  {
    code: "DIV-DOURADO",
    specialItemId: "div_pelotao_dourado",
    name: "Pelotão Dourado",
    short: "Pel. Dourado",
    group: "Divisões Especiais da Loja",
    colorVar: "--div-dourado",
    glowClass: "badge-shimmer tag-glow",
    icon: "✨",
    rare: true,
  },
  {
    code: "DIV-ELITE",
    specialItemId: "div_guarda_elite",
    name: "Guarda de Elite",
    short: "Guarda Elite",
    group: "Divisões Especiais da Loja",
    colorVar: "--div-elite-sp",
    glowClass: "badge-shimmer tag-glow",
    icon: "🛡️",
    rare: true,
  },
  {
    code: "DIV-CIBER",
    specialItemId: "div_cibernetica",
    name: "Divisão Cibernética",
    short: "Div. Cibernética",
    group: "Divisões Especiais da Loja",
    colorVar: "--div-ciber",
    glowClass: "badge-shimmer tag-glow",
    icon: "💠",
    rare: true,
  },
  {
    code: "DIV-ESTELAR",
    specialItemId: "div_forca_estelar",
    name: "Força Estelar",
    short: "Força Estelar",
    group: "Divisões Especiais da Loja",
    colorVar: "--div-estelar",
    glowClass: "badge-shimmer tag-glow",
    icon: "🌠",
    rare: true,
  },
  {
    code: "DIV-VERMELHO",
    specialItemId: "div_comando_vermelho",
    name: "Comando Vermelho",
    short: "Cmd Vermelho",
    group: "Divisões Especiais da Loja",
    colorVar: "--div-vermelho",
    glowClass: "badge-shimmer tag-glow",
    icon: "🔥",
    rare: true,
  },
  {
    code: "DIV-LEGIAO",
    specialItemId: "div_legiao_suprema",
    name: "Legião Suprema",
    short: "Legião Suprema",
    group: "Divisões Especiais da Loja",
    colorVar: "--div-legiao",
    glowClass: "badge-shimmer tag-glow",
    icon: "⚔️",
    rare: true,
  },
];

/** Divisões exclusivas da Loja Limitada. */
export const LIMITED_DIVISIONS: readonly DivisionDef[] = [
  {
    code: "FEF",
    name: "Força Especial Fantasma (FEF)",
    short: "Força Especial Fantasma",
    group: "Divisões Limitadas",
    colorVar: "--div-fantasma",
    glowClass: "badge-shimmer tag-glow",
    icon: "👻",
    rare: true,
    limited: true,
  },
  {
    code: "GRI",
    name: "Guarda Real do Imperador (GRI)",
    short: "Guarda Real do Imperador",
    group: "Divisões Limitadas",
    colorVar: "--div-dourado",
    glowClass: "badge-shimmer tag-glow",
    icon: "👑",
    rare: true,
    limited: true,
  },
];

export const ALL_DIVISIONS: readonly DivisionDef[] = [
  ...DIVISIONS,
  ...SPECIAL_SHOP_DIVISIONS,
  ...LIMITED_DIVISIONS,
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
export const ALL_DIVISION_CODES: string[] = ALL_DIVISIONS.map((d) => d.code);

export const RARE_DIVISION_CODES: string[] = DIVISIONS.filter((d) => d.rare).map((d) => d.code);

let dynamicDivisionRegistry: CustomDivisionRecord[] = [];

export function registerDynamicDivisions(items: CustomDivisionRecord[]): void {
  dynamicDivisionRegistry = [...items].sort((a, b) => a.sortOrder - b.sortOrder);
}

export function getDynamicDivisions(): CustomDivisionRecord[] {
  return dynamicDivisionRegistry;
}

export function getDynamicDivisionDefs(): DivisionDef[] {
  return dynamicDivisionRegistry.map((d) => ({
    code: d.code,
    name: d.name,
    short: d.short || d.name,
    group: d.group || "Divisões do Creator",
    colorVar: "--primary",
    colorHex: d.colorHex,
    description: d.description,
    leaderNick: d.leaderNick,
    minRank: d.minRank,
    customId: d.id,
    rare: Boolean(d.rare),
    limited: Boolean(d.limited),
    glowClass: d.glowClass || "badge-shimmer tag-glow",
    ...(d.icon ? { icon: d.icon } : {}),
  }));
}

export function getAllDynamicDivisionGroups(): { group: string; divisions: DivisionDef[] }[] {
  const groups = DIVISION_GROUPS.map((g) => ({
    group: g.group,
    divisions: [...g.divisions],
  }));
  for (const dyn of getDynamicDivisionDefs()) {
    const existing = groups.find((g) => g.group === dyn.group);
    if (existing) existing.divisions.push(dyn);
    else groups.push({ group: dyn.group, divisions: [dyn] });
  }
  return groups;
}

export function specialDivisionByItemId(itemId: string | null | undefined): DivisionDef | null {
  if (!itemId) return null;
  return (
    SPECIAL_SHOP_DIVISIONS.find((d) => d.specialItemId === itemId || d.code === itemId) ?? null
  );
}

export function divisionInfo(code: string | null | undefined) {
  if (!code) return NO_DIVISION;
  const dyn = dynamicDivisionRegistry.find(
    (d) => d.code.toUpperCase() === code.toUpperCase() || d.id === code,
  );
  if (dyn) {
    return {
      code: dyn.code,
      name: dyn.name,
      short: dyn.short || dyn.name,
      group: dyn.group || "Divisões do Creator",
      colorVar: "--primary",
      colorHex: dyn.colorHex,
      description: dyn.description,
      leaderNick: dyn.leaderNick,
      minRank: dyn.minRank,
      customId: dyn.id,
      glowClass: dyn.glowClass || "badge-shimmer tag-glow",
      ...(dyn.icon ? { icon: dyn.icon } : {}),
      rare: Boolean(dyn.rare),
      limited: Boolean(dyn.limited),
    } satisfies DivisionDef;
  }
  const builtIn = ALL_DIVISIONS.find((d) => d.code === code || d.specialItemId === code);
  if (builtIn) return builtIn;
  const st = getStudioItem(code);
  if (st && st.kind === "division") {
    return {
      code: st.rewardValue || st.id,
      name: st.name,
      short: st.shortText || st.name,
      group: "Estúdio de Criação",
      colorVar: "--primary",
      glowClass: "studio-badge-anim",
      rare: true,
      limited: st.destination === "limited_shop",
      studioItem: st,
    } satisfies DivisionDef;
  }
  return {
    code,
    short: code,
    name: code,
    colorVar: "--muted-foreground",
  };
}

export function divisionLabel(code: string | null | undefined) {
  return divisionInfo(code).name;
}
