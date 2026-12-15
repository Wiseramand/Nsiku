import crypto from 'node:crypto'
import { beforeAll, describe, expect, it } from 'vitest'
import {
  angolaTimestamp,
  buildRequestBody,
  createSign,
  encryptBizContent,
  formatAmountKz,
  formatSignOriText,
  verifyNotification,
  verifySign,
  type PayPayConfig,
} from '@/lib/payments/paypay'

let privateKeyPem: string
let publicKeyPem: string

beforeAll(() => {
  const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 1024 })
  privateKeyPem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString()
  publicKeyPem = publicKey.export({ type: 'spki', format: 'pem' }).toString()
})

const config: PayPayConfig = {
  apiUrl: 'https://example.invalid/api',
  partnerId: '200001835716',
  saleProductCode: '050200001',
  privateKeyPem: '',
  payPayPublicKeyPem: null,
}

describe('encryptBizContent', () => {
  it('cifra por segmentos e é reversível com a chave pública (1024 bits)', () => {
    const longJson = JSON.stringify({ trade_info: { subject: 'Subscricao NSIKU '.repeat(30), total_amount: '25000.00' } })
    expect(Buffer.byteLength(longJson)).toBeGreaterThan(117)

    const encrypted = encryptBizContent(longJson, privateKeyPem)
    const raw = Buffer.from(encrypted, 'base64')
    expect(raw.length % 128).toBe(0)

    const chunks: Buffer[] = []
    for (let offset = 0; offset < raw.length; offset += 128) {
      chunks.push(
        crypto.publicDecrypt(
          { key: publicKeyPem, padding: crypto.constants.RSA_PKCS1_PADDING },
          raw.subarray(offset, offset + 128),
        ),
      )
    }
    expect(Buffer.concat(chunks).toString('utf8')).toBe(longJson)
  })

  it('aceita chave privada em base64 de linha única (formato do portal PayPay)', () => {
    const base64Key = privateKeyPem
      .replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----/g, '')
      .replace(/\s+/g, '')
    const wrapped = `-----BEGIN PRIVATE KEY-----\n${base64Key.match(/.{1,64}/g)!.join('\n')}\n-----END PRIVATE KEY-----`
    const encrypted = encryptBizContent('{"a":1}', wrapped)
    const decrypted = crypto.publicDecrypt(
      { key: publicKeyPem, padding: crypto.constants.RSA_PKCS1_PADDING },
      Buffer.from(encrypted, 'base64'),
    )
    expect(decrypted.toString('utf8')).toBe('{"a":1}')
  })
})

describe('formatSignOriText', () => {
  it('ordena por ASCII, exclui sign/sign_type e valores vazios', () => {
    const text = formatSignOriText({
      version: '1.0',
      sign: 'xxx',
      sign_type: 'RSA',
      charset: 'UTF-8',
      empty: '',
      biz_content: 'ABC',
      timestamp: '2022-01-20 19:44:51',
    })
    expect(text).toBe('biz_content=ABC&charset=UTF-8&timestamp=2022-01-20 19:44:51&version=1.0')
  })
})

describe('assinatura SHA1withRSA', () => {
  it('assina e verifica com o par de chaves', () => {
    const text = 'biz_content=ABC&charset=UTF-8&version=1.0'
    const sign = createSign(text, privateKeyPem)
    expect(verifySign(text, sign, publicKeyPem)).toBe(true)
  })

  it('rejeita texto adulterado e assinatura inválida', () => {
    const sign = createSign('original', privateKeyPem)
    expect(verifySign('adulterado', sign, publicKeyPem)).toBe(false)
    expect(verifySign('original', 'not-base64-sign', publicKeyPem)).toBe(false)
  })
})

describe('buildRequestBody', () => {
  it('aplica urlencode a todos os valores exactamente uma vez e inclui sign', () => {
    const body = JSON.parse(buildRequestBody('instant_trade', { out_trade_no: 'NSK123' }, { ...config, privateKeyPem }))
    expect(body.charset).toBe('UTF-8')
    expect(body.service).toBe('instant_trade')
    expect(body.sign_type).toBe('RSA')
    expect(body.timestamp).toMatch(/^\d{4}-\d{2}-\d{2}%20\d{2}%3A\d{2}%3A\d{2}$/)
    expect(body.sign).toBeTruthy()
    expect(body.biz_content).toBeTruthy()
    // biz_content base64 pode conter +, /, = — todos codificados
    expect(body.biz_content).not.toMatch(/[+/=]/)

    // A assinatura verifica-se sobre os valores originais (descodificados)
    const decoded: Record<string, string> = {}
    for (const [k, v] of Object.entries(body)) decoded[k] = decodeURIComponent(v as string)
    const { sign } = decoded
    expect(verifySign(formatSignOriText(decoded), sign, publicKeyPem)).toBe(true)

    // biz_content descodificado é o JSON cifrado reversível
    const decrypted = crypto.publicDecrypt(
      { key: publicKeyPem, padding: crypto.constants.RSA_PKCS1_PADDING },
      Buffer.from(decoded.biz_content, 'base64'),
    )
    expect(JSON.parse(decrypted.toString('utf8'))).toEqual({ out_trade_no: 'NSK123' })
  })
})

describe('verifyNotification', () => {
  function signedFields(overrides: Record<string, string> = {}) {
    const fields: Record<string, string> = {
      notify_id: 'a146a25b97b14399a20acfe24bfccaaa',
      notify_type: 'trade_status_sync',
      input_charset: 'UTF-8',
      sign_type: 'RSA',
      out_trade_no: 'NSK1734567890abcdef',
      inner_trade_no: '101164154646089866469',
      status: 'TRADE_FINISHED',
      amount: '25000.00',
      gmt_payment: '1641546465878',
      ...overrides,
    }
    fields.sign = createSign(formatSignOriText(fields), privateKeyPem)
    return fields
  }

  it('aceita notificação assinada pelo PayPay', () => {
    const result = verifyNotification(signedFields(), publicKeyPem)
    expect(result).not.toBeNull()
    expect(result!.out_trade_no).toBe('NSK1734567890abcdef')
    expect(result!.status).toBe('TRADE_FINISHED')
  })

  it('rejeita montante adulterado depois da assinatura', () => {
    const fields = signedFields()
    fields.amount = '1.00'
    expect(verifyNotification(fields, publicKeyPem)).toBeNull()
  })

  it('rejeita notificação sem assinatura ou sem campos obrigatórios', () => {
    const fields = signedFields()
    delete fields.sign
    expect(verifyNotification(fields, publicKeyPem)).toBeNull()
    expect(verifyNotification({ sign: 'x', status: 'TRADE_FINISHED' }, publicKeyPem)).toBeNull()
  })
})

describe('helpers de formato', () => {
  it('timestamp em GMT+1 no formato da API', () => {
    expect(angolaTimestamp(new Date('2022-01-20T18:44:51Z'))).toBe('2022-01-20 19:44:51')
  })

  it('montante com duas casas decimais', () => {
    expect(formatAmountKz(25000)).toBe('25000.00')
    expect(formatAmountKz(1000)).toBe('1000.00')
  })
})