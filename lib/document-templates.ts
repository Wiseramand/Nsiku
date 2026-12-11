import type { LegalDocumentContent } from '@/lib/db/schema'

export type BuiltInTemplate = {
  id: string
  title: string
  category: string
  description: string
  content: LegalDocumentContent
}

export function buildOfficePrefix(slugOrName: string) {
  const cleaned = slugOrName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase()
  return (cleaned.slice(0, 3) || 'NSK').padEnd(3, 'X')
}

export function buildOfficeReference(slugOrName: string, sequence: number, year = new Date().getFullYear()) {
  const prefix = buildOfficePrefix(slugOrName)
  return `${prefix}-DOC-${year}-${String(sequence).padStart(4, '0')}`
}

export function applyTemplatePlaceholders(
  content: LegalDocumentContent,
  vars: Record<string, string>,
): LegalDocumentContent {
  const replaceText = (text: string) =>
    text.replace(/\{\{([A-Z0-9_]+)\}\}/g, (match, key) => vars[key] ?? match)

  const transformNode = (node: Record<string, unknown>): Record<string, unknown> => {
    const next: Record<string, unknown> = { ...node }
    if (typeof next.text === 'string') {
      next.text = replaceText(next.text)
    }
    if (Array.isArray(next.content)) {
      next.content = next.content.map((child) =>
        child && typeof child === 'object' && !Array.isArray(child)
          ? transformNode(child as Record<string, unknown>)
          : child,
      )
    }
    return next
  }

  return transformNode(content as Record<string, unknown>) as LegalDocumentContent
}

