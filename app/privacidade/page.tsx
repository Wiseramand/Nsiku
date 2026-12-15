import { LegalPage } from '@/components/site/legal-page'

export const metadata = {
  title: 'Política de Privacidade | NSIKU',
  description: 'Política de privacidade e protecção de dados pessoais da plataforma NSIKU, nos termos da Lei n.º 22/11 de Angola.',
}

export default function PrivacidadePage() {
  return (
    <LegalPage title="Política de Privacidade" kicker="PROTECÇÃO DE DADOS · LEI N.º 22/11" updated="15 de Dezembro de 2026">
      <section>
        <h2>1. Responsável pelo tratamento</h2>
        <p>A plataforma NSIKU é operada por <strong>Code Design</strong>, Luanda, Angola. Para questões de privacidade e protecção de dados, contacte <strong>designcodem@gmail.com</strong>.</p>
        <p>Esta política explica que dados tratamos, com que finalidade e quais os seus direitos, nos termos da <strong>Lei n.º 22/11, de 17 de Junho</strong> (Lei da Protecção de Dados Pessoais de Angola). Aplica-se aos utilizadores da plataforma (advogados e equipas), aos clientes dos escritórios que acedem ao portal do cliente e aos visitantes do site.</p>
      </section>

      <section>
        <h2>2. Que dados tratamos</h2>
        <ul>
          <li><strong>Conta e autenticação:</strong> nome, e-mail, palavra-passe (apenas em forma cifrada/irreversível), estado de verificação do e-mail e, se activada, a configuração de verificação de dois factores.</li>
          <li><strong>Dados do escritório:</strong> designação, NIF, contactos, morada, província e configuração de plano e pagamentos.</li>
          <li><strong>Dados profissionais introduzidos pelo escritório:</strong> processos, clientes, documentos, tarefas, agenda, registos financeiros, mensagens e correspondência. O conteúdo é definido e controlado pelo escritório.</li>
          <li><strong>Portal do cliente:</strong> nome, e-mail e palavra-passe do cliente, mensagens e documentos partilhados pelo escritório.</li>
          <li><strong>Dados técnicos e de segurança:</strong> endereço IP, agente de utilizador, registos de auditoria (acessos e operações relevantes) e cookies estritamente necessários à sessão.</li>
        </ul>
      </section>

      <section>
        <h2>3. Finalidades e fundamento</h2>
        <ul>
          <li><strong>Execução do contrato:</strong> criar e manter contas, espaços de trabalho, subscrições e pagamentos.</li>
          <li><strong>Interesse legítimo:</strong> segurança da plataforma (limites de tentativas de acesso, auditoria, prevenção de abuso) e melhoria do serviço.</li>
          <li><strong>Consentimento:</strong> quando exigido — por exemplo, a partilha de informação com clientes através do portal é decidida pelo escritório, que deve obter o consentimento dos seus clientes.</li>
          <li><strong>Obrigações legais:</strong> conservação de registos de facturação e resposta a autoridades competentes.</li>
        </ul>
        <p>Não vendemos dados pessoais nem os utilizamos para publicidade de terceiros.</p>
      </section>

      <section>
        <h2>4. Isolamento por escritório e acesso por função</h2>
        <p>Os dados de cada escritório são isolados ao nível da base de dados (row-level security): nenhum escritório consegue aceder aos dados de outro. Dentro do escritório, o acesso é definido por papéis e permissões geridos pelo administrador. O portal do cliente mostra apenas a informação que o escritório decidiu partilhar com aquele cliente.</p>
      </section>

      <section>
        <h2>5. Subcontratantes e transferências internacionais</h2>
        <p>Para operar o serviço recorremos a fornecedores tecnológicos que tratam dados em nosso nome, com garantias contratuais de segurança:</p>
        <ul>
          <li><strong>Neon</strong> — base de dados Postgres (alojamento dos dados).</li>
          <li><strong>Vercel</strong> — alojamento da aplicação e armazenamento privado de ficheiros.</li>
          <li><strong>Resend</strong> — envio de e-mails transaccionais (verificação de conta, recuperação de palavra-passe, relatórios autorizados).</li>
          <li><strong>PayPay Angola</strong> — processamento de pagamentos nacionais, quando activo.</li>
          <li><strong>Provedor de IA (através de gateway)</strong> — nas funcionalidades NSIKU Intelligence, o conteúdo necessário à análise (por exemplo, elementos de um processo para gerar um resumo) é enviado ao modelo. O escritório decide quando utilizar estas funcionalidades.</li>
        </ul>
        <p>Estes fornecedores podem tratar dados fora de Angola, incluindo em centros de dados na Europa ou nos Estados Unidos. Exigimos cláusulas contratuais de protecção de dados e medidas técnicas adequadas, nos termos do artigo 33.º e seguintes da Lei n.º 22/11.</p>
      </section>

      <section>
        <h2>6. Conservação e eliminação</h2>
        <ul>
          <li>Os dados da conta e do escritório são conservados enquanto a subscrição estiver activa ou em período de tolerância.</li>
          <li>Durante a suspensão por falta de pagamento, <strong>os dados são preservados</strong> para permitir a reactivação.</li>
          <li>Após a cessação definitiva do contrato, os dados são eliminados ou anonimizados num prazo razoável, salvo conservação exigida por lei (por exemplo, registos de facturação).</li>
          <li>Os registos de segurança e auditoria são conservados apenas pelo período necessário às finalidades de segurança e obrigações legais.</li>
        </ul>
      </section>

      <section>
        <h2>7. Os seus direitos</h2>
        <p>Nos termos da Lei n.º 22/11, pode exercer os direitos de <strong>acesso, rectificação, actualização, eliminação, oposição e portabilidade</strong> dos seus dados pessoais, bem como retirar o consentimento quando o tratamento nele se basear.</p>
        <ul>
          <li>Para dados da sua conta pessoal (nome, e-mail, palavra-passe, 2FA), contacte-nos directamente.</li>
          <li>Para dados profissionais ou de cliente introduzidos por um escritório, o pedido deve ser dirigido ao escritório responsável, que é o titular da relação com o cliente; a NSIKU apoia tecnicamente o exercício desses direitos.</li>
        </ul>
        <p>Respondemos aos pedidos num prazo razoável e sem custos indevidos. Tem ainda o direito de apresentar reclamação à <strong>Agência de Protecção de Dados de Angola (APD)</strong>.</p>
      </section>

      <section>
        <h2>8. Segurança</h2>
        <p>Aplicamos medidas técnicas e organizativas adequadas: cifragem nas comunicações (HTTPS), palavras-passe cifradas de forma irreversível, verificação de dois factores disponível, isolamento por escritório na base de dados, limites distribuídos de tentativas de autenticação, registos de auditoria e políticas de segurança de conteúdo no navegador. Nenhuma medida é infalível; em caso de violação de dados com risco para os titulares, notificaremos a APD e os afectados nos termos legais.</p>
      </section>

      <section>
        <h2>9. Cookies e medição de audiência</h2>
        <p>Utilizamos apenas cookies estritamente necessários ao funcionamento da sessão autenticada. Em produção, usamos o Vercel Analytics para medição de audiência agregada e anónima (páginas vistas, sem identificação pessoal nem cookies de publicidade). Não utilizamos cookies de publicidade ou de rastreamento entre sites.</p>
      </section>

      <section>
        <h2>10. Menores</h2>
        <p>A plataforma destina-se a profissionais e escritórios de advocacia; não é dirigida a menores de 18 anos. Se tomarmos conhecimento de dados de menores tratados sem base legal, eliminá-los-emos.</p>
      </section>

      <section>
        <h2>11. Alterações a esta política</h2>
        <p>Podemos actualizar esta política por motivos legais ou de evolução do serviço. A versão vigente está sempre disponível nesta página, com a data de última actualização. Alterações relevantes serão comunicadas através da plataforma ou por e-mail.</p>
      </section>
    </LegalPage>
  )
}