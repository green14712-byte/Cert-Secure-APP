import { NextResponse } from 'next/server'
import clientPromise from '@/lib/mongodb'
import crypto from 'crypto'

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const { userId, challenge, signature } = body

    if (!userId || !challenge || !signature) {
      return NextResponse.json(
        {
          success: false,
          message: '필수 값이 없습니다.',
        },
        { status: 400 },
      )
    }

    const client = await clientPromise
    const db = client.db('certapp')

    const cert = await db
      .collection('certificates')
      .find({ 'payload.userId': userId })
      .sort({ createdAt: -1 })
      .limit(1)
      .next()

    if (!cert) {
      return NextResponse.json(
        {
          success: false,
          message: '인증서를 찾을 수 없습니다.',
        },
        { status: 404 },
      )
    }

    if (cert.revoked) {
      return NextResponse.json(
        {
          success: false,
          message: '폐기된 인증서입니다. 전자서명 로그인을 사용할 수 없습니다.',
        },
        { status: 403 },
      )
    }

    const publicKeyJwk = cert.payload.publicKey

    const publicKey = crypto.createPublicKey({
      key: publicKeyJwk,
      format: 'jwk',
    })

    const verify = crypto.createVerify('RSA-SHA256')
    verify.update(challenge)
    verify.end()

    const isValid = verify.verify(
      {
        key: publicKey,
        padding: crypto.constants.RSA_PKCS1_PSS_PADDING,
        saltLength: 32,
      },
      Buffer.from(signature, 'base64'),
    )

    return NextResponse.json({
      success: isValid,
      message: isValid ? '서명 로그인 성공' : '서명 로그인 실패',
    })
  } catch (error) {
    console.error('verify error:', error)

    return NextResponse.json(
      {
        success: false,
        message: '서명 검증 중 오류 발생',
      },
      { status: 500 },
    )
  }
}
