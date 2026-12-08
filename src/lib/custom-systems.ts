import type {
  CustomSystemDefinition,
  CustomSystemIconName,
  CustomSystemLevel,
  CustomSystemMission,
  PlayerSystemProgress,
} from "./app-types";

export type CustomSystemBlueprint = Omit<
  CustomSystemDefinition,
  "id" | "createdById" | "createdByNick" | "createdAt" | "updatedAt"
>;

type SystemPreset = {
  themeKey: string;
  keywords: string[];
  title: string;
  shortTitle: string;
  description: string;
  iconName: CustomSystemIconName;
  accentHex: string;
  counterLabel: string;
  counterUnit: string;
  actionLabel: string;
  secondaryActionLabel: string;
  badgeName: string;
  badgeAwardAtCount: number;
  levels: CustomSystemLevel[];
  missions: CustomSystemMission[];
  rules: string[];
};

const SYSTEM_PRESETS: readonly SystemPreset[] = [
  {
    themeKey: "paraquedista",
    keywords: [
      "paraquedista",
      "paraquedistas",
      "pqdt",
      "salto",
      "saltos",
      "paraquedas",
      "aeroterrestre",
      "brigada paraquedista",
    ],
    title: "Brigada Paraquedista (Pqdt)",
    shortTitle: "Paraquedistas",
    description:
      "Sistema oficial aeroterrestre do EB Emperor: registre saltos operacionais, conclua dobragens de velame, avance nos níveis Pqdt e conquiste o Brevê Paraquedista.",
    iconName: "wind",
    accentHex: "#f97316",
    counterLabel: "Saltos Registrados",
    counterUnit: "saltos",
    actionLabel: "+ Registrar Salto Operacional",
    secondaryActionLabel: "Treinar Dobragem de Velame",
    badgeName: "Brevê Paraquedista (Pqdt)",
    badgeAwardAtCount: 3,
    levels: [
      {
        level: 1,
        title: "Recruta Aeroterrestre",
        minCount: 0,
        perk: "Acesso à Área de Dobragem e Instruções Pqdt",
      },
      {
        level: 2,
        title: "Paraquedista Básico",
        minCount: 3,
        perk: "Desbloqueia o Brevê Paraquedista oficial no perfil",
      },
      {
        level: 3,
        title: "Salto Livre Tático",
        minCount: 8,
        perk: "Reconhecimento em operações aéreas de grande altitude",
      },
      {
        level: 4,
        title: "Mestre de Salto / Precursor",
        minCount: 15,
        perk: "Autoridade máxima em lançamentos aeroterrestres",
      },
    ],
    missions: [
      {
        id: "sys_pqdt_1",
        title: "Executar o 1º Salto de Aeronave",
        targetCount: 1,
        rewardLabel: "Nível Aeroterrestre Ativo",
      },
      {
        id: "sys_pqdt_2",
        title: "Completar 3 Saltos Operacionais",
        targetCount: 3,
        rewardLabel: "Desbloqueia Brevê Pqdt no Perfil",
      },
      {
        id: "sys_pqdt_3",
        title: "Atingir 8 Saltos em Zona de Aterragem",
        targetCount: 8,
        rewardLabel: "Patente Tática Salto Livre",
      },
    ],
    rules: [
      "Todo militar deve revisar a dobragem do velame antes de confirmar o salto operacional.",
      "Ao atingir 3 saltos registrados, o Brevê Paraquedista (Pqdt) é gravado automaticamente nas medalhas do perfil.",
      "Mestres de Salto (15+ saltos) coordenam embarques em instruções conjuntas com o Alto Comando.",
    ],
  },
  {
    themeKey: "selva",
    keywords: ["selva", "cigs", "guerra na selva", "amazonia", "onca", "sobrevivencia", "mata"],
    title: "Guerra na Selva (CIGS)",
    shortTitle: "Selva CIGS",
    description:
      "Centro de Instrução de Guerra na Selva: registre patrulhas amazônicas, navegação com bússola, sobrevivência em mata fechada e conquiste o Brevê da Onça.",
    iconName: "compass",
    accentHex: "#22c55e",
    counterLabel: "Patrulhas na Selva",
    counterUnit: "patrulhas",
    actionLabel: "+ Registrar Patrulha na Selva",
    secondaryActionLabel: "Checklist de Bússola & Terreno",
    badgeName: "Brevê Onça CIGS",
    badgeAwardAtCount: 3,
    levels: [
      {
        level: 1,
        title: "Estagiário de Selva",
        minCount: 0,
        perk: "Doutrina básica de sobrevivência",
      },
      {
        level: 2,
        title: "Guerreiro de Selva",
        minCount: 3,
        perk: "Desbloqueia o Brevê Onça CIGS no perfil",
      },
      {
        level: 3,
        title: "Guia Florestal",
        minCount: 8,
        perk: "Liderança em patrulhas de longo curso",
      },
      {
        level: 4,
        title: "Instrutor CIGS",
        minCount: 15,
        perk: "Honraria máxima da Amazônia Militar",
      },
    ],
    missions: [
      {
        id: "sys_selva_1",
        title: "Concluir 1ª Patrulha de Reconhecimento",
        targetCount: 1,
        rewardLabel: "Registro CIGS Ativado",
      },
      {
        id: "sys_selva_2",
        title: "Acumular 3 Patrulhas na Mata",
        targetCount: 3,
        rewardLabel: "Desbloqueia Brevê Onça CIGS",
      },
      {
        id: "sys_selva_3",
        title: "Completar 8 Missões de Sobrevivência",
        targetCount: 8,
        rewardLabel: "Título Guia Florestal",
      },
    ],
    rules: [
      "Mantenha disciplina de silêncio e camuflagem durante todas as missões em ambiente de selva.",
      "Com 3 patrulhas registradas, o Brevê Onça CIGS passa a constar permanentemente nas suas condecorações.",
      "Guias Florestais orientam recrutas em travessias e navegação noturna.",
    ],
  },
  {
    themeKey: "comandos",
    keywords: [
      "comandos",
      "forcas especiais",
      "forca especial",
      "fe",
      "caveira",
      "caverna",
      "black ops",
      "cqb",
    ],
    title: "Operações Especiais & Comandos",
    shortTitle: "Comandos",
    description:
      "Núcleo tático de Operações Especiais: registre incursões de alto risco, simulações CQB e alcance o Brevê Comandos.",
    iconName: "swords",
    accentHex: "#ef4444",
    counterLabel: "Incursões Táticas",
    counterUnit: "incursões",
    actionLabel: "+ Registrar Incursão Comandos",
    secondaryActionLabel: "Simulação CQB Noturna",
    badgeName: "Brevê Comandos EB",
    badgeAwardAtCount: 3,
    levels: [
      { level: 1, title: "Candidato Operacional", minCount: 0, perk: "Treinamento tático inicial" },
      {
        level: 2,
        title: "Operador Comandos",
        minCount: 3,
        perk: "Desbloqueia o Brevê Comandos EB",
      },
      {
        level: 3,
        title: "Forças Especiais",
        minCount: 8,
        perk: "Acesso a missões de alta complexidade",
      },
      {
        level: 4,
        title: "Líder de Destacamento",
        minCount: 15,
        perk: "Comando de esquadrão especial",
      },
    ],
    missions: [
      {
        id: "sys_cmd_1",
        title: "Executar 1ª Incursão Tática",
        targetCount: 1,
        rewardLabel: "Selo Operacional",
      },
      {
        id: "sys_cmd_2",
        title: "Completar 3 Incursões Comandos",
        targetCount: 3,
        rewardLabel: "Desbloqueia Brevê Comandos EB",
      },
      {
        id: "sys_cmd_3",
        title: "Concluir 8 Missões Especiais",
        targetCount: 8,
        rewardLabel: "Nível Forças Especiais",
      },
    ],
    rules: [
      "Sigilo, precisão e trabalho em esquadra são obrigatórios em qualquer incursão Comandos.",
      "Ao atingir 3 incursões, o Brevê Comandos EB é liberado automaticamente no seu perfil.",
      "Operadores seniores auxiliam na avaliação prática de novos candidatos.",
    ],
  },
  {
    themeKey: "blindados",
    keywords: [
      "blindado",
      "blindados",
      "cavalaria",
      "tanque",
      "viatura",
      "guarani",
      "leopard",
      "artilharia",
      "mecanizada",
    ],
    title: "Força Blindada & Cavalaria",
    shortTitle: "Blindados",
    description:
      "Controle de comboios, viaturas blindadas e manobras mecanizadas: registre manobras de campo e conquiste a Insígnia Blindado EB.",
    iconName: "truck",
    accentHex: "#eab308",
    counterLabel: "Manobras Blindadas",
    counterUnit: "manobras",
    actionLabel: "+ Registrar Manobra Blindada",
    secondaryActionLabel: "Inspeção de Viatura",
    badgeName: "Insígnia Blindado EB",
    badgeAwardAtCount: 3,
    levels: [
      { level: 1, title: "Motorista Tático", minCount: 0, perk: "Checklist básico de viaturas" },
      {
        level: 2,
        title: "Atirador de Viatura",
        minCount: 3,
        perk: "Desbloqueia Insígnia Blindado EB",
      },
      {
        level: 3,
        title: "Comandante de Carro",
        minCount: 8,
        perk: "Liderança de pelotão mecanizado",
      },
      {
        level: 4,
        title: "Mestre de Cavalaria",
        minCount: 15,
        perk: "Coordenação de comboios completos",
      },
    ],
    missions: [
      {
        id: "sys_bld_1",
        title: "Executar 1ª Manobra em Comboio",
        targetCount: 1,
        rewardLabel: "Habilitação Tática",
      },
      {
        id: "sys_bld_2",
        title: "Registrar 3 Manobras Blindadas",
        targetCount: 3,
        rewardLabel: "Desbloqueia Insígnia Blindado",
      },
      {
        id: "sys_bld_3",
        title: "Cumprir 8 Missões Mecanizadas",
        targetCount: 8,
        rewardLabel: "Título Comandante de Carro",
      },
    ],
    rules: [
      "Inspecione blindagem e comunicações de rádio antes de cada deslocamento em comboio.",
      "Três manobras concluídas desbloqueiam a Insígnia Blindado EB no perfil militar.",
      "Formações blindadas respeitam distância tática e cobertura de flancos.",
    ],
  },
  {
    themeKey: "aviacao",
    keywords: [
      "aviacao",
      "aeronave",
      "helicoptero",
      "heli",
      "piloto",
      "voo",
      "aereo",
      "cavalaria aerea",
    ],
    title: "Aviação do Exército",
    shortTitle: "Aviação",
    description:
      "Registro de horas de voo, missões aeromóveis e apoio aéreo tático: evolua de Cadete Aviador a Comandante de Esquadrão.",
    iconName: "plane",
    accentHex: "#38bdf8",
    counterLabel: "Horas de Voo",
    counterUnit: "horas",
    actionLabel: "+ Registrar Hora de Voo",
    secondaryActionLabel: "Checklist Pré-Voo",
    badgeName: "Brevê Aviador Militar",
    badgeAwardAtCount: 3,
    levels: [
      {
        level: 1,
        title: "Cadete de Voo",
        minCount: 0,
        perk: "Acesso ao hangar e briefings aéreos",
      },
      {
        level: 2,
        title: "Piloto Operacional",
        minCount: 3,
        perk: "Desbloqueia Brevê Aviador Militar",
      },
      {
        level: 3,
        title: "Líder de Esquadrilha",
        minCount: 8,
        perk: "Coordenação de transporte aéreo",
      },
      {
        level: 4,
        title: "Comandante de Aviação",
        minCount: 15,
        perk: "Autoridade máxima no espaço aéreo",
      },
    ],
    missions: [
      {
        id: "sys_av_1",
        title: "Completar 1ª Hora de Voo Tático",
        targetCount: 1,
        rewardLabel: "Diário de Bordo Ativo",
      },
      {
        id: "sys_av_2",
        title: "Somar 3 Horas de Missão Aérea",
        targetCount: 3,
        rewardLabel: "Desbloqueia Brevê Aviador",
      },
      {
        id: "sys_av_3",
        title: "Acumular 8 Horas de Voo",
        targetCount: 8,
        rewardLabel: "Título Líder de Esquadrilha",
      },
    ],
    rules: [
      "Todo voo exige checklist pré-decolagem e plano de rota alinhado com o comando.",
      "Ao atingir 3 horas de voo registradas, o Brevê Aviador Militar é gravado no perfil.",
      "Priorize o transporte seguro de tropas e apoio em zonas de operação.",
    ],
  },
  {
    themeKey: "policia",
    keywords: [
      "policia",
      "pe",
      "policia do exercito",
      "escolta",
      "guarda",
      "sentinela",
      "disciplina",
      "blitz",
    ],
    title: "Polícia do Exército (PE)",
    shortTitle: "Polícia PE",
    description:
      "Sistema disciplinar e de segurança interna do quartel: registre rondas, escoltas de comboio e conquiste o Braçal da PE.",
    iconName: "shield",
    accentHex: "#a855f7",
    counterLabel: "Rondas & Escoltas",
    counterUnit: "rondas",
    actionLabel: "+ Registrar Ronda / Escolta",
    secondaryActionLabel: "Vistoria de Sentinela",
    badgeName: "Braçal Polícia do Exército",
    badgeAwardAtCount: 3,
    levels: [
      { level: 1, title: "Sentinela Auxiliar", minCount: 0, perk: "Acesso ao protocolo de guarda" },
      { level: 2, title: "Agente PE", minCount: 3, perk: "Desbloqueia Braçal Polícia do Exército" },
      {
        level: 3,
        title: "Inspetor de Escolta",
        minCount: 8,
        perk: "Supervisão de perímetro e disciplina",
      },
      { level: 4, title: "Comandante PE", minCount: 15, perk: "Autoridade máxima de policiamento" },
    ],
    missions: [
      {
        id: "sys_pe_1",
        title: "Realizar 1ª Ronda no Quartel",
        targetCount: 1,
        rewardLabel: "Livro de Ocorrências Ativo",
      },
      {
        id: "sys_pe_2",
        title: "Concluir 3 Rondas ou Escoltas",
        targetCount: 3,
        rewardLabel: "Desbloqueia Braçal PE",
      },
      {
        id: "sys_pe_3",
        title: "Completar 8 Operações de Guarda",
        targetCount: 8,
        rewardLabel: "Nível Inspetor de Escolta",
      },
    ],
    rules: [
      "Mantenha postura exemplar: a Polícia do Exército zela pela ordem e regulamento interno.",
      "Ao somar 3 rondas ou escoltas, o Braçal Polícia do Exército é concedido automaticamente.",
      "Ocorrências disciplinares graves devem ser reportadas diretamente ao Alto Comando.",
    ],
  },
  {
    themeKey: "cursos",
    keywords: [
      "curso",
      "cursos",
      "esao",
      "aman",
      "academia",
      "formacao",
      "instrucao",
      "especializacao",
      "aula",
    ],
    title: "Academia de Cursos & Formação",
    shortTitle: "Cursos EB",
    description:
      "Formação doutrinária e aperfeiçoamento militar: conclua módulos teóricos e práticos e garanta o Diploma Academia EB.",
    iconName: "book_open",
    accentHex: "#06b6d4",
    counterLabel: "Módulos Concluídos",
    counterUnit: "módulos",
    actionLabel: "+ Concluir Módulo de Curso",
    secondaryActionLabel: "Revisão Doutrinária",
    badgeName: "Diploma Academia EB",
    badgeAwardAtCount: 3,
    levels: [
      { level: 1, title: "Aluno Matriculado", minCount: 0, perk: "Acesso à grade de instrução" },
      { level: 2, title: "Graduado Básico", minCount: 3, perk: "Desbloqueia Diploma Academia EB" },
      {
        level: 3,
        title: "Especialista ESAO",
        minCount: 8,
        perk: "Qualificação avançada de estado-maior",
      },
      {
        level: 4,
        title: "Instrutor-Chefe",
        minCount: 15,
        perk: "Aptidão para ministrar novos cursos",
      },
    ],
    missions: [
      {
        id: "sys_cur_1",
        title: "Finalizar 1º Módulo de Formação",
        targetCount: 1,
        rewardLabel: "Histórico Escolar Iniciado",
      },
      {
        id: "sys_cur_2",
        title: "Concluir 3 Módulos Técnicos",
        targetCount: 3,
        rewardLabel: "Desbloqueia Diploma Academia EB",
      },
      {
        id: "sys_cur_3",
        title: "Atingir 8 Módulos Completos",
        targetCount: 8,
        rewardLabel: "Título Especialista ESAO",
      },
    ],
    rules: [
      "Cada módulo representa participação em instrução, leitura do regulamento e prática tática.",
      "Ao concluir 3 módulos, o Diploma Academia EB é registrado na sua ficha militar.",
      "Instrutores-Chefes apoiam a formação contínua das praças e novos oficiais.",
    ],
  },
  {
    themeKey: "patrulha",
    keywords: [
      "patrulha",
      "reconhecimento",
      "sniper",
      "atirador",
      "tiro",
      "estandarte",
      "fronteira",
    ],
    title: "Patrulha & Reconhecimento",
    shortTitle: "Patrulha",
    description:
      "Vigilância de fronteira, reconhecimento de terreno e precisão tática: registre patrulhas concluídas e ganhe o Brevê Reconhecimento.",
    iconName: "crosshair",
    accentHex: "#10b981",
    counterLabel: "Patrulhas Realizadas",
    counterUnit: "patrulhas",
    actionLabel: "+ Registrar Patrulha Concluída",
    secondaryActionLabel: "Relatório de Terreno",
    badgeName: "Brevê Reconhecimento",
    badgeAwardAtCount: 3,
    levels: [
      { level: 1, title: "Observador Tático", minCount: 0, perk: "Protocolo básico de observação" },
      {
        level: 2,
        title: "Batedor de Patrulha",
        minCount: 3,
        perk: "Desbloqueia Brevê Reconhecimento",
      },
      { level: 3, title: "Atirador Designado", minCount: 8, perk: "Apoio avançado em perímetros" },
      {
        level: 4,
        title: "Chefe de Reconhecimento",
        minCount: 15,
        perk: "Liderança de equipes avançadas",
      },
    ],
    missions: [
      {
        id: "sys_pat_1",
        title: "Registrar 1ª Patrulha de Terreno",
        targetCount: 1,
        rewardLabel: "Caderno de Campo Ativo",
      },
      {
        id: "sys_pat_2",
        title: "Completar 3 Patrulhas Táticas",
        targetCount: 3,
        rewardLabel: "Desbloqueia Brevê Reconhecimento",
      },
      {
        id: "sys_pat_3",
        title: "Atingir 8 Operações de Vigilância",
        targetCount: 8,
        rewardLabel: "Nível Atirador Designado",
      },
    ],
    rules: [
      "Comunique coordenadas e movimentações suspeitas com clareza ao posto de comando.",
      "Com 3 patrulhas validadas, você recebe o Brevê Reconhecimento no seu perfil.",
      "Equipes de reconhecimento atuam em duplas ou esquadras sincronizadas.",
    ],
  },
  {
    themeKey: "esportes",
    keywords: [
      "esporte",
      "esportes",
      "atletismo",
      "futebol",
      "natacao",
      "corrida",
      "olimpiada",
      "olimpiadas",
      "torneio",
    ],
    title: "Esportes & Competições EB",
    shortTitle: "Esportes",
    description:
      "Preparação física, torneios entre divisões e modalidades desportivas do quartel: some provas disputadas e conquiste a Medalha Atleta Emperor.",
    iconName: "trophy",
    accentHex: "#f59e0b",
    counterLabel: "Provas Disputadas",
    counterUnit: "provas",
    actionLabel: "+ Registrar Prova Esportiva",
    secondaryActionLabel: "Treino de Condicionamento",
    badgeName: "Medalha Atleta Emperor",
    badgeAwardAtCount: 3,
    levels: [
      { level: 1, title: "Competidor", minCount: 0, perk: "Inscrição em torneios internos" },
      {
        level: 2,
        title: "Atleta Militar",
        minCount: 3,
        perk: "Desbloqueia Medalha Atleta Emperor",
      },
      {
        level: 3,
        title: "Capitão de Equipe",
        minCount: 8,
        perk: "Liderança em olimpíadas de divisões",
      },
      { level: 4, title: "Campeão Supremo", minCount: 15, perk: "Hall de honra esportivo do EB" },
    ],
    missions: [
      {
        id: "sys_esp_1",
        title: "Participar da 1ª Prova Desportiva",
        targetCount: 1,
        rewardLabel: "Ficha Atlética Criada",
      },
      {
        id: "sys_esp_2",
        title: "Completar 3 Provas Esportivas",
        targetCount: 3,
        rewardLabel: "Desbloqueia Medalha Atleta",
      },
      {
        id: "sys_esp_3",
        title: "Alcançar 8 Competições",
        targetCount: 8,
        rewardLabel: "Título Capitão de Equipe",
      },
    ],
    rules: [
      "Respeito ao adversário, espírito de equipe e superação física em todas as provas.",
      "Três provas concluídas garantem a Medalha Atleta Emperor nas suas condecorações.",
      "Os pontos contam para o prestígio da sua divisão nas olimpíadas internas.",
    ],
  },
  {
    themeKey: "fluvial",
    keywords: ["anfibio", "marinha", "fuzileiro", "fluvial", "barco", "lancha", "rio"],
    title: "Operações Fluviais & Anfíbias",
    shortTitle: "Fluvial",
    description:
      "Desembarques ribeirinhos, patrulha fluvial e operações anfíbias: acumule travessias e conquiste o Brevê Combatente Anfíbio.",
    iconName: "anchor",
    accentHex: "#0ea5e9",
    counterLabel: "Travessias Fluviais",
    counterUnit: "travessias",
    actionLabel: "+ Registrar Travessia Anfíbia",
    secondaryActionLabel: "Checklist de Embarcação",
    badgeName: "Brevê Combatente Anfíbio",
    badgeAwardAtCount: 3,
    levels: [
      { level: 1, title: "Marinheiro Tático", minCount: 0, perk: "Acesso ao pelotão ribeirinho" },
      {
        level: 2,
        title: "Combatente Anfíbio",
        minCount: 3,
        perk: "Desbloqueia Brevê Combatente Anfíbio",
      },
      {
        level: 3,
        title: "Timoneiro de Assalto",
        minCount: 8,
        perk: "Condução de lanchas de desembarque",
      },
      { level: 4, title: "Comandante Fluvial", minCount: 15, perk: "Direção de forças anfíbias" },
    ],
    missions: [
      {
        id: "sys_flv_1",
        title: "Executar 1ª Travessia Tática",
        targetCount: 1,
        rewardLabel: "Registro Fluvial Ativo",
      },
      {
        id: "sys_flv_2",
        title: "Completar 3 Travessias Anfíbias",
        targetCount: 3,
        rewardLabel: "Desbloqueia Brevê Anfíbio",
      },
      {
        id: "sys_flv_3",
        title: "Atingir 8 Desembarques Ribeirinhos",
        targetCount: 8,
        rewardLabel: "Título Timoneiro de Assalto",
      },
    ],
    rules: [
      "Verifique coletes, ancoragem e comunicações antes de iniciar qualquer travessia.",
      "Ao somar 3 travessias, o Brevê Combatente Anfíbio é liberado no perfil.",
      "Operações fluviais seguem coordenação conjunta com patrulhas terrestres.",
    ],
  },
];

