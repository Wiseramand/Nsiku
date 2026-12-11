export type LegislationEntry = {
  id: string
  diplomaCode: string
  title: string
  areaOfLaw: string
  summary: string
  articlesText: string
  isCustom?: boolean
}

export const builtInLegislationCatalog: LegislationEntry[] = [
  {
    id: 'cra-2010',
    diplomaCode: 'CRA (2010)',
    title: 'Constituição da República de Angola',
    areaOfLaw: 'Constitucional',
    summary: 'Lei fundamental da República de Angola: direitos fundamentais, organização do Estado, tribunais e advocacia.',
    articlesText: 'Art. 29.º (Acesso ao direito e tutela jurisdicional efetiva); Art. 67.º (Garantias do processo criminal); Art. 193.º (Advocacia como instituição essencial à administração da justiça); Art. 194.º (Garantias do advogado).',
  },
  {
    id: 'lgt-12-23',
    diplomaCode: 'Lei n.º 12/23',
    title: 'Lei Geral do Trabalho',
    areaOfLaw: 'Trabalho',
    summary: 'Regime jurídico das relações individuais e coletivas de trabalho em Angola, contratos, férias, despedimento e indemnizações.',
    articlesText: 'Art. 14.º (Contrato de trabalho por tempo indeterminado e determinado); Art. 46.º (Período experimental); Art. 206.º (Justa causa disciplinar); Art. 224.º (Indemnização por despedimento sem justa causa).',
  },
  {
    id: 'cc-angola',
    diplomaCode: 'Código Civil',
    title: 'Código Civil Aplicável em Angola',
    areaOfLaw: 'Civil',
    summary: 'Regime das obrigações, contratos, responsabilidade civil, direitos reais, família e sucessões.',
    articlesText: 'Art. 405.º (Liberdade contratual); Art. 406.º (Eficácia dos contratos); Art. 483.º (Responsabilidade civil por factos ilícitos); Art. 798.º (Responsabilidade contratual); Art. 1305.º (Conteúdo do direito de propriedade).',
  },
  {
    id: 'cpc-angola',
    diplomaCode: 'Código de Processo Civil',
    title: 'Código de Processo Civil',
    areaOfLaw: 'Processual Civil',
    summary: 'Tramitação das ações declarativas e executivas, prazos processuais, recursos e procedimentos cautelares.',
    articlesText: 'Art. 144.º (Continuidade e contagem de prazos); Art. 264.º (Princípio do dispositivo); Art. 381.º (Procedimento cautelar comum); Art. 467.º (Requisitos da petição inicial); Art. 676.º (Recursos ordinários e extraordinários).',
  },
  {
    id: 'cp-38-20',
    diplomaCode: 'Lei n.º 38/20',
    title: 'Código Penal Angolano',
    areaOfLaw: 'Penal',
    summary: 'Tipificação dos crimes, penas, medidas de segurança e responsabilidade criminal em Angola.',
    articlesText: 'Art. 14.º (Dolo e negligência); Art. 41.º (Fins das penas); Art. 147.º (Homicídio); Art. 392.º (Furto); Art. 417.º (Burla).',
  },
  {
    id: 'csc-1-04',
    diplomaCode: 'Lei n.º 1/04',
    title: 'Lei das Sociedades Comerciais',
    areaOfLaw: 'Comercial',
    summary: 'Constituição, governação, deliberações sociais, fusões e dissolução de sociedades por quotas e anónimas.',
    articlesText: 'Art. 11.º (Forma do contrato de sociedade); Art. 217.º (Sociedades por quotas); Art. 301.º (Sociedades anónimas); Art. 432.º (Responsabilidade dos gerentes e administradores).',
  },
  {
    id: 'oaa-estatuto',
    diplomaCode: 'Decreto n.º 28/96 / Estatuto OAA',
    title: 'Estatuto da Ordem dos Advogados de Angola e Regulamento do Estágio',
    areaOfLaw: 'Advocacia',
    summary: 'Regras da profissão de advogado, inscrição na OAA, estágio profissional, patronato, incompatibilidades e deontologia.',
    articlesText: 'Regime do Estágio Profissional: duração de 24 meses sob orientação de Patrono inscrito, acompanhamento de processos, assistência a audiências, avaliação final e transição para Advogado mediante aprovação.',
  },
  {
    id: 'cgt-21-14',
    diplomaCode: 'Lei n.º 21/14',
    title: 'Código Geral Tributário',
    areaOfLaw: 'Fiscal',
    summary: 'Princípios gerais da tributação, garantias dos contribuintes, procedimento e contencioso tributário.',
    articlesText: 'Art. 15.º (Relação jurídica tributária); Art. 63.º (Garantias dos contribuintes); Art. 115.º (Reclamação graciosa); Art. 130.º (Impugnação judicial).',
  },
  {
    id: 'lcp-41-20',
    diplomaCode: 'Lei n.º 41/20',
    title: 'Lei dos Contratos Públicos',
    areaOfLaw: 'Administrativo',
    summary: 'Procedimentos de contratação pública, concursos, adjudicação e execução de contratos administrativos.',
    articlesText: 'Art. 22.º (Tipos de procedimentos); Art. 69.º (Concurso público); Art. 140.º (Impugnação administrativa).',
  },
]