export const builtInDocumentTemplates: BuiltInTemplate[] = [
  {
    id: 'builtin-procuracao',
    title: 'Procuração Forense',
    category: 'Procuração',
    description: 'Mandato judicial padrão com poderes gerais forenses e indicação de referência.',
    content: {
      type: 'doc',
      content: [
        { type: 'paragraph', content: [{ type: 'text', marks: [{ type: 'bold' }], text: 'Ref. Escritório: {{DOCUMENT_REF}}' }] },
        { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'PROCURAÇÃO FORENSE' }] },
        { type: 'paragraph', content: [{ type: 'text', text: 'Eu, {{CLIENT_NAME}}, titular do NIF {{CLIENT_NIF}}, constituo meu/minha bastante procurador(a) o(a) Exmo(a). Senhor(a) Dr(a). {{LAWYER_NAME}}, do escritório {{FIRM_NAME}}, a quem confiro os mais amplos poderes forenses em direito permitidos, incluindo os de substabelecer, para me representar em juízo ou fora dele no âmbito do processo {{CASE_NUMBER}}.' }] },
        { type: 'paragraph' },
        { type: 'paragraph', content: [{ type: 'text', text: 'Luanda, {{DOCUMENT_DATE}}.' }] },
        { type: 'paragraph' },
        { type: 'paragraph', content: [{ type: 'text', text: '________________________________________\n{{CLIENT_NAME}}' }] },
      ],
    },
  },
  {
    id: 'builtin-contrato-honorarios',
    title: 'Contrato de Prestação de Serviços Jurídicos',
    category: 'Contrato',
    description: 'Contrato de mandato e honorários advocatícios entre escritório e cliente.',
    content: {
      type: 'doc',
      content: [
        { type: 'paragraph', content: [{ type: 'text', marks: [{ type: 'bold' }], text: 'Ref. Escritório: {{DOCUMENT_REF}}' }] },
        { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'CONTRATO DE PRESTAÇÃO DE SERVIÇOS JURÍDICOS' }] },
        { type: 'paragraph', content: [{ type: 'text', text: 'Entre {{FIRM_NAME}}, doravante designado por PRIMEIRO OUTORGANTE, e {{CLIENT_NAME}}, NIF {{CLIENT_NIF}}, doravante designado por SEGUNDO OUTORGANTE, é celebrado o presente contrato que se rege pelas cláusulas seguintes:' }] },
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Cláusula 1.ª — Objeto' }] },
        { type: 'paragraph', content: [{ type: 'text', text: 'O Primeiro Outorgante obriga-se a prestar serviços de assessoria e patrocínio jurídico ao Segundo Outorgante relativamente ao assunto/processo {{CASE_NUMBER}}.' }] },
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Cláusula 2.ª — Honorários e Despesas' }] },
        { type: 'paragraph', content: [{ type: 'text', text: 'Pelos serviços prestados, o Segundo Outorgante pagará os honorários acordados, acrescidos de custas e despesas processuais devidamente comprovadas.' }] },
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Cláusula 3.ª — Confidencialidade' }] },
        { type: 'paragraph', content: [{ type: 'text', text: 'As partes obrigam-se a guardar sigilo profissional sobre toda a informação trocada no âmbito deste contrato.' }] },
        { type: 'paragraph', content: [{ type: 'text', text: 'Luanda, {{DOCUMENT_DATE}}.' }] },
      ],
    },
  },
  {
    id: 'builtin-peticao-inicial',
    title: 'Petição Inicial Cível',
    category: 'Petição',
    description: 'Estrutura completa de petição inicial com factos, direito e pedidos.',
    content: {
      type: 'doc',
      content: [
        { type: 'paragraph', content: [{ type: 'text', marks: [{ type: 'bold' }], text: 'Ref. Escritório: {{DOCUMENT_REF}}' }] },
        { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'PETIÇÃO INICIAL' }] },
        { type: 'paragraph', content: [{ type: 'text', text: 'Meritíssimo Juiz de Direito do Tribunal Competente,' }] },
        { type: 'paragraph', content: [{ type: 'text', text: '{{CLIENT_NAME}}, NIF {{CLIENT_NIF}}, representado(a) por {{LAWYER_NAME}} ({{FIRM_NAME}}), vem propor a presente ação declarativa nos termos seguintes:' }] },
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'I. DOS FACTOS' }] },
        { type: 'paragraph', content: [{ type: 'text', text: '1. O Autor celebrou com o Réu...' }] },
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'II. DO DIREITO' }] },
        { type: 'paragraph', content: [{ type: 'text', text: 'Nos termos do Código Civil e demais legislação aplicável...' }] },
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'III. DO PEDIDO' }] },
        { type: 'paragraph', content: [{ type: 'text', text: 'Nestes termos, requer a V. Exa. que a presente ação seja julgada procedente por provada.' }] },
        { type: 'paragraph', content: [{ type: 'text', text: 'Pede deferimento.\nLuanda, {{DOCUMENT_DATE}}.' }] },
      ],
    },
  },
  {
    id: 'builtin-parecer',
    title: 'Parecer Jurídico',
    category: 'Parecer',
    description: 'Modelo formal de parecer jurídico com enquadramento e conclusão.',
    content: {
      type: 'doc',
      content: [
        { type: 'paragraph', content: [{ type: 'text', marks: [{ type: 'bold' }], text: 'Ref. Escritório: {{DOCUMENT_REF}}' }] },
        { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'PARECER JURÍDICO' }] },
        { type: 'paragraph', content: [{ type: 'text', marks: [{ type: 'bold' }], text: 'Consulente: ' }, { type: 'text', text: '{{CLIENT_NAME}}' }] },
        { type: 'paragraph', content: [{ type: 'text', marks: [{ type: 'bold' }], text: 'Processo/Assunto: ' }, { type: 'text', text: '{{CASE_NUMBER}}' }] },
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: '1. Questão Submetida' }] },
        { type: 'paragraph' },
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: '2. Enquadramento Legal e Análise' }] },
        { type: 'paragraph' },
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: '3. Conclusão e Recomendações' }] },
        { type: 'paragraph', content: [{ type: 'text', text: 'Luanda, {{DOCUMENT_DATE}} · {{LAWYER_NAME}} ({{FIRM_NAME}})' }] },
      ],
    },
  },
  {
    id: 'builtin-notificacao',
    title: 'Notificação Extrajudicial',
    category: 'Notificação',
    description: 'Interpelação formal extrajudicial com prazo de resposta.',
    content: {
      type: 'doc',
      content: [
        { type: 'paragraph', content: [{ type: 'text', marks: [{ type: 'bold' }], text: 'Ref. Escritório: {{DOCUMENT_REF}}' }] },
        { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'NOTIFICAÇÃO EXTRAJUDICIAL' }] },
        { type: 'paragraph', content: [{ type: 'text', text: 'Na qualidade de mandatários de {{CLIENT_NAME}}, vimos pela presente notificar V. Exa. para, no prazo de 8 (oito) dias úteis, proceder à regularização da situação relativa ao processo {{CASE_NUMBER}}.' }] },
        { type: 'paragraph', content: [{ type: 'text', text: 'Findo o prazo sem resposta, reservamo-nos o direito de acionar os meios judiciais competentes.' }] },
        { type: 'paragraph', content: [{ type: 'text', text: 'Luanda, {{DOCUMENT_DATE}} · {{FIRM_NAME}}' }] },
      ],
    },
  },
]