function stripAccentsLower(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

export function slugifySystemTitle(raw: string): string {
  const base = stripAccentsLower(raw)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 36);
  return base || "sistema-tatico";
}

function extractCustomTitle(prompt: string): string {
  const cleaned = prompt
    .trim()
    .replace(
      /^(eu\s+)?(quero|queria|gostaria\s+de|criar|crie|fazer|fa[çc]a|montar|monte|adicionar|adicione)\s+(uma?\s+)?(nova\s+)?(aba|sistema|op[çc][aã]o|m[óo]dulo|painel)(\s+de|\s+para|\s+sobre)?\s*/i,
      "",
    )
    .replace(/[.!?]+$/g, "")
    .trim();
  if (!cleaned) return "Sistema Tático EB";
  const titled = cleaned
    .split(/\s+/)
    .slice(0, 5)
    .map((w) => (w.length <= 2 ? w.toLowerCase() : w[0]!.toUpperCase() + w.slice(1)))
    .join(" ");
  return titled.slice(0, 40);
}

/**
 * Motor determinístico 100% interno em TypeScript (0 ms / zero API externa / zero 503):
 * interpreta descrições em português ("quero um sistema de paraquedistas", "selva cigs", etc.)
 * e monta toda a estrutura real e funcional da nova aba/sistema do aplicativo.
 */
