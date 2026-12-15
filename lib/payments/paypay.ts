import crypto from 'node:crypto'

/**
 * Cliente da API PayPay AO (https://portal.paypayafrica.com — guia apidoc_pt).
 * Protocolo: envelope JSON com biz_content cifrado por segmentos com a chave
 * privada RSA (1024 bits, PKCS1), assinatura SHA1withRSA sobre os parâmetros
 * ordenados por ASCII, e urlencode de todos os valores antes do envio.
 */

export type PayPayConfig = {
  apiUrl: string
  partnerId: string
  saleProductCode: string
  privateKeyPem: string
  payPayPublicKeyPem: string | null
}

function normalizePrivateKey(raw: string): string {
  const trimmed = raw.trim().replace(/\\n/g, '\n')
  if (trimmed.includes('-----BEGIN')) return trimmed
  const body = trimmed.replace(/\s+/g, '')
  return `-----BEGIN PRIVATE KEY-----\n${body.match(/.{1,64}/g)!.join('\n')}\n-----END PRIVATE KEY-----`
}

function normalizePublicKey(raw: string): string {
  const trimmed = raw.trim().replace(/\\n/g, '\n')
  if (trimmed.includes('-----BEGIN')) return trimmed
  const body = trimmed.replace(/\s+/g, '')
  return `-----BEGIN PUBLIC KEY-----\n${body.match(/.{1,64}/g)!.join('\n')}\n-----END PUBLIC KEY-----`
}

export function readPayPayConfig(): PayPayConfig | null {
  const apiUrl = process.env.PAYPAY_API_URL?.trim()
  const partnerId = process.env.PAYPAY_PARTNER_ID?.trim()
  const saleProductCode = process.env.PAYPAY_SALE_PRODUCT_CODE?.trim()
  const privateKey = process.env.PAYPAY_PRIVATE_KEY?.trim()
  if (!apiUrl || !partnerId || !saleProductCode || !privateKey) return null
  const publicKey = process.env.PAYPAY_PUBLIC_KEY?.trim()
  return {
    apiUrl,
    partnerId,
    saleProductCode,
    privateKeyPem: normalizePrivateKey(privateKey),
    payPayPublicKeyPem: publicKey ? normalizePublicKey(publicKey) : null,
  }
}

export function isPayPayConfigured(): boolean {
  return readPayPayConfig() !== null
}

// ─── Criptografia (exportada para testes) ─────────────────────────────────────

export function encryptBizContent(plainText: string, privateKeyPem: string): string {
  const keyObject = crypto.createPrivateKey(privateKeyPem)
  const keyBytes = (keyObject.asymmetricKeyDetails?.modulusLength ?? 1024) / 8
  const chunkSize = keyBytes - 11
  const input = Buffer.from(plainText, 'utf8')
  const chunks: Buffer[] = []
  for (let offset = 0; offset < input.length; offset += chunkSize) {
    chunks.push(
      crypto.privateEncrypt(
        { key: privateKeyPem, padding: crypto.constants.RSA_PKCS1_PADDING },
        input.subarray(offset, Math.min(input.length, offset + chunkSize)),
      ),
    )
  }
  return Buffer.concat(chunks).toString('base64')
}

export function formatSignOriText(params: Record<string, string>): string {
  const keys = Object.keys(params)
    .filter((k) => {
      const lower = k.toLowerCase()
      return lower !== 'sign' && lower !== 'sign_type' && params[k] != null && params[k] !== ''
    })
    .sort()
  return keys.map((k) => `${k}=${params[k]}`).join('&')
}

export function createSign(text: string, privateKeyPem: string): string {
  return crypto.createSign('RSA-SHA1').update(text, 'utf8').sign(privateKeyPem).toString('base64')
}

export function verifySign(text: string, signBase64: string, publicKeyPem: string): boolean {
  try {
    return crypto.createVerify('RSA-SHA1').update(text, 'utf8').verify(publicKeyPem, signBase64, 'base64')
  } catch {
    return false
  }
}

export function angolaTimestamp(date = new Date()): string {
  // GMT+1 (Angola), formato yyyy-MM-dd HH:mm:ss exigido pela API
  return new Date(date.getTime() + 60 * 60 * 1000).toISOString().slice(0, 19).replace('T', ' ')
}

export function formatAmountKz(amountKz: number): string {
  return `${amountKz}.00`
}

export function buildRequestBody(
  service: string,
  bizContent: Record<string, unknown>,
  config: PayPayConfig,
): string {
  const params: Record<string, string> = {
    charset: 'UTF-8',
    biz_content: encryptBizContent(JSON.stringify(bizContent), config.privateKeyPem),
    partner_id: config.partnerId,
    service,
    request_no: crypto.randomUUID().replaceAll('-', ''),
    format: 'JSON',
    language: 'pt',
    sign_type: 'RSA',
    version: '1.0',
    timestamp: angolaTimestamp(),
  }
  params.sign = createSign(formatSignOriText(params), config.privateKeyPem)
  const encoded: Record<string, string> = {}
  for (const [key, value] of Object.entries(params)) encoded[key] = encodeURIComponent(value)
  return JSON.stringify(encoded)
}