export function parseCustomSystemPrompt(rawPrompt: string): CustomSystemBlueprint {
  const prompt = rawPrompt.trim();
  const norm = stripAccentsLower(prompt);
  const words = norm.split(/[^a-z0-9]+/).filter(Boolean);

  const matched = SYSTEM_PRESETS.find((preset) =>
    preset.keywords.some((kw) => {
      if (kw.includes(" ")) return norm.includes(kw);
      return words.includes(kw) || norm.includes(kw);
    }),
  );

  if (matched) {
    return {
      slug: slugifySystemTitle(matched.shortTitle),
      title: matched.title,
      shortTitle: matched.shortTitle,
      themeKey: matched.themeKey,
      description: matched.description,
      sourcePrompt: prompt || matched.title,
      iconName: matched.iconName,
      accentHex: matched.accentHex,
      counterLabel: matched.counterLabel,
      counterUnit: matched.counterUnit,
      actionLabel: matched.actionLabel,
      secondaryActionLabel: matched.secondaryActionLabel,
      badgeName: matched.badgeName,
      badgeAwardAtCount: matched.badgeAwardAtCount,
      levels: matched.levels.map((l) => ({ ...l })),
      missions: matched.missions.map((m) => ({ ...m })),
      rules: [...matched.rules],
    };
  }

  const customTitle = extractCustomTitle(prompt);
  const shortTitle = customTitle.split(/\s+/).slice(0, 2).join(" ").slice(0, 16) || "Sistema EB";
  const slug = slugifySystemTitle(customTitle);

  return {
    slug,
    title: customTitle,
    shortTitle,
    themeKey: "personalizado",
    description: prompt
      ? `Módulo interativo "${customTitle}" criado no Construtor do EB Perfil: "${prompt.slice(0, 160)}".`
      : `Módulo operacional "${customTitle}" com registro de atividades, níveis progressivos e condecoração exclusiva.`,
    sourcePrompt: prompt || customTitle,
    iconName: "flag",
    accentHex: "#eab308",
    counterLabel: "Atividades Registradas",
    counterUnit: "registros",
    actionLabel: `+ Registrar Atividade (${shortTitle})`,
    secondaryActionLabel: "Checklist Operacional",
    badgeName: `Insígnia ${shortTitle}`,
    badgeAwardAtCount: 3,
    levels: [
      {
        level: 1,
        title: `Iniciante ${shortTitle}`,
        minCount: 0,
        perk: "Acesso às missões iniciais",
      },
      {
        level: 2,
        title: `Operador ${shortTitle}`,
        minCount: 3,
        perk: `Desbloqueia a Insígnia ${shortTitle} no perfil`,
      },
      {
        level: 3,
        title: `Especialista ${shortTitle}`,
        minCount: 8,
        perk: "Reconhecimento avançado no setor",
      },
      {
        level: 4,
        title: `Comandante ${shortTitle}`,
        minCount: 15,
        perk: "Referência máxima do módulo no quartel",
      },
    ],
    missions: [
      {
        id: `sys_${slug}_1`,
        title: `Completar 1º Registro em ${shortTitle}`,
        targetCount: 1,
        rewardLabel: "Progresso Iniciado",
      },
      {
        id: `sys_${slug}_2`,
        title: `Atingir 3 Registros para Condecoração`,
        targetCount: 3,
        rewardLabel: `Desbloqueia Insígnia ${shortTitle}`,
      },
      {
        id: `sys_${slug}_3`,
        title: `Alcançar 8 Atividades Operacionais`,
        targetCount: 8,
        rewardLabel: `Nível Especialista ${shortTitle}`,
      },
    ],
    rules: [
      `Registre suas ações reais em ${customTitle} diretamente nesta aba para evoluir de nível.`,
      `Ao completar 3 registros principais, a Insígnia ${shortTitle} é adicionada às suas medalhas no perfil.`,
      "Todo progresso fica salvo globalmente na ficha do militar e sincronizado em tempo real.",
    ],
  };
}

export function resolveSystemLevel(
  system: CustomSystemDefinition | CustomSystemBlueprint,
  count: number,
) {
  const sorted = [...system.levels].sort((a, b) => a.minCount - b.minCount);
  let current = sorted[0] ?? {
    level: 1,
    title: "Nível 1",
    minCount: 0,
    perk: "Início da trilha",
  };
  let next: CustomSystemLevel | null = null;
  for (let i = 0; i < sorted.length; i++) {
    const lvl = sorted[i]!;
    if (count >= lvl.minCount) {
      current = lvl;
      next = sorted[i + 1] ?? null;
    }
  }
  return { current, next };
}

export function emptySystemProgress(): PlayerSystemProgress {
  return {
    count: 0,
    secondaryCount: 0,
    completedMissionIds: [],
    unlockedBadge: false,
    lastActionAt: null,
    logHistory: [],
  };
}