// ─── Chamadas à API ───────────────────────────────────────────────────────────

export type PayPayResult<T> =
  | { ok: true; biz: T }
  | { ok: false; code: string; message: string }

async function payPayRequest<T>(
  service: string,
  bizContent: Record<string, unknown>,
): Promise<PayPayResult<T>> {
  const config = readPayPayConfig()
  if (!config) return { ok: false, code: 'NOT_CONFIGURED', message: 'PayPay não está configurado.' }

  let response: Response
  try {
    response = await fetch(config.apiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: buildRequestBody(service, bizContent, config),
      signal: AbortSignal.timeout(20_000),
      cache: 'no-store',
    })
  } catch {
    return { ok: false, code: 'NETWORK', message: 'Não foi possível contactar o serviço de pagamento.' }
  }

  let body: { code?: string; sub_code?: string; msg?: string; sub_msg?: string; biz_content?: T }
  try {
    body = await response.json()
  } catch {
    return { ok: false, code: 'BAD_RESPONSE', message: 'Resposta inválida do serviço de pagamento.' }
  }

  if (body.code !== 'S0001') {
    return {
      ok: false,
      code: body.sub_code ?? body.code ?? 'UNKNOWN',
      message: body.sub_msg ?? body.msg ?? 'Erro no serviço de pagamento.',
    }
  }
  return { ok: true, biz: (body.biz_content ?? {}) as T }
}

export type CreateOrderInput = {
  outTradeNo: string
  amountKz: number
  payerIp: string
  subject: string
}

export type CreateOrderBiz = {
  out_trade_no: string
  trade_no: string
  status: string
  trade_token?: string
  dynamic_link?: string
  reference_id?: string
  entity_id?: string
}

function tradeInfo(input: CreateOrderInput, config: PayPayConfig) {
  const amount = formatAmountKz(input.amountKz)
  return {
    currency: 'AOA',
    out_trade_no: input.outTradeNo,
    payee_identity: config.partnerId,
    payee_identity_type: '1',
    price: amount,
    quantity: '1',
    subject: input.subject.slice(0, 256),
    total_amount: amount,
  }
}

export async function createMulticaixaExpressOrder(
  input: CreateOrderInput & { phone: string },
): Promise<PayPayResult<CreateOrderBiz>> {
  const config = readPayPayConfig()
  if (!config) return { ok: false, code: 'NOT_CONFIGURED', message: 'PayPay não está configurado.' }
  return payPayRequest<CreateOrderBiz>('instant_trade', {
    cashier_type: 'SDK',
    payer_ip: input.payerIp,
    sale_product_code: config.saleProductCode,
    trade_info: tradeInfo(input, config),
    pay_method: {
      pay_product_code: '31',
      amount: formatAmountKz(input.amountKz),
      bank_code: 'MUL',
      phone_num: input.phone,
    },
  })
}

export async function createMulticaixaReferenceOrder(
  input: CreateOrderInput,
): Promise<PayPayResult<CreateOrderBiz>> {
  const config = readPayPayConfig()
  if (!config) return { ok: false, code: 'NOT_CONFIGURED', message: 'PayPay não está configurado.' }
  return payPayRequest<CreateOrderBiz>('instant_trade', {
    cashier_type: 'SDK',
    payer_ip: input.payerIp,
    sale_product_code: config.saleProductCode,
    trade_info: tradeInfo(input, config),
    pay_method: {
      pay_product_code: '31',
      amount: formatAmountKz(input.amountKz),
      bank_code: 'REF',
    },
  })
}

export type TradeQueryBiz = {
  out_trade_no: string
  trade_no: string
  status: string
  amount?: string
}

export async function queryTrade(outTradeNo: string): Promise<PayPayResult<TradeQueryBiz>> {
  return payPayRequest<TradeQueryBiz>('trade_query', { out_trade_no: outTradeNo })
}

export async function closeTrade(outTradeNo: string): Promise<PayPayResult<{ out_trade_no: string }>> {
  return payPayRequest('trade_close', { out_trade_no: outTradeNo })
}

// ─── Notificações assíncronas ─────────────────────────────────────────────────

export type PayPayNotification = {
  out_trade_no: string
  inner_trade_no: string
  status: string
  amount: string
  notify_id: string
  gmt_payment?: string
  [key: string]: string | undefined
}

export function verifyNotification(
  fields: Record<string, string>,
  payPayPublicKeyPem: string,
): PayPayNotification | null {
  const sign = fields.sign
  if (!sign || !fields.out_trade_no || !fields.status) return null
  const oriText = formatSignOriText(fields)
  if (!verifySign(oriText, sign, payPayPublicKeyPem)) return null
  return fields as PayPayNotification
}